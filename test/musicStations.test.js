import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  getMusicStation,
  MUSIC_STATION,
  MUSIC_STATION_DETAILS,
  MUSIC_STATION_ORDER,
  MUSIC_TRACKS,
} from "../src/constants/music.js";
import { DRAGONLAND_MAP_IMAGES } from "../src/constants/dragonland.js";

describe("music stations", () => {
  it("maps the theme flag to the matching station", () => {
    assert.equal(getMusicStation(false), MUSIC_STATION.CLASSIC);
    assert.equal(getMusicStation(true), MUSIC_STATION.CHRISTMAS);
  });

  it("defines distinct modal titles and radio artwork for each station", () => {
    assert.deepEqual(MUSIC_STATION_ORDER, [
      MUSIC_STATION.CLASSIC,
      MUSIC_STATION.CHRISTMAS,
    ]);

    const classic = MUSIC_STATION_DETAILS[MUSIC_STATION.CLASSIC];
    const christmas = MUSIC_STATION_DETAILS[MUSIC_STATION.CHRISTMAS];

    assert.notEqual(classic.title, christmas.title);
    assert.notEqual(classic.radioImage, christmas.radioImage);
    assert.notEqual(classic.label, christmas.label);
  });

  it("provides a different playlist for each station", () => {
    assert.ok(MUSIC_TRACKS.default.length > 0);
    assert.ok(MUSIC_TRACKS.christmas.length > 0);
    assert.notEqual(MUSIC_TRACKS.default[0].file, MUSIC_TRACKS.christmas[0].file);
    assert.ok(MUSIC_TRACKS.default.every((track) => track.file.startsWith("original/")));
    assert.ok(
      MUSIC_TRACKS.christmas.every((track) => track.file.startsWith("christmas/")),
    );
  });

  it("provides distinct map artwork for each station", () => {
    assert.notEqual(
      DRAGONLAND_MAP_IMAGES.original,
      DRAGONLAND_MAP_IMAGES.christmas,
    );
  });
});
