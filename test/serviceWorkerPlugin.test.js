import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  collectPublicAssets,
  createCacheName,
  createServiceWorkerSource,
  normalizeBase,
} from '../scripts/vite-plugin-service-worker.js';

const publicDir = fileURLToPath(new URL('../public', import.meta.url));

describe('service worker build plugin', () => {
  it('normalizes the deployment base path', () => {
    assert.equal(normalizeBase('/little-dragon-chess'), '/little-dragon-chess/');
    assert.equal(normalizeBase('/little-dragon-chess/'), '/little-dragon-chess/');
    assert.equal(normalizeBase('/'), '/');
    assert.equal(normalizeBase(undefined), '/');
  });

  it('creates a stable cache name from the build version seed', () => {
    const first = createCacheName('little-dragon-chess', 'index-abc.js\nindex-def.css');
    const second = createCacheName('little-dragon-chess', 'index-abc.js\nindex-def.css');
    const changed = createCacheName('little-dragon-chess', 'index-xyz.js\nindex-def.css');

    assert.equal(first, second);
    assert.notEqual(first, changed);
    assert.match(first, /^little-dragon-chess-[a-f0-9]{12}$/);
  });

  it('includes precache URLs and leaves no template placeholders', () => {
    const source = createServiceWorkerSource({
      base: '/little-dragon-chess/',
      cachePrefix: 'little-dragon-chess',
      cacheName: 'little-dragon-chess-abc123',
      precacheUrls: ['/little-dragon-chess/index.html'],
    });

    assert.match(source, /BASE_PATH = "\/little-dragon-chess\/"/);
    assert.match(source, /CACHE_NAME = "little-dragon-chess-abc123"/);
    assert.match(source, /\/little-dragon-chess\/index\.html/);
    assert.doesNotMatch(source, /__[A-Z_]+__/);
  });

  it('collects public shell assets but never audio or puzzle data', () => {
    const assets = collectPublicAssets(publicDir);
    const fileNames = assets.map((asset) => asset.fileName);

    assert.ok(fileNames.includes('manifest.webmanifest'));
    assert.ok(fileNames.includes('icon-192.png'));
    assert.ok(fileNames.includes('images/dragons/hatchling.webp'));
    assert.ok(fileNames.every((fileName) => !fileName.startsWith('audio/')));
    assert.ok(fileNames.every((fileName) => !fileName.startsWith('data/')));
  });
});
