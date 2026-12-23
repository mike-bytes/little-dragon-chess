import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  buildOfflineManifest,
  getCollectionDownloadSize,
  getManifestDownloadSize,
} from "../scripts/vite-plugin-offline-content.js";
import { collectPublicAssets } from "../scripts/vite-plugin-service-worker.js";
import { MUSIC_TRACKS } from "../src/constants/music.js";
import {
  OFFLINE_COLLECTION_ID,
  OFFLINE_MANIFEST_VERSION,
} from "../src/constants/offlineContent.js";

const publicDir = fileURLToPath(new URL("../public", import.meta.url));

function createManifest() {
  const shellFiles = new Set(
    collectPublicAssets(publicDir).map((asset) => asset.fileName)
  );

  return buildOfflineManifest({
    publicDir,
    base: "/little-dragon-chess/",
    shellFiles,
  });
}

describe("offline content manifest", () => {
  it("describes the three real downloadable collections", () => {
    const manifest = createManifest();

    assert.equal(manifest.version, OFFLINE_MANIFEST_VERSION);
    assert.deepEqual(manifest.missingFiles, []);
    assert.deepEqual(
      manifest.collections.map((collection) => collection.id),
      [
        OFFLINE_COLLECTION_ID.MUSIC_CLASSIC,
        OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS,
        OFFLINE_COLLECTION_ID.PUZZLES,
      ]
    );
  });

  it("lists every music file for each station with its real size", () => {
    const manifest = createManifest();
    const classic = manifest.collections.find(
      (collection) => collection.id === OFFLINE_COLLECTION_ID.MUSIC_CLASSIC
    );
    const christmas = manifest.collections.find(
      (collection) => collection.id === OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS
    );

    assert.deepEqual(
      classic.files.map((file) => file.path),
      MUSIC_TRACKS.default.map((track) => `audio/${track.file}`)
    );
    assert.deepEqual(
      christmas.files.map((file) => file.path),
      MUSIC_TRACKS.christmas.map((track) => `audio/${track.file}`)
    );

    for (const file of [...classic.files, ...christmas.files]) {
      assert.ok(file.size > 0);
      assert.equal(file.shellCached, false);
      // Hash must match the real file so changed songs are detected.
      const expected = createHash("sha256")
        .update(readFileSync(new URL(`../public/${file.path}`, import.meta.url)))
        .digest("hex");
      assert.equal(file.hash, expected);
    }
  });

  it("treats all puzzle data as one collection", () => {
    const manifest = createManifest();
    const puzzles = manifest.collections.find(
      (collection) => collection.id === OFFLINE_COLLECTION_ID.PUZZLES
    );
    const puzzlePaths = puzzles.files.map((file) => file.path);

    assert.ok(puzzlePaths.includes("data/puzzles/mateIn1.json"));
    assert.ok(puzzlePaths.includes("data/puzzles/hangingPiece.json"));
    assert.ok(
      puzzlePaths.every((filePath) => filePath.startsWith("data/"))
    );
    assert.ok(puzzlePaths.every((filePath) => !filePath.includes(".DS_Store")));
  });

  it("does not include assets that are already in the PWA shell", () => {
    const manifest = createManifest();
    const allPaths = manifest.collections.flatMap((collection) =>
      collection.files.map((file) => file.path)
    );

    assert.ok(!allPaths.includes("images/dragons/hatchling.webp"));
    assert.ok(!allPaths.includes("manifest.webmanifest"));
    assert.ok(!allPaths.includes("icon-192.png"));
  });

  it("calculates totals from the files instead of hardcoded values", () => {
    const manifest = createManifest();

    const expected = manifest.collections.reduce(
      (total, collection) =>
        total +
        collection.files.reduce((sum, file) => sum + file.size, 0),
      0
    );

    assert.equal(getManifestDownloadSize(manifest), expected);
    assert.ok(expected > 0);
  });

  it("excludes shell-cached files from the download size", () => {
    const collection = {
      files: [
        { path: "audio/a.mp3", size: 100, shellCached: false },
        { path: "images/a.webp", size: 40, shellCached: true },
      ],
    };

    assert.equal(getCollectionDownloadSize(collection), 100);
  });
});
