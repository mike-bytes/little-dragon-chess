import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createServiceWorkerSource } from '../scripts/vite-plugin-service-worker.js';
import { OFFLINE_CACHE_NAME } from '../src/constants/offlineContent.js';

const ORIGIN = 'https://little-dragon.test';
const BASE_PATH = '/little-dragon-chess/';
const BASE_URL = ORIGIN + BASE_PATH;
const INDEX_URL = BASE_URL + 'index.html';
const CACHE_PREFIX = 'little-dragon-chess';
const CACHE_NAME = 'little-dragon-chess-test';
const MAP_IMAGE_URL = BASE_URL + 'images/maps/dragonland-christmas.webp';
const PRECACHE_URLS = [INDEX_URL, BASE_URL + 'assets/app.js', MAP_IMAGE_URL];

function createHarness() {
  const cacheStorage = new Map();
  let networkError = null;
  let networkResponse = (request) => new Response(String(request));

  const fetchMock = async (request) => {
    if (networkError) throw networkError;
    return networkResponse(request);
  };

  const openCache = (name) => {
    if (!cacheStorage.has(name)) cacheStorage.set(name, new Map());

    const entries = cacheStorage.get(name);

    return {
      async add(url) {
        const response = await fetchMock(url);
        entries.set(String(url), response.clone());
      },
      async addAll(urls) {
        for (const url of urls) {
          await this.add(url);
        }
      },
    };
  };

  const cachesMock = {
    open: async (name) => openCache(name),
    keys: async () => [...cacheStorage.keys()],
    delete: async (name) => cacheStorage.delete(name),
    match: async (request, options = {}) => {
      const key =
        typeof request === 'string' ? new URL(request, ORIGIN).href : request.url;
      const names = options.cacheName
        ? [options.cacheName]
        : [...cacheStorage.keys()];

      for (const name of names) {
        const entries = cacheStorage.get(name);
        if (entries?.has(key)) return entries.get(key);
      }

      return undefined;
    },
  };

  const listeners = new Map();
  let skipWaitingCalls = 0;
  const selfMock = {
    location: { origin: ORIGIN },
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    skipWaiting() {
      skipWaitingCalls += 1;
      return Promise.resolve();
    },
  };

  const source = createServiceWorkerSource({
    base: BASE_PATH,
    cachePrefix: CACHE_PREFIX,
    cacheName: CACHE_NAME,
    precacheUrls: PRECACHE_URLS,
  });

  vm.runInNewContext(source, {
    self: selfMock,
    caches: cachesMock,
    fetch: fetchMock,
    Response,
    Headers,
    URL,
    Promise,
    console: { warn() {} },
  });

  return {
    cacheStorage,
    listeners,
    get skipWaitingCalls() {
      return skipWaitingCalls;
    },
    goOffline() {
      networkError = new TypeError('offline');
    },
    setNetworkResponse(responseFactory) {
      networkResponse = responseFactory;
    },
  };
}

function runLifecycleEvent(harness, type) {
  const pending = [];
  harness.listeners.get(type)({
    waitUntil(promise) {
      pending.push(promise);
    },
  });
  return Promise.all(pending);
}

function runFetchEvent(harness, request) {
  let responsePromise;
  harness.listeners.get('fetch')({
    request,
    respondWith(promise) {
      responsePromise = promise;
    },
  });
  return responsePromise;
}

function navigationRequest() {
  return {
    method: 'GET',
    url: BASE_URL,
    mode: 'navigate',
    destination: 'document',
  };
}

function runMessageEvent(harness, data) {
  harness.listeners.get('message')({ data });
}

