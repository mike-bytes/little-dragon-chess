import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  buildPrecacheUrls,
  collectPublicAssets,
  getPrecacheUrls,
} from '../scripts/vite-plugin-service-worker.js';
import { buildOfflineManifest } from '../scripts/vite-plugin-offline-content.js';
import { DRAGONLAND_MAP_IMAGES } from '../src/constants/dragonland.js';
import {
  MUSIC_STATION_DETAILS,
  MUSIC_TRACKS,
} from '../src/constants/music.js';
import { OFFLINE_COLLECTION_ID } from '../src/constants/offlineContent.js';

const BASE = '/little-dragon-chess/';
const publicDir = fileURLToPath(new URL('../public', import.meta.url));
const srcDir = fileURLToPath(new URL('../src', import.meta.url));

const IMAGE_EXTENSIONS = /\.(png|webp|jpe?g|gif|avif|svg|ico)$/i;

function listFiles(directory, relativeDirectory = '') {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const relativePath = relativeDirectory
      ? `${relativeDirectory}/${entry.name}`
      : entry.name;
    if (entry.isDirectory()) {
      files.push(...listFiles(`${directory}/${entry.name}`, relativePath));
    } else {
      files.push(relativePath);
    }
  }
  return files;
}

function precacheUrls() {
  return buildPrecacheUrls({
    base: BASE,
    bundleFiles: [
      'index.html',
      'assets/index-test.js',
      'assets/index-test.css',
      'offline-manifest.json',
    ],
    publicAssets: collectPublicAssets(publicDir),
  });
}

function relativePrecachePaths() {
  return precacheUrls().map((url) => url.slice(BASE.length));
}

/** Literal image paths referenced anywhere in src (static or in templates). */
function referencedImagePaths() {
  const found = new Set();
  const pattern = /images\/[\w.\-/]+?\.(?:png|webp|jpe?g|gif|avif|svg|ico)/gi;

  for (const file of listFiles(srcDir)) {
    if (!/\.(js|vue|css|scss)$/.test(file)) continue;
    const text = readFileSync(`${srcDir}/${file}`, 'utf8');
    for (const match of text.matchAll(pattern)) found.add(match[0]);
  }

  return found;
}

