import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

import {
  computeAvailableStorage,
  formatBytes,
  OfflineContentService,
  resolveContentUrl,
} from "../src/services/offlineContentService.js";
import {
  OFFLINE_CACHE_NAME,
  OFFLINE_COLLECTION_ID,
  OFFLINE_MANIFEST_FILENAME,
  OFFLINE_MANIFEST_VERSION,
  OFFLINE_STATUS,
} from "../src/constants/offlineContent.js";

const BASE_URL = "https://little-dragon.test/little-dragon-chess/";
const MANIFEST_URL = BASE_URL + OFFLINE_MANIFEST_FILENAME;
const SHELL_CACHE_NAME = "little-dragon-chess-shell";

function createCache(entries = new Map()) {
  return {
    entries,
    async match(request) {
      const key = typeof request === "string" ? request : request.url;
      const response = entries.get(key);
      return response ? response.clone() : undefined;
    },
    async put(request, response) {
      const key = typeof request === "string" ? request : request.url;
      entries.set(key, response.clone());
    },
    async delete(request) {
      const key = typeof request === "string" ? request : request.url;
      return entries.delete(key);
    },
    async keys() {
      return [...entries.keys()].map((url) => ({ url }));
    },
  };
}

function createCacheStorage(initialCaches = {}) {
  const caches = new Map(
    Object.entries(initialCaches).map(([name, entries]) => [
      name,
      createCache(entries),
    ])
  );

  return {
    caches,
    async open(name) {
      if (!caches.has(name)) caches.set(name, createCache());
      return caches.get(name);
    },
    async keys() {
      return [...caches.keys()];
    },
    async delete(name) {
      return caches.delete(name);
    },
  };
}

function createManifest(overrides = {}) {
  return {
    version: OFFLINE_MANIFEST_VERSION,
    base: BASE_URL,
    collections: [
      {
        id: OFFLINE_COLLECTION_ID.MUSIC_CLASSIC,
        type: "music",
        station: "classic",
        label: "Classic station",
        description: "Classic music",
        files: [
          { path: "audio/classic-1.mp3", size: 5, shellCached: false },
          { path: "audio/classic-2.mp3", size: 7, shellCached: false },
        ],
      },
      {
        id: OFFLINE_COLLECTION_ID.PUZZLES,
        type: "puzzles",
        label: "Puzzle collection",
        description: "Puzzles",
        files: [
          { path: "data/puzzles/mateIn1.json", size: 11, shellCached: false },
        ],
      },
    ],
    missingFiles: [],
    ...overrides,
  };
}

function createService({
  manifest = createManifest(),
  cacheStorage = createCacheStorage(),
  fetchFn,
  storageManager,
} = {}) {
  const content = new Map([
    [BASE_URL + "audio/classic-1.mp3", "12345"],
    [BASE_URL + "audio/classic-2.mp3", "1234567"],
    [BASE_URL + "data/puzzles/mateIn1.json", "12345678901"],
  ]);
  const calls = [];

  const defaultFetch = async (url, options = {}) => {
    calls.push({ url, options });

    if (url === MANIFEST_URL) {
      return new Response(JSON.stringify(manifest), { status: 200 });
    }

    if (!content.has(url)) {
      return new Response("missing", { status: 404, statusText: "Not Found" });
    }

    return new Response(content.get(url), { status: 200 });
  };

  const service = new OfflineContentService({
    baseUrl: BASE_URL,
    cacheStorage,
    fetchFn: fetchFn ?? defaultFetch,
    storageManager,
  });

  return { service, cacheStorage, calls, content };
}

