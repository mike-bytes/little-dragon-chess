import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { MUSIC_STATION } from "../src/constants/music.js";
import {
  loadStation,
  saveStation,
  STATION_STORAGE_KEY,
} from "../src/services/stationPreferenceService.js";

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));

  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
}

describe("stationPreferenceService", () => {
  it("defaults to the classic station when nothing is saved", () => {
    assert.equal(loadStation(createStorage()), MUSIC_STATION.CLASSIC);
  });

  it("restores a previously saved Christmas station", () => {
    const storage = createStorage({ [STATION_STORAGE_KEY]: "true" });

    assert.equal(loadStation(storage), MUSIC_STATION.CHRISTMAS);
  });

  it("saves the selected station using the existing preference key", () => {
    const storage = createStorage();

    saveStation(MUSIC_STATION.CHRISTMAS, storage);

    assert.equal(storage.getItem(STATION_STORAGE_KEY), "true");
    assert.equal(loadStation(storage), MUSIC_STATION.CHRISTMAS);
  });

  it("round-trips back to the classic station", () => {
    const storage = createStorage({ [STATION_STORAGE_KEY]: "true" });

    saveStation(MUSIC_STATION.CLASSIC, storage);

    assert.equal(storage.getItem(STATION_STORAGE_KEY), "false");
    assert.equal(loadStation(storage), MUSIC_STATION.CLASSIC);
  });

  it("falls back to classic when storage is unavailable", () => {
    const storage = {
      getItem() {
        throw new Error("Storage blocked");
      },
      setItem() {
        throw new Error("Storage blocked");
      },
    };

    assert.equal(loadStation(storage), MUSIC_STATION.CLASSIC);
    assert.doesNotThrow(() => saveStation(MUSIC_STATION.CHRISTMAS, storage));
  });
});