describe('precache manifest', () => {
  it('includes every locally supplied image on disk', () => {
    const precached = new Set(relativePrecachePaths());
    const imagesOnDisk = listFiles(publicDir).filter((file) =>
      IMAGE_EXTENSIONS.test(file)
    );

    assert.ok(imagesOnDisk.length > 0);
    for (const image of imagesOnDisk) {
      assert.ok(precached.has(image), `not precached: ${image}`);
      assert.ok(!image.startsWith('audio/'), `audio leaked: ${image}`);
    }
  });

  it('includes every image referenced from src, including dynamic templates', () => {
    const precached = new Set(relativePrecachePaths());
    const referenced = referencedImagePaths();

    // Sanity: the scan must actually find the known dynamic/literal refs.
    assert.ok(referenced.has('images/dragons/hatchling.webp'));
    assert.ok(referenced.has('images/teacher/professor-board.webp'));
    assert.ok(referenced.has('images/radio/dragon-radio.webp'));

    for (const image of referenced) {
      assert.ok(precached.has(image), `referenced but not precached: ${image}`);
      assert.ok(
        existsSync(`${publicDir}/${image}`),
        `referenced but missing on disk: ${image}`
      );
    }
  });

  it('includes both Dragonland theme maps', () => {
    const precached = new Set(relativePrecachePaths());

    for (const theme of ['original', 'christmas']) {
      const image = `images/maps/${DRAGONLAND_MAP_IMAGES[theme]}`;
      assert.ok(precached.has(image), `missing theme map: ${image}`);
    }
  });

  it('includes both music station artworks and app icons', () => {
    const precached = new Set(relativePrecachePaths());

    for (const station of Object.values(MUSIC_STATION_DETAILS)) {
      assert.ok(
        precached.has(station.radioImage),
        `missing station artwork: ${station.radioImage}`
      );
    }
    for (const icon of [
      'icon-192.png',
      'icon-512.png',
      'icon-maskable-512.png',
      'apple-touch-icon.png',
      'manifest.webmanifest',
    ]) {
      assert.ok(precached.has(icon), `missing shell asset: ${icon}`);
    }
  });

  it('is de-duplicated, sorted, same-origin, and excludes audio/data/sw', () => {
    const urls = buildPrecacheUrls({
      base: BASE,
      // Deliberately feed duplicates and the worker/maps themselves.
      bundleFiles: ['index.html', 'sw.js', 'assets/app.js.map', 'assets/app.js'],
      publicAssets: [
        { fileName: 'index.html', hash: 'x' },
        { fileName: 'images/maps/dragonland-map.webp', hash: 'y' },
      ],
    });

    assert.equal(new Set(urls).size, urls.length);
    assert.deepEqual(urls, [...urls].sort());
    assert.ok(urls.every((url) => url.startsWith(BASE)));
    assert.ok(!urls.some((url) => url.endsWith('sw.js')));
    assert.ok(!urls.some((url) => url.endsWith('.map')));
    assert.ok(!urls.some((url) => /^https?:\/\//.test(url)));

    const real = precacheUrls();
    assert.ok(!real.some((url) => url.includes('/audio/')));
    assert.ok(!real.some((url) => url.includes('/data/')));
    assert.ok(!real.some((url) => /\.(mp3|m4a|ogg|wav|aac)$/i.test(url)));
  });

  it('reports a sane total precache size with no duplicate bytes', () => {
    const paths = relativePrecachePaths();
    let total = 0;
    let imageTotal = 0;
    let imageCount = 0;

    for (const relativePath of paths) {
      // Bundle assets are not on disk in this unit test; count public files.
      const diskPath = `${publicDir}/${relativePath}`;
      if (!existsSync(diskPath) || !statSync(diskPath).isFile()) continue;
      const size = statSync(diskPath).size;
      total += size;
      if (IMAGE_EXTENSIONS.test(relativePath)) {
        imageTotal += size;
        imageCount += 1;
      }
    }

    assert.ok(imageCount >= 17, `expected >=17 images, got ${imageCount}`);
    assert.ok(imageTotal > 0);
    assert.ok(total >= imageTotal);
  });

  it('includes the curated offline puzzle collection in the production precache', () => {
    const urls = getPrecacheUrls({
      base: BASE,
      bundleFiles: ['index.html', 'assets/index.js'],
      publicAssets: collectPublicAssets(publicDir),
    });

    const offlineUrl = BASE + 'data/puzzles/offline-puzzles.json';
    assert.ok(urls.includes(offlineUrl), 'offline puzzle collection is not precached');
  });

  it('does not precache the online puzzle indexes, only the curated offline collection', () => {
    const urls = getPrecacheUrls({
      base: BASE,
      bundleFiles: [],
      publicAssets: collectPublicAssets(publicDir),
    });

    const onlineIndexes = urls.filter((url) =>
      url.startsWith(BASE + 'data/puzzles/') && url.endsWith('.json')
    );

    assert.deepEqual(onlineIndexes, [BASE + 'data/puzzles/offline-puzzles.json']);
  });

  it('keeps user-managed music downloads separate from the app shell', () => {
    const shellFiles = new Set(
      collectPublicAssets(publicDir).map((asset) => asset.fileName)
    );
    const manifest = buildOfflineManifest({
      publicDir,
      base: BASE,
      shellFiles,
    });

    const classic = manifest.collections.find(
      (collection) => collection.id === OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );
    const christmas = manifest.collections.find(
      (collection) =>
        collection.id === OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS
    );

    // Both stations stay independent downloadable collections, and none of
    // their files is (or should become) part of the shell precache.
    assert.deepEqual(
      classic.files.map((file) => file.path),
      MUSIC_TRACKS.default.map((track) => `audio/${track.file}`)
    );
    assert.deepEqual(
      christmas.files.map((file) => file.path),
      MUSIC_TRACKS.christmas.map((track) => `audio/${track.file}`)
    );
    for (const file of [...classic.files, ...christmas.files]) {
      assert.equal(file.shellCached, false, file.path);
      assert.ok(!relativePrecachePaths().includes(file.path), file.path);
    }
    assert.equal(classic.station, 'classic');
    assert.equal(christmas.station, 'christmas');
  });
});
