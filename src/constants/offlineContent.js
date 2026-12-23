// User-managed offline content lives in its own cache. The prefix must never
// start with the PWA shell cache prefix ("little-dragon-chess-"), otherwise the
// service worker's shell-cache cleanup would delete downloads on activation.
export const OFFLINE_CACHE_PREFIX = "little-dragon-offline-content";
export const OFFLINE_CACHE_NAME = `${OFFLINE_CACHE_PREFIX}-v1`;

export const OFFLINE_MANIFEST_FILENAME = "offline-manifest.json";
export const OFFLINE_MANIFEST_VERSION = 1;

export const OFFLINE_COLLECTION_TYPE = {
  MUSIC: "music",
  PUZZLES: "puzzles",
};

export const OFFLINE_COLLECTION_ID = {
  MUSIC_CLASSIC: "music-classic",
  MUSIC_CHRISTMAS: "music-christmas",
  PUZZLES: "puzzles",
};

export const OFFLINE_STATUS = {
  NOT_DOWNLOADED: "not-downloaded",
  DOWNLOADING: "downloading",
  DOWNLOADED: "downloaded",
  ERROR: "error",
};
