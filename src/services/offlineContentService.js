import {
  OFFLINE_CACHE_NAME,
  OFFLINE_MANIFEST_FILENAME,
  OFFLINE_MANIFEST_VERSION,
  OFFLINE_STATUS,
} from "../constants/offlineContent.js";

/**
 * Resolve a manifest-relative path against the deployment base path.
 * The base may be absolute (tests) or relative (the browser).
 */
export function resolveContentUrl(baseUrl, filePath, origin) {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const relativePath = String(filePath).replace(/^\/+/, "");

  if (/^https?:\/\//i.test(base)) {
    return new URL(relativePath, base).href;
  }

  if (origin) {
    return new URL(`${base}${relativePath}`, origin).href;
  }

  return `${base}${relativePath}`;
}

export function getDownloadableFiles(collection) {
  if (!collection || !Array.isArray(collection.files)) return [];

  return collection.files.filter((file) => !file.shellCached);
}

export function getCollectionDownloadSize(collection) {
  return getDownloadableFiles(collection).reduce(
    (total, file) => total + (file.size || 0),
    0
  );
}

export function computeAvailableStorage(estimate) {
  if (
    !estimate ||
    !Number.isFinite(estimate.quota) ||
    !Number.isFinite(estimate.usage)
  ) {
    return null;
  }

  return Math.max(estimate.quota - estimate.usage, 0);
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown size";
  if (bytes === 0) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / 1024 ** exponent;
  const precision = exponent === 0 || value >= 10 ? 0 : 1;

  return `${value.toFixed(precision)} ${units[exponent]}`;
}

export function validateOfflineManifest(manifest) {
  if (!manifest || typeof manifest !== "object") {
    throw new Error("Offline manifest is missing");
  }

  if (manifest.version !== OFFLINE_MANIFEST_VERSION) {
    throw new Error(`Unsupported offline manifest version: ${manifest.version}`);
  }

  if (!Array.isArray(manifest.collections)) {
    throw new Error("Offline manifest has no collections");
  }

  const ids = new Set();

  for (const collection of manifest.collections) {
    if (!collection || typeof collection.id !== "string" || !collection.id) {
      throw new Error("Offline manifest contains a collection without an id");
    }

    if (ids.has(collection.id)) {
      throw new Error(`Duplicate offline collection: ${collection.id}`);
    }

    ids.add(collection.id);

    if (!Array.isArray(collection.files)) {
      throw new Error(`Offline collection ${collection.id} has no files`);
    }

    for (const file of collection.files) {
      if (
        !file ||
        typeof file.path !== "string" ||
        !file.path ||
        !Number.isFinite(file.size) ||
        file.size < 0 ||
        (file.hash !== undefined &&
          (typeof file.hash !== "string" || !file.hash))
      ) {
        throw new Error(`Invalid file in offline collection ${collection.id}`);
      }
    }
  }

  return manifest;
}

function isAbortError(error) {
  return error?.name === "AbortError" || error?.code === "ABORT_ERR";
}

function notifyProgress(callback, entry) {
  if (!callback) return;

  try {
    callback({ ...entry });
  } catch {
    // A UI callback must never break a download.
  }
}

async function readResponseBytes(response, onChunk, signal) {
  if (!response.body || typeof response.body.getReader !== "function") {
    const buffer = await response.arrayBuffer();
    onChunk(buffer.byteLength);
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    if (signal?.aborted) {
      await reader.cancel();
      throw new DOMException("The download was cancelled", "AbortError");
    }

    const { done, value } = await reader.read();

    if (done) break;

    chunks.push(value);
    total += value.byteLength;
    onChunk(value.byteLength);
  }

  const result = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return result.buffer;
}

function isPartialResponse(response) {
  return (
    response.status === 206 ||
    (typeof response.headers?.has === "function" &&
      response.headers.has("content-range"))
  );
}

export const OFFLINE_CONTENT_HASH_HEADER = "x-offline-content-hash";

