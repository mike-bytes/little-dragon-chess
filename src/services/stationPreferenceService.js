import {
  MUSIC_STATION,
  isChristmasStation,
} from "../constants/music.js";

// Keep the existing key so previously saved Christmas preferences still load.
export const STATION_STORAGE_KEY = "isChristmasTheme";

export function loadStation(storage) {
  try {
    const targetStorage = storage ?? globalThis.localStorage;

    return targetStorage?.getItem(STATION_STORAGE_KEY) === "true"
      ? MUSIC_STATION.CHRISTMAS
      : MUSIC_STATION.CLASSIC;
  } catch {
    return MUSIC_STATION.CLASSIC;
  }
}

export function saveStation(station, storage) {
  const isChristmas = isChristmasStation(station);

  try {
    const targetStorage = storage ?? globalThis.localStorage;

    targetStorage?.setItem(STATION_STORAGE_KEY, String(isChristmas));
  } catch {
    // Persistence is best-effort; the selected station still applies for this session.
  }

  return isChristmas;
}