describe("offline content service", () => {
  it("keeps its cache separate from the PWA shell cache", () => {
    assert.equal(OFFLINE_CACHE_NAME.startsWith("little-dragon-chess-"), false);
    assert.match(OFFLINE_CACHE_NAME, /offline/);
  });

  it("resolves manifest paths against a relative or absolute base", () => {
    assert.equal(
      resolveContentUrl("/little-dragon-chess/", "audio/a.mp3"),
      "/little-dragon-chess/audio/a.mp3"
    );
    assert.equal(
      resolveContentUrl(
        "/little-dragon-chess/",
        "audio/a.mp3",
        "https://app.test"
      ),
      "https://app.test/little-dragon-chess/audio/a.mp3"
    );
    assert.equal(
      resolveContentUrl(BASE_URL, "audio/a.mp3"),
      BASE_URL + "audio/a.mp3"
    );
  });

  it("loads the manifest and calculates collection sizes", async () => {
    const { service } = createService();

    const collections = await service.load();

    assert.equal(collections.length, 2);
    assert.equal(
      collections.find(
        (collection) => collection.id === OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
      ).totalBytes,
      12
    );
    assert.ok(
      collections.every(
        (collection) => collection.status === OFFLINE_STATUS.NOT_DOWNLOADED
      )
    );

    service.destroy();
  });

  it("excludes shell-cached files from the download size", async () => {
    const manifest = createManifest();
    manifest.collections[0].files.push({
      path: "images/already-cached.webp",
      size: 999,
      shellCached: true,
    });

    const { service } = createService({ manifest });
    const collections = await service.load();
    const classic = collections.find(
      (collection) => collection.id === OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    assert.equal(classic.totalBytes, 12);

    service.destroy();
  });

  it("reports download progress and completes with the stored size", async () => {
    const { service } = createService();
    await service.load();

    const progress = [];
    const result = await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC, {
      onProgress: (state) => progress.push(state),
    });

    assert.equal(result.status, OFFLINE_STATUS.DOWNLOADED);
    assert.equal(result.downloadedBytes, 12);
    assert.equal(result.storedBytes, 12);
    assert.ok(progress.some((state) => state.status === OFFLINE_STATUS.DOWNLOADING));
    assert.equal(progress.at(-1).status, OFFLINE_STATUS.DOWNLOADED);

    const downloadedValues = progress.map((state) => state.downloadedBytes);
    assert.ok(
      downloadedValues.every(
        (value, index) => index === 0 || value >= downloadedValues[index - 1]
      )
    );

    service.destroy();
  });

  it("stores complete files as full responses and bypasses the HTTP cache", async () => {
    const { service, cacheStorage, calls } = createService();
    await service.load();

    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);

    const offlineCache = cacheStorage.caches.get(OFFLINE_CACHE_NAME);
    const stored = await offlineCache.match(BASE_URL + "audio/classic-1.mp3");

    assert.equal(stored.status, 200);
    assert.equal(stored.headers.get("content-range"), null);
    assert.equal(stored.headers.get("content-length"), "5");
    assert.equal(await stored.text(), "12345");

    const audioCall = calls.find((call) =>
      call.url.endsWith("classic-1.mp3")
    );
    assert.equal(audioCall.options.cache, "no-store");

    service.destroy();
  });

  it("never stores an unexpected partial response and can retry", async () => {
    let returnPartial = true;
    const fetchFn = async (url, options = {}) => {
      if (url === MANIFEST_URL) {
        return new Response(JSON.stringify(createManifest()), { status: 200 });
      }

      if (returnPartial) {
        return new Response("12345", {
          status: 206,
          statusText: "Partial Content",
          headers: {
            "content-range": "bytes 0-4/10",
            "content-length": "5",
          },
        });
      }

      return new Response(
        url.endsWith("classic-1.mp3") ? "12345" : "1234567",
        { status: 200 }
      );
    };

    const { service, cacheStorage } = createService({ fetchFn });
    await service.load();

    const failed = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    assert.equal(failed.status, OFFLINE_STATUS.ERROR);
    assert.match(failed.error, /206|Partial Content/);

    const offlineCache = cacheStorage.caches.get(OFFLINE_CACHE_NAME);
    assert.equal(
      await offlineCache.match(BASE_URL + "audio/classic-1.mp3"),
      undefined
    );

    returnPartial = false;
    const retried = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    assert.equal(retried.status, OFFLINE_STATUS.DOWNLOADED);
    assert.equal(
      (await offlineCache.match(BASE_URL + "audio/classic-1.mp3")).status,
      200
    );

    service.destroy();
  });

  it("discards a stale partial cache entry and downloads the full file", async () => {
    const audioUrl = BASE_URL + "audio/classic-1.mp3";
    const cacheStorage = createCacheStorage({
      [OFFLINE_CACHE_NAME]: new Map([
        [
          audioUrl,
          new Response("12345", {
            status: 206,
            headers: { "content-range": "bytes 0-4/10" },
          }),
        ],
      ]),
    });
    const { service, calls } = createService({ cacheStorage });
    await service.load();

    const result = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    assert.equal(result.status, OFFLINE_STATUS.DOWNLOADED);
    assert.ok(calls.some((call) => call.url === audioUrl));

    const stored = await cacheStorage.caches
      .get(OFFLINE_CACHE_NAME)
      .match(audioUrl);
    assert.equal(stored.status, 200);
    assert.equal(await stored.text(), "12345");

    service.destroy();
  });

  it("does not treat an encoded response's content-length as the body size", async () => {
    const fetchFn = async (url) => {
      if (url === MANIFEST_URL) {
        return new Response(JSON.stringify(createManifest()), { status: 200 });
      }

      const size = url.endsWith("classic-1.mp3") ? 5 : 7;

      return new Response("x".repeat(size), {
        status: 200,
        headers: {
          "content-encoding": "gzip",
          "content-length": "2",
        },
      });
    };

    const { service, cacheStorage } = createService({ fetchFn });
    await service.load();

    const result = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    assert.equal(result.status, OFFLINE_STATUS.DOWNLOADED);

    const stored = await cacheStorage.caches
      .get(OFFLINE_CACHE_NAME)
      .match(BASE_URL + "audio/classic-1.mp3");
    assert.equal(stored.headers.get("content-encoding"), null);
    assert.equal(stored.headers.get("content-length"), "5");

    service.destroy();
  });

  it("does not mark a truncated download as complete", async () => {
    const fetchFn = async (url) => {
      if (url === MANIFEST_URL) {
        return new Response(JSON.stringify(createManifest()), { status: 200 });
      }

      return new Response("123", {
        status: 200,
        headers: { "content-length": "5" },
      });
    };

    const { service, cacheStorage } = createService({ fetchFn });
    await service.load();

    const result = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    assert.equal(result.status, OFFLINE_STATUS.ERROR);
    assert.match(result.error, /incomplete/i);
    assert.equal(
      await cacheStorage.caches
        .get(OFFLINE_CACHE_NAME)
        .match(BASE_URL + "audio/classic-1.mp3"),
      undefined
    );

    service.destroy();
  });

  it("does not download a collection twice", async () => {
    const { service, calls } = createService();
    await service.load();

    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    const callCount = calls.length;

    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);

    assert.equal(calls.length, callCount);

    service.destroy();
  });

  it("keeps completed files after a failure and resumes on retry", async () => {
    let failSecondFile = true;
    const { service, calls, content } = createService();
    const originalFetch = service.fetchFn;

    service.fetchFn = async (url, options) => {
      if (failSecondFile && url.endsWith("classic-2.mp3")) {
        throw new Error("network interrupted");
      }

      return originalFetch(url, options);
    };

    await service.load();

    const failed = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    assert.equal(failed.status, OFFLINE_STATUS.ERROR);
    assert.match(failed.error, /network interrupted/);
    assert.equal(failed.downloadedBytes, 5);

    failSecondFile = false;
    const beforeRetry = calls.length;
    const retried = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    assert.equal(retried.status, OFFLINE_STATUS.DOWNLOADED);
    assert.equal(
      calls.slice(beforeRetry).filter((call) => call.url.endsWith("classic-1.mp3"))
        .length,
      0
    );
    assert.ok(content.has(BASE_URL + "audio/classic-2.mp3"));

    service.destroy();
  });

  it("supports cancelling an in-progress download", async () => {
    let fetchStarted;
    const started = new Promise((resolve) => {
      fetchStarted = resolve;
    });

    const { service } = createService({
      fetchFn: async (url, options = {}) => {
        if (url === MANIFEST_URL) {
          return new Response(JSON.stringify(createManifest()));
        }

        fetchStarted();

        return new Promise((resolve, reject) => {
          options.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      },
    });

    await service.load();

    const download = service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    await started;
    service.cancel(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);

    const result = await download;

    assert.equal(result.status, OFFLINE_STATUS.NOT_DOWNLOADED);
    assert.equal(result.error, null);

    service.destroy();
  });

  it("removes only the selected collection from the offline cache", async () => {
    const { service, cacheStorage } = createService();
    await service.load();
    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    await service.download(OFFLINE_COLLECTION_ID.PUZZLES);

    const offlineCache = cacheStorage.caches.get(OFFLINE_CACHE_NAME);
    const shellCache = createCache(
      new Map([[BASE_URL + "assets/app.js", new Response("shell")]])
    );
    cacheStorage.caches.set(SHELL_CACHE_NAME, shellCache);

    const removed = await service.remove(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);

    assert.equal(removed.status, OFFLINE_STATUS.NOT_DOWNLOADED);
    assert.equal(
      await offlineCache.match(BASE_URL + "audio/classic-1.mp3"),
      undefined
    );
    assert.ok(
      await offlineCache.match(BASE_URL + "data/puzzles/mateIn1.json")
    );
    assert.ok(await shellCache.match(BASE_URL + "assets/app.js"));

    service.destroy();
  });

  it("accounts for storage used across downloaded collections", async () => {
    const storageManager = {
      async estimate() {
        return { quota: 1000, usage: 400 };
      },
    };
    const { service } = createService({ storageManager });

    await service.load();
    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    await service.download(OFFLINE_COLLECTION_ID.PUZZLES);

    assert.equal(service.getTotalStoredBytes(), 23);

    const storage = await service.getStorageInfo();
    assert.equal(storage.quota, 1000);
    assert.equal(storage.available, 600);

    service.destroy();
  });

  it("removes cached files that are no longer in any collection", async () => {
    const removedUrl = BASE_URL + "audio/removed-song.mp3";
    const cacheStorage = createCacheStorage({
      [OFFLINE_CACHE_NAME]: new Map([
        [BASE_URL + "audio/classic-1.mp3", new Response("12345")],
        [removedUrl, new Response("stale")],
      ]),
      [SHELL_CACHE_NAME]: new Map([[removedUrl, new Response("shell copy")]]),
    });
    const { service, calls } = createService({ cacheStorage });

    const collections = await service.load();
    const classic = collections.find(
      (c) => c.id === OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    const offlineCache = cacheStorage.caches.get(OFFLINE_CACHE_NAME);
    assert.equal(await offlineCache.match(removedUrl), undefined);
    assert.ok(await offlineCache.match(BASE_URL + "audio/classic-1.mp3"));
    // The PWA shell cache is never touched by reconciliation.
    assert.ok(
      await cacheStorage.caches.get(SHELL_CACHE_NAME).match(removedUrl)
    );
    // Sizes/status are recalculated against the current collection only.
    assert.equal(classic.storedBytes, 5);
    assert.equal(classic.downloadedBytes, 5);
    assert.equal(classic.status, OFFLINE_STATUS.NOT_DOWNLOADED);

    // The stale (now removed) track must not be attempted or block download.
    const result = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );
    assert.equal(result.status, OFFLINE_STATUS.DOWNLOADED);
    assert.equal(calls.some((call) => call.url === removedUrl), false);

    service.destroy();
  });

  it("picks up tracks added to the manifest on reload", async () => {
    let manifest = createManifest();
    const fetchFn = async (url, options = {}) => {
      if (url === MANIFEST_URL) {
        return new Response(JSON.stringify(manifest), { status: 200 });
      }
      const content = {
        [BASE_URL + "audio/classic-1.mp3"]: "12345",
        [BASE_URL + "audio/classic-2.mp3"]: "1234567",
        [BASE_URL + "audio/classic-3.mp3"]: "123",
      };
      return content[url]
        ? new Response(content[url], { status: 200 })
        : new Response("missing", { status: 404 });
    };
    const { service } = createService({ fetchFn });
    await service.load();
    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    assert.equal(
      service.getCollection(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC).status,
      OFFLINE_STATUS.DOWNLOADED
    );

    manifest = createManifest();
    manifest.collections[0].files.push({
      path: "audio/classic-3.mp3",
      size: 3,
      shellCached: false,
    });

    const collections = await service.load();
    const classic = collections.find(
      (c) => c.id === OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );
    assert.equal(classic.totalBytes, 15);
    assert.equal(classic.status, OFFLINE_STATUS.NOT_DOWNLOADED);
    assert.equal(classic.downloadedBytes, 12);

    const result = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );
    assert.equal(result.status, OFFLINE_STATUS.DOWNLOADED);
    assert.equal(result.downloadedBytes, 15);

    service.destroy();
  });

  it("re-downloads a cached file whose size changed at the same URL", async () => {
    const audioUrl = BASE_URL + "audio/classic-1.mp3";
    const cacheStorage = createCacheStorage({
      [OFFLINE_CACHE_NAME]: new Map([[audioUrl, new Response("old-version!")]]),
    });
    const { service, calls } = createService({ cacheStorage });
    await service.load();

    const offlineCache = cacheStorage.caches.get(OFFLINE_CACHE_NAME);
    assert.equal(await offlineCache.match(audioUrl), undefined);

    const result = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );
    assert.equal(result.status, OFFLINE_STATUS.DOWNLOADED);
    assert.ok(calls.some((call) => call.url === audioUrl));
    assert.equal(await (await offlineCache.match(audioUrl)).text(), "12345");

    service.destroy();
  });

  it("detects a same-size content change via the manifest hash", async () => {
    const manifest = createManifest();
    manifest.collections[0].files[0].hash = sha256("12345");
    manifest.collections[0].files[1].hash = sha256("1234567");

    const cacheStorage = createCacheStorage({
      [OFFLINE_CACHE_NAME]: new Map([
        [BASE_URL + "audio/classic-1.mp3", new Response("99999")],
        [BASE_URL + "audio/classic-2.mp3", new Response("1234567")],
      ]),
    });
    const { service } = createService({ manifest, cacheStorage });

    const collections = await service.load();
    const classic = collections.find(
      (c) => c.id === OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );

    // classic-1 changed (same size, different bytes) -> evicted;
    // classic-2 unchanged -> preserved.
    assert.equal(classic.downloadedBytes, 7);
    assert.equal(classic.status, OFFLINE_STATUS.NOT_DOWNLOADED);
    const offlineCache = cacheStorage.caches.get(OFFLINE_CACHE_NAME);
    assert.equal(
      await offlineCache.match(BASE_URL + "audio/classic-1.mp3"),
      undefined
    );
    assert.ok(await offlineCache.match(BASE_URL + "audio/classic-2.mp3"));

    const result = await service.download(
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );
    assert.equal(result.status, OFFLINE_STATUS.DOWNLOADED);

    service.destroy();
  });

  it("keeps a valid hash-verified download without re-fetching", async () => {
    const manifest = createManifest();
    manifest.collections[0].files[0].hash = sha256("12345");
    manifest.collections[0].files[1].hash = sha256("1234567");

    const cacheStorage = createCacheStorage({
      [OFFLINE_CACHE_NAME]: new Map([
        [BASE_URL + "audio/classic-1.mp3", new Response("12345")],
        [BASE_URL + "audio/classic-2.mp3", new Response("1234567")],
      ]),
    });
    const { service, calls } = createService({ manifest, cacheStorage });
    await service.load();

    const classic = service.getCollection(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    assert.equal(classic.status, OFFLINE_STATUS.DOWNLOADED);

    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    assert.equal(
      calls.some((call) => call.url.includes("classic-")),
      false
    );

    service.destroy();
  });

  it("does not delete a track shared with another collection on remove", async () => {
    const manifest = createManifest();
    manifest.collections.push({
      id: OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS,
      type: "music",
      station: "christmas",
      label: "Christmas station",
      description: "Christmas music",
      files: [
        { path: "audio/classic-1.mp3", size: 5, shellCached: false },
        { path: "audio/christmas-1.mp3", size: 4, shellCached: false },
      ],
    });
    const fetchFn = async (url, options = {}) => {
      if (url === MANIFEST_URL) {
        return new Response(JSON.stringify(manifest), { status: 200 });
      }
      const bodies = {
        [BASE_URL + "audio/classic-1.mp3"]: "12345",
        [BASE_URL + "audio/classic-2.mp3"]: "1234567",
        [BASE_URL + "audio/christmas-1.mp3"]: "4444",
      };
      return bodies[url]
        ? new Response(bodies[url], { status: 200 })
        : new Response("missing", { status: 404 });
    };
    const { service, cacheStorage } = createService({ fetchFn });
    await service.load();
    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    await service.download(OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS);

    await service.remove(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);

    const offlineCache = cacheStorage.caches.get(OFFLINE_CACHE_NAME);
    // Shared file survives for Christmas; unshared Classic file is gone.
    assert.ok(await offlineCache.match(BASE_URL + "audio/classic-1.mp3"));
    assert.equal(
      await offlineCache.match(BASE_URL + "audio/classic-2.mp3"),
      undefined
    );
    assert.equal(
      service.getCollection(OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS).status,
      OFFLINE_STATUS.DOWNLOADED
    );

    service.destroy();
  });

  it("does not clobber an in-progress download when reloading", async () => {
    let fetchStarted;
    const started = new Promise((resolve) => (fetchStarted = resolve));
    const { service } = createService({
      fetchFn: async (url, options = {}) => {
        if (url === MANIFEST_URL) {
          return new Response(JSON.stringify(createManifest()));
        }
        fetchStarted();
        return new Promise((resolve, reject) => {
          options.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError"))
          );
        });
      },
    });
    await service.load();
    const download = service.download(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    await started;

    // Reloading (panel reopen) must preserve the running download.
    const collections = await service.load();
    assert.equal(
      collections.find((c) => c.id === OFFLINE_COLLECTION_ID.MUSIC_CLASSIC)
        .status,
      OFFLINE_STATUS.DOWNLOADING
    );

    service.cancel(OFFLINE_COLLECTION_ID.MUSIC_CLASSIC);
    const result = await download;
    assert.equal(result.status, OFFLINE_STATUS.NOT_DOWNLOADED);

    service.destroy();
  });

  it("handles unavailable storage estimates gracefully", async () => {
    const { service } = createService({
      storageManager: {
        async estimate() {
          throw new Error("not supported");
        },
      },
    });

    assert.equal(await service.getStorageInfo(), null);
    assert.equal(computeAvailableStorage(null), null);
    assert.equal(formatBytes(null), "Unknown size");

    service.destroy();
  });
});
