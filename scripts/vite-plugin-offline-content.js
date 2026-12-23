import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { MUSIC_TRACKS, MUSIC_STATION } from "../src/constants/music.js";
import {
  OFFLINE_COLLECTION_ID,
  OFFLINE_COLLECTION_TYPE,
  OFFLINE_MANIFEST_FILENAME,
  OFFLINE_MANIFEST_VERSION,
} from "../src/constants/offlineContent.js";
import { collectPublicAssets } from "./vite-plugin-service-worker.js";

const AUDIO_DIRECTORY = "audio";
const DATA_DIRECTORY = "data";

const MUSIC_COLLECTION_DETAILS = {
  [OFFLINE_COLLECTION_ID.MUSIC_CLASSIC]: {
    station: MUSIC_STATION.CLASSIC,
    label: "Classic station",
    description: "Every track from the Classic radio station.",
    tracks: MUSIC_TRACKS.default,
  },
  [OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS]: {
    station: MUSIC_STATION.CHRISTMAS,
    label: "Christmas station",
    description: "Every track from the Christmas radio station.",
    tracks: MUSIC_TRACKS.christmas,
  },
};

function toPosixPath(value) {
  return value.split(path.sep).join("/");
}

function listFiles(directory, relativeDirectory = "") {
  if (!existsSync(directory)) return [];

  const files = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;

    const relativePath = relativeDirectory
      ? `${relativeDirectory}/${entry.name}`
      : entry.name;

    if (entry.isDirectory()) {
      files.push(...listFiles(path.join(directory, entry.name), relativePath));
      continue;
    }

    files.push(relativePath);
  }

  return files;
}

function createFileEntry(publicDir, relativePath, shellFiles) {
  const absolutePath = path.join(publicDir, relativePath);
  const stats = statSync(absolutePath);

  return {
    path: toPosixPath(relativePath),
    size: stats.size,
    // Content hash lets clients detect a replaced file at the same URL
    // without relying on (unreliable) modification times.
    hash: createHash("sha256").update(readFileSync(absolutePath)).digest("hex"),
    shellCached: shellFiles.has(toPosixPath(relativePath)),
  };
}

function createMusicCollection(publicDir, id, shellFiles, missingFiles) {
  const details = MUSIC_COLLECTION_DETAILS[id];

  const files = details.tracks
    .map((track) => {
      const relativePath = `${AUDIO_DIRECTORY}/${track.file}`;

      if (!existsSync(path.join(publicDir, relativePath))) {
        missingFiles.push(relativePath);
        return null;
      }

      return createFileEntry(publicDir, relativePath, shellFiles);
    })
    .filter(Boolean);

  return {
    id,
    type: OFFLINE_COLLECTION_TYPE.MUSIC,
    station: details.station,
    label: details.label,
    description: details.description,
    files,
  };
}

function createPuzzleCollection(publicDir, shellFiles) {
  const files = listFiles(path.join(publicDir, DATA_DIRECTORY), DATA_DIRECTORY)
    .map((relativePath) =>
      createFileEntry(publicDir, relativePath, shellFiles)
    )
    .sort((a, b) => a.path.localeCompare(b.path));

  return {
    id: OFFLINE_COLLECTION_ID.PUZZLES,
    type: OFFLINE_COLLECTION_TYPE.PUZZLES,
    label: "Puzzle collection",
    description:
      "Every puzzle category plus the assets needed to play them offline.",
    files,
  };
}

/**
 * Total bytes a user actually has to download for a collection. Files that are
 * already part of the PWA shell cache are available offline anyway, so they are
 * deliberately excluded.
 */
export function getCollectionDownloadSize(collection) {
  if (!collection || !Array.isArray(collection.files)) return 0;

  return collection.files.reduce(
    (total, file) => (file.shellCached ? total : total + (file.size || 0)),
    0
  );
}

export function getManifestDownloadSize(manifest) {
  if (!manifest || !Array.isArray(manifest.collections)) return 0;

  return manifest.collections.reduce(
    (total, collection) => total + getCollectionDownloadSize(collection),
    0
  );
}

/**
 * Build the offline-content manifest from the real files on disk.
 *
 * @param {Object} options
 * @param {string} options.publicDir - Vite public directory.
 * @param {string} [options.base] - Deployment base path.
 * @param {Set<string>} [options.shellFiles] - Files precached by the PWA shell.
 * @returns {{version: number, base: string, collections: Array, missingFiles: string[]}}
 */
export function buildOfflineManifest({
  publicDir,
  base = "/",
  shellFiles = new Set(),
} = {}) {
  if (!publicDir) {
    throw new Error("A public directory is required to build the manifest");
  }

  const missingFiles = [];

  const collections = [
    createMusicCollection(
      publicDir,
      OFFLINE_COLLECTION_ID.MUSIC_CLASSIC,
      shellFiles,
      missingFiles
    ),
    createMusicCollection(
      publicDir,
      OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS,
      shellFiles,
      missingFiles
    ),
    createPuzzleCollection(publicDir, shellFiles),
  ];

  return {
    version: OFFLINE_MANIFEST_VERSION,
    base: base.endsWith("/") ? base : `${base}/`,
    collections,
    missingFiles,
  };
}

function sendManifest(res, manifest) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(manifest, null, 2));
}

/**
 * Vite plugin that emits offline-manifest.json at build time and serves the
 * same manifest during development. Sizes therefore always come from the real
 * files instead of being hardcoded.
 */
export default function offlineContentPlugin() {
  let base = "/";
  let publicDir = "";

  const getShellFiles = () =>
    new Set(
      collectPublicAssets(publicDir).map((asset) => asset.fileName)
    );

  return {
    name: "little-dragon-offline-content",

    configResolved(config) {
      base = config.base || "/";
      if (!base.endsWith("/")) base += "/";
      publicDir = config.publicDir;
    },

    configureServer(server) {
      const manifestPath = `${base}${OFFLINE_MANIFEST_FILENAME}`;

      server.middlewares.use((request, response, next) => {
        const pathname = (request.url || "").split("?")[0];

        if (pathname !== manifestPath) {
          next();
          return;
        }

        try {
          sendManifest(
            response,
            buildOfflineManifest({
              publicDir,
              base,
              shellFiles: getShellFiles(),
            })
          );
        } catch (error) {
          next(error);
        }
      });
    },

    generateBundle() {
      const manifest = buildOfflineManifest({
        publicDir,
        base,
        shellFiles: getShellFiles(),
      });

      if (manifest.missingFiles.length > 0) {
        this.warn(
          `Missing offline content files: ${manifest.missingFiles.join(", ")}`
        );
      }

      this.emitFile({
        type: "asset",
        fileName: OFFLINE_MANIFEST_FILENAME,
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}