describe('service worker runtime', () => {
  it('precaches the shell and removes only old Little Dragon caches', async () => {
    const harness = createHarness();

    harness.cacheStorage.set(CACHE_PREFIX + '-old', new Map());
    harness.cacheStorage.set('unrelated-cache', new Map());

    await runLifecycleEvent(harness, 'install');

    const installed = harness.cacheStorage.get(CACHE_NAME);
    assert.deepEqual([...installed.keys()].sort(), [...PRECACHE_URLS].sort());

    await runLifecycleEvent(harness, 'activate');

    assert.equal(harness.cacheStorage.has(CACHE_PREFIX + '-old'), false);
    assert.equal(harness.cacheStorage.has('unrelated-cache'), true);
    assert.equal(harness.cacheStorage.has(CACHE_NAME), true);
  });

  it('serves the cached app shell when navigation fails offline', async () => {
    const harness = createHarness();
    await runLifecycleEvent(harness, 'install');
    harness.goOffline();

    const response = await runFetchEvent(harness, navigationRequest());

    assert.equal(response.status, 200);
    assert.equal(await response.text(), INDEX_URL);
  });

  it('serves precached artwork offline (dynamic Dragonland map image)', async () => {
    const harness = createHarness();
    await runLifecycleEvent(harness, 'install');
    harness.goOffline();

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: MAP_IMAGE_URL,
      mode: 'same-origin',
      destination: 'image',
    });

    assert.equal(response.status, 200);
    assert.equal(await response.text(), MAP_IMAGE_URL);
  });

  it('serves the cached shell for a direct index.html navigation offline', async () => {
    const harness = createHarness();
    await runLifecycleEvent(harness, 'install');
    harness.goOffline();

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: INDEX_URL,
      mode: 'navigate',
      destination: 'document',
    });

    assert.equal(response.status, 200);
    assert.equal(await response.text(), INDEX_URL);
  });

  it('supports range requests for downloaded Christmas music offline', async () => {
    const harness = createHarness();
    const audioUrl = BASE_URL + 'audio/christmas/christmas-is-here.mp3';

    harness.cacheStorage.set(
      OFFLINE_CACHE_NAME,
      new Map([[audioUrl, new Response('downloaded christmas')]])
    );
    harness.goOffline();

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: audioUrl,
      mode: 'no-cors',
      destination: 'audio',
      headers: new Headers({ range: 'bytes=0-10' }),
    });

    assert.equal(response.status, 206);
    assert.equal(await response.text(), 'downloaded ');
    assert.equal(response.headers.get('Content-Range'), 'bytes 0-10/20');
  });

  it('uses the network for HTML first and keeps the cached shell intact', async () => {
    const harness = createHarness();
    await runLifecycleEvent(harness, 'install');
    harness.setNetworkResponse(() => new Response('fresh deployment'));

    const response = await runFetchEvent(harness, navigationRequest());

    assert.equal(await response.text(), 'fresh deployment');
    assert.equal(await harness.cacheStorage.get(CACHE_NAME).get(INDEX_URL).text(), INDEX_URL);
  });

  it('returns a graceful offline response for uncached assets', async () => {
    const harness = createHarness();
    await runLifecycleEvent(harness, 'install');
    harness.goOffline();

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: BASE_URL + 'assets/not-cached.js',
      mode: 'same-origin',
      destination: 'script',
    });

    assert.equal(response.status, 503);
  });

  it('serves downloaded music from the offline content cache', async () => {
    const harness = createHarness();
    await runLifecycleEvent(harness, 'install');

    const audioUrl = BASE_URL + 'audio/original/baby-dragons1.mp3';
    const offlineCache = new Map([
      [audioUrl, new Response('downloaded music')],
    ]);
    harness.cacheStorage.set(OFFLINE_CACHE_NAME, offlineCache);
    harness.goOffline();

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: audioUrl,
      mode: 'no-cors',
      destination: 'audio',
    });

    assert.equal(await response.text(), 'downloaded music');
  });

  it('supports range requests for downloaded music', async () => {
    const harness = createHarness();
    const audioUrl = BASE_URL + 'audio/original/baby-dragons1.mp3';

    harness.cacheStorage.set(
      OFFLINE_CACHE_NAME,
      new Map([[audioUrl, new Response('downloaded music')]])
    );

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: audioUrl,
      mode: 'no-cors',
      destination: 'audio',
      headers: new Headers({ range: 'bytes=0-3' }),
    });

    assert.equal(response.status, 206);
    assert.equal(await response.text(), 'down');
    assert.equal(response.headers.get('Content-Range'), 'bytes 0-3/16');
    assert.equal(response.headers.get('Content-Length'), '4');
    assert.equal(response.headers.get('Accept-Ranges'), 'bytes');
  });

  it('supports suffix and open-ended range requests for downloaded music', async () => {
    const harness = createHarness();
    const audioUrl = BASE_URL + 'audio/original/baby-dragons1.mp3';

    harness.cacheStorage.set(
      OFFLINE_CACHE_NAME,
      new Map([[audioUrl, new Response('downloaded music')]])
    );

    const suffix = await runFetchEvent(harness, {
      method: 'GET',
      url: audioUrl,
      mode: 'no-cors',
      destination: 'audio',
      headers: new Headers({ range: 'bytes=-4' }),
    });

    assert.equal(suffix.status, 206);
    assert.equal(await suffix.text(), 'usic');
    assert.equal(suffix.headers.get('Content-Range'), 'bytes 12-15/16');
    assert.equal(suffix.headers.get('Content-Length'), '4');

    harness.cacheStorage.set(
      OFFLINE_CACHE_NAME,
      new Map([[audioUrl, new Response('downloaded music')]])
    );

    const openEnded = await runFetchEvent(harness, {
      method: 'GET',
      url: audioUrl,
      mode: 'no-cors',
      destination: 'audio',
      headers: new Headers({ range: 'bytes=10-' }),
    });

    assert.equal(openEnded.status, 206);
    assert.equal(await openEnded.text(), ' music');
    assert.equal(openEnded.headers.get('Content-Range'), 'bytes 10-15/16');
    assert.equal(openEnded.headers.get('Content-Length'), '6');
  });

  it('rejects unsatisfiable range requests for downloaded music', async () => {
    const harness = createHarness();
    const audioUrl = BASE_URL + 'audio/original/baby-dragons1.mp3';

    harness.cacheStorage.set(
      OFFLINE_CACHE_NAME,
      new Map([[audioUrl, new Response('downloaded music')]])
    );

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: audioUrl,
      mode: 'no-cors',
      destination: 'audio',
      headers: new Headers({ range: 'bytes=99-' }),
    });

    assert.equal(response.status, 416);
    assert.equal(response.headers.get('Content-Range'), 'bytes */16');
  });

  it('falls back to the network for music that was not downloaded', async () => {
    const harness = createHarness();
    await runLifecycleEvent(harness, 'install');
    harness.setNetworkResponse(() => new Response('streamed music'));

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: BASE_URL + 'audio/original/baby-dragons1.mp3',
      mode: 'no-cors',
      destination: 'audio',
    });

    assert.equal(await response.text(), 'streamed music');
  });

  it('keeps user-managed offline content when shell caches are replaced', async () => {
    const harness = createHarness();
    const offlineUrl = BASE_URL + 'audio/original/baby-dragons1.mp3';

    harness.cacheStorage.set(CACHE_PREFIX + '-old', new Map());
    harness.cacheStorage.set(
      OFFLINE_CACHE_NAME,
      new Map([[offlineUrl, new Response('keep me')]])
    );

    await runLifecycleEvent(harness, 'activate');

    assert.equal(harness.cacheStorage.has(CACHE_PREFIX + '-old'), false);
    assert.equal(harness.cacheStorage.has(OFFLINE_CACHE_NAME), true);
  });

  it('serves downloaded puzzle data offline', async () => {
    const harness = createHarness();
    await runLifecycleEvent(harness, 'install');

    const dataUrl = BASE_URL + 'data/puzzles/mateIn1.json';
    harness.cacheStorage.set(
      OFFLINE_CACHE_NAME,
      new Map([[dataUrl, new Response('[{"id":"offline"}]')]])
    );
    harness.goOffline();

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: dataUrl,
      mode: 'same-origin',
      destination: '',
    });

    assert.equal(await response.text(), '[{"id":"offline"}]');
  });

  it('fetches the offline manifest from the network instead of the precache', async () => {
    const harness = createHarness();
    const manifestUrl = BASE_URL + 'offline-manifest.json';
    harness.cacheStorage.set(
      CACHE_NAME,
      new Map([[manifestUrl, new Response('{"stale":true}')]])
    );
    harness.setNetworkResponse(
      () => new Response('{"collections":["music-classic"]}')
    );

    const response = await runFetchEvent(harness, {
      method: 'GET',
      url: manifestUrl,
      mode: 'same-origin',
      destination: '',
    });

    assert.equal(await response.text(), '{"collections":["music-classic"]}');

    // Offline, the cached manifest is still usable as a fallback.
    harness.goOffline();
    const offlineResponse = await runFetchEvent(harness, {
      method: 'GET',
      url: manifestUrl,
      mode: 'same-origin',
      destination: '',
    });
    assert.equal(await offlineResponse.text(), '{"stale":true}');
  });

  it('never skips waiting automatically during install or activate', async () => {
    const harness = createHarness();

    await runLifecycleEvent(harness, 'install');
    await runLifecycleEvent(harness, 'activate');

    assert.equal(harness.skipWaitingCalls, 0);
  });

  it('only skips waiting after an explicit SKIP_WAITING message', async () => {
    const harness = createHarness();

    runMessageEvent(harness, { type: 'SOMETHING_ELSE' });
    assert.equal(harness.skipWaitingCalls, 0);

    runMessageEvent(harness, { type: 'SKIP_WAITING' });
    assert.equal(harness.skipWaitingCalls, 1);
  });
});