async function computeContentHash(buffer) {
  if (!globalThis.crypto?.subtle?.digest) return null;

  try {
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      buffer instanceof ArrayBuffer ? buffer : buffer.buffer
    );
    return [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

function createStoredResponse(buffer, response, hash) {
  const headers = new Headers(response.headers);

  headers.delete("content-encoding");
  // A complete download must never keep the range metadata of a partial one.
  headers.delete("content-range");
  headers.set("content-length", String(buffer.byteLength));
  if (hash) headers.set(OFFLINE_CONTENT_HASH_HEADER, hash);

  // Always store a complete response. Cache.put() rejects 206 responses.
  return new Response(buffer, {
    status: 200,
    statusText: "OK",
    headers,
  });
}

async function deleteCached(cache, url) {
  try {
    await cache.delete(url);
  } catch {
    // Ignore cleanup failures; the entry is simply treated as missing.
  }
}

/**
 * Return the stored size only if the cached response still matches the
 * manifest entry for this URL. A file whose contents changed at the same
 * URL (different size, or different hash when the manifest provides one)
 * is evicted so it is re-downloaded instead of reported as up to date.
 */
async function getCachedSize(cache, url, file) {
  const expectedSize = file?.size ?? 0;
  const expectedHash = file?.hash ?? null;
  const response = await cache.match(url);

  if (!response) return null;

  // Partial responses left behind by older downloads (or by playback) are not
  // usable offline content and must not count as a completed file.
  if (isPartialResponse(response)) {
    await deleteCached(cache, url);
    return null;
  }

  const headerLength = Number(response.headers.get("content-length"));
  const hasHeaderLength =
    response.headers.get("content-length") !== null &&
    Number.isFinite(headerLength) &&
    headerLength >= 0;

  let storedSize = hasHeaderLength ? headerLength : null;
  let bodyBuffer = null;

  const needsBody = expectedHash || storedSize === null;
  if (needsBody) {
    try {
      bodyBuffer = await response.clone().arrayBuffer();
      storedSize = bodyBuffer.byteLength;
    } catch {
      bodyBuffer = null;
    }
  }

  if (storedSize === null) {
    // Size unknown (and body unreadable): fall back to the manifest size only
    // when there is nothing to verify against.
    return expectedHash ? null : file?.size ?? 0;
  }

  if (expectedSize > 0 && storedSize !== expectedSize) {
    await deleteCached(cache, url);
    return null;
  }

  if (expectedHash) {
    const storedHash = response.headers.get(OFFLINE_CONTENT_HASH_HEADER);
    if (storedHash) {
      if (storedHash.toLowerCase() !== expectedHash.toLowerCase()) {
        await deleteCached(cache, url);
        return null;
      }
    } else if (bodyBuffer) {
      // Downloads stored before hashes were recorded have no header; verify
      // the actual bytes so a same-size replacement is still detected.
      const actualHash = await computeContentHash(bodyBuffer);
      if (actualHash && actualHash.toLowerCase() !== expectedHash.toLowerCase()) {
        await deleteCached(cache, url);
        return null;
      }
    }
  }

  return storedSize;
}

/**
 * Manages user-selected downloads in a cache that is deliberately separate
 * from the PWA shell cache.
 */
export class OfflineContentService {
  constructor({
    baseUrl = "/",
    manifestUrl = null,
    cacheStorage = globalThis.caches,
    fetchFn = (...args) => globalThis.fetch(...args),
    storageManager = globalThis.navigator?.storage,
    origin = globalThis.location?.origin,
    cacheName = OFFLINE_CACHE_NAME,
  } = {}) {
    this.baseUrl = baseUrl;
    this.origin = origin;
    this.cacheStorage = cacheStorage;
    this.fetchFn = fetchFn;
    this.storageManager = storageManager;
    this.cacheName = cacheName;
    this.manifestUrl =
      manifestUrl ??
      resolveContentUrl(baseUrl, OFFLINE_MANIFEST_FILENAME, origin);

    this.manifest = null;
    this.entries = new Map();
    this.loadError = null;
    this.destroyed = false;
  }

  async load() {
    this.loadError = null;

    try {
      const response = await this.fetchFn(this.manifestUrl, {
        // The manifest must always reflect the current build, never a
        // precached/HTTP-cached copy from a previous deployment.
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(
          `Failed to load offline manifest: ${response.status} ${response.statusText}`
        );
      }

      this.manifest = validateOfflineManifest(await response.json());
      this.createEntries();
      await this.refreshFromCache();

      return this.getCollections();
    } catch (error) {
      this.loadError = error.message || "Failed to load offline content";
      throw error;
    }
  }

  createEntries() {
    const previous = this.entries;
    this.entries = new Map();

    for (const collection of this.manifest.collections) {
      const downloadBytes = getCollectionDownloadSize(collection);
      const existing = previous.get(collection.id);

      // Reloading the manifest (e.g. reopening the panel) must not clobber a
      // download that is currently running for a collection that still
      // exists; its controller/promise keep working against the new files.
      if (existing?.status === OFFLINE_STATUS.DOWNLOADING && existing.promise) {
        existing.type = collection.type;
        existing.station = collection.station ?? null;
        existing.label = collection.label;
        existing.description = collection.description;
        existing.files = collection.files;
        existing.totalBytes = downloadBytes;
        this.entries.set(collection.id, existing);
        continue;
      }

      this.entries.set(collection.id, {
        id: collection.id,
        type: collection.type,
        station: collection.station ?? null,
        label: collection.label,
        description: collection.description,
        files: collection.files,
        totalBytes: downloadBytes,
        downloadedBytes: 0,
        storedBytes: 0,
        status: OFFLINE_STATUS.NOT_DOWNLOADED,
        error: null,
        controller: null,
        promise: null,
      });
    }
  }

  /** URLs required by the current manifest, across every collection. */
  getCurrentFileUrls() {
    const urls = new Set();

    for (const entry of this.entries.values()) {
      for (const file of entry.files ?? []) {
        urls.add(this.getFileUrl(file));
      }
    }

    return urls;
  }

  /**
   * Delete cached entries in the dedicated offline cache that no longer
   * belong to any current collection (removed/renamed tracks, obsolete
   * collections). Files belonging to a download in progress under a
   * previous manifest are left alone until that download settles.
   * Only this service's own cache is touched — never PWA shell caches.
   */
  async reconcileCache(cache) {
    if (!cache?.keys) return;

    const keep = this.getCurrentFileUrls();

    for (const entry of this.entries.values()) {
      if (entry.status !== OFFLINE_STATUS.DOWNLOADING) continue;
      for (const file of entry.files ?? []) keep.add(this.getFileUrl(file));
    }

    let keys;
    try {
      keys = await cache.keys();
    } catch {
      return;
    }

    for (const key of keys ?? []) {
      const url = typeof key === "string" ? key : key?.url;
      if (!url || keep.has(url)) continue;
      await deleteCached(cache, key);
    }
  }

  async getCache() {
    if (!this.cacheStorage?.open) return null;

    return this.cacheStorage.open(this.cacheName);
  }

  getFileUrl(file) {
    return resolveContentUrl(this.baseUrl, file.path, this.origin);
  }

  async refreshFromCache() {
    const cache = await this.getCache();

    if (!cache) return this.getCollections();

    await this.reconcileCache(cache);

    for (const entry of this.entries.values()) {
      if (entry.status === OFFLINE_STATUS.DOWNLOADING) continue;

      const measured = await this.measureEntry(entry, cache);

      entry.downloadedBytes = measured.downloadedBytes;
      entry.storedBytes = measured.storedBytes;
      entry.status =
        measured.files.length === measured.presentCount ||
        measured.files.length === 0
          ? OFFLINE_STATUS.DOWNLOADED
          : OFFLINE_STATUS.NOT_DOWNLOADED;
      entry.error = null;
    }

    return this.getCollections();
  }

  async measureEntry(entry, cache) {
    const files = getDownloadableFiles(entry);
    let downloadedBytes = 0;
    let storedBytes = 0;
    let presentCount = 0;

    for (const file of files) {
      const url = this.getFileUrl(file);
      const size = await getCachedSize(cache, url, file);

      if (size === null) continue;

      presentCount += 1;
      downloadedBytes += file.size || 0;
      storedBytes += size;
    }

    return { files, presentCount, downloadedBytes, storedBytes };
  }

  getCollections() {
    return [...this.entries.values()].map((entry) => ({
      id: entry.id,
      type: entry.type,
      station: entry.station,
      label: entry.label,
      description: entry.description,
      files: entry.files,
      totalBytes: entry.totalBytes,
      downloadedBytes: entry.downloadedBytes,
      storedBytes: entry.storedBytes,
      status: entry.status,
      error: entry.error,
    }));
  }

  getCollection(id) {
    return this.getCollections().find((collection) => collection.id === id);
  }

  getTotalStoredBytes() {
    let total = 0;

    for (const entry of this.entries.values()) {
      total += entry.storedBytes;
    }

    return total;
  }

  async getStorageInfo() {
    if (!this.storageManager?.estimate) return null;

    try {
      const estimate = await this.storageManager.estimate();

      return {
        quota: estimate.quota ?? null,
        usage: estimate.usage ?? null,
        available: computeAvailableStorage(estimate),
      };
    } catch {
      return null;
    }
  }

  async download(id, { onProgress } = {}) {
    const entry = this.entries.get(id);

    if (!entry) throw new Error(`Unknown offline collection: ${id}`);
    if (entry.status === OFFLINE_STATUS.DOWNLOADED) return this.getCollection(id);
    if (entry.status === OFFLINE_STATUS.DOWNLOADING) {
      return entry.promise;
    }

    const cache = await this.getCache();

    if (!cache) {
      throw new Error("Offline downloads are not supported in this browser");
    }

    const controller = new AbortController();
    const remainingBytes = Math.max(
      entry.totalBytes - entry.downloadedBytes,
      0
    );
    const storageInfo = await this.getStorageInfo();

    if (
      storageInfo?.available !== null &&
      storageInfo?.available !== undefined &&
      remainingBytes > storageInfo.available
    ) {
      entry.status = OFFLINE_STATUS.ERROR;
      entry.error = "Not enough browser storage for this download.";
      notifyProgress(onProgress, entry);
      return this.getCollection(id);
    }

    entry.controller = controller;
    entry.status = OFFLINE_STATUS.DOWNLOADING;
    entry.error = null;
    entry.downloadedBytes = 0;
    entry.storedBytes = 0;
    notifyProgress(onProgress, entry);

    entry.promise = (async () => {
      try {
        for (const file of getDownloadableFiles(entry)) {
          if (controller.signal.aborted) {
            throw new DOMException("The download was cancelled", "AbortError");
          }

          const url = this.getFileUrl(file);
          const cachedSize = await getCachedSize(cache, url, file);

          if (cachedSize !== null) {
            entry.downloadedBytes += file.size || 0;
            entry.storedBytes += cachedSize;
            notifyProgress(onProgress, entry);
            continue;
          }

          // "no-store" keeps the download from reusing (or trying to complete)
          // partial audio responses that playback left in the HTTP cache. Those
          // requests carry a Range header and can come back as HTTP 206.
          const response = await this.fetchFn(url, {
            signal: controller.signal,
            cache: "no-store",
          });

          if (!response.ok) {
            throw new Error(
              `Could not download ${file.path}: ${response.status} ${response.statusText}`
            );
          }

          if (isPartialResponse(response)) {
            throw new Error(
              `Could not download ${file.path}: the server returned an incomplete (206 Partial Content) response. Please try again.`
            );
          }

          // A Content-Length on an encoded response counts compressed bytes,
          // while fetch() hands us the decoded body, so only trust it when the
          // response is not encoded. The manifest size is the decoded size.
          const contentEncoding = response.headers.get("content-encoding");
          const isEncoded =
            contentEncoding && contentEncoding.toLowerCase() !== "identity";
          const contentLength = Number(response.headers.get("content-length"));
          const expectedLength =
            !isEncoded && Number.isFinite(contentLength) && contentLength >= 0
              ? contentLength
              : file.size || 0;

          const buffer = await readResponseBytes(
            response,
            (chunkSize) => {
              entry.downloadedBytes += chunkSize;
              notifyProgress(onProgress, entry);
            },
            controller.signal
          );

          if (controller.signal.aborted) {
            throw new DOMException("The download was cancelled", "AbortError");
          }

          // A truncated body must never be stored or reported as complete.
          if (expectedLength > 0 && buffer.byteLength !== expectedLength) {
            throw new Error(
              `Could not download ${file.path}: incomplete response (${buffer.byteLength} of ${expectedLength} bytes). Please try again.`
            );
          }

          const actualHash = await computeContentHash(buffer);

          if (
            file.hash &&
            actualHash &&
            actualHash.toLowerCase() !== file.hash.toLowerCase()
          ) {
            throw new Error(
              `Could not download ${file.path}: the server returned different content than expected. Please try again.`
            );
          }

          const stored = createStoredResponse(
            buffer,
            response,
            actualHash ?? file.hash ?? null
          );

          await cache.put(url, stored);
          entry.storedBytes += buffer.byteLength;
          // The stream already counted these bytes; align with the file size
          // so manifest totals stay exact if the server size differs.
          entry.downloadedBytes =
            entry.downloadedBytes - buffer.byteLength + (file.size || 0);
          notifyProgress(onProgress, entry);
        }

        entry.status = OFFLINE_STATUS.DOWNLOADED;
        entry.error = null;
        notifyProgress(onProgress, entry);

        return this.getCollection(id);
      } catch (error) {
        if (isAbortError(error)) {
          entry.status = OFFLINE_STATUS.NOT_DOWNLOADED;
          entry.error = null;
        } else {
          entry.status = OFFLINE_STATUS.ERROR;
          entry.error =
            error.message || "The download failed. Please try again.";
        }

        const measured = await this.measureEntry(entry, cache);

        entry.downloadedBytes = measured.downloadedBytes;
        entry.storedBytes = measured.storedBytes;
        notifyProgress(onProgress, entry);

        return this.getCollection(id);
      } finally {
        entry.controller = null;
        entry.promise = null;
      }
    })();

    return entry.promise;
  }

  cancel(id) {
    const entry = this.entries.get(id);

    if (!entry?.controller) return null;

    entry.controller.abort();
    return entry.promise;
  }

  async remove(id) {
    const entry = this.entries.get(id);

    if (!entry) return null;

    if (entry.controller) {
      entry.controller.abort();
    }

    if (entry.promise) {
      await entry.promise.catch(() => {});
    }

    const cache = await this.getCache();

    if (cache) {
      // A file shared with another current collection must survive removing
      // this one; Classic/Christmas remain independent otherwise.
      const stillNeeded = new Set();
      for (const other of this.entries.values()) {
        if (other.id === id) continue;
        for (const file of other.files ?? []) {
          stillNeeded.add(this.getFileUrl(file));
        }
      }

      for (const file of entry.files) {
        const url = this.getFileUrl(file);
        if (!stillNeeded.has(url)) {
          await cache.delete(url);
        }
      }
    }

    entry.status = OFFLINE_STATUS.NOT_DOWNLOADED;
    entry.downloadedBytes = 0;
    entry.storedBytes = 0;
    entry.error = null;

    return this.getCollection(id);
  }

  destroy() {
    this.destroyed = true;

    for (const entry of this.entries.values()) {
      entry.controller?.abort();
    }
  }
}
