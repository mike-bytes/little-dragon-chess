import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { MusicService } from "../src/services/musicService.js";
import { MUSIC_TRACKS } from "../src/constants/music.js";

class FakeAudio {
  constructor() {
    this.src = "";
    this.paused = true;
    this.listeners = {};
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  removeEventListener(type, listener) {
    if (this.listeners[type] === listener) {
      delete this.listeners[type];
    }
  }

  load() {}

  async play() {
    this.paused = false;
  }

  pause() {
    this.paused = true;
  }

  emitEnded() {
    this.listeners.ended?.();
  }
}

function createService() {
  const changes = [];
  const service = new MusicService(
    "/",
    null,
    (trackIndex) => changes.push(trackIndex)
  );

  service.setTheme(false, false);

  return { service, changes };
}

describe("musicService", () => {
  const originalRandom = Math.random;

  beforeEach(() => {
    globalThis.Audio = FakeAudio;
  });

  afterEach(() => {
    Math.random = originalRandom;
    delete globalThis.Audio;
  });

  it("plays tracks in playlist order when shuffle is off", () => {
    const { service } = createService();

    service.nextTrack();
    assert.equal(service.trackIndex, 1);

    service.previousTrack();
    assert.equal(service.trackIndex, 0);
  });

  it("wraps manual navigation even when repeat is off", () => {
    const { service } = createService();
    const lastIndex = service.tracks.length - 1;

    service.setTrack(lastIndex, false);
    service.nextTrack();
    assert.equal(service.trackIndex, 0);

    service.previousTrack();
    assert.equal(service.trackIndex, lastIndex);
  });

  it("stops at the end of the playlist on automatic completion when repeat is off", () => {
    const { service } = createService();
    const lastIndex = service.tracks.length - 1;

    service.setTrack(lastIndex, false);
    service.setRepeatMode("off");
    service.handleEnded();

    assert.equal(service.trackIndex, lastIndex);
  });

  it("restarts the playlist on automatic completion when repeat all is active", () => {
    const { service } = createService();
    const lastIndex = service.tracks.length - 1;

    service.setTrack(lastIndex, false);
    service.setRepeatMode("all");
    service.handleEnded();

    assert.equal(service.trackIndex, 0);
  });

  it("replays the current track on automatic completion when repeat one is active", () => {
    const { service } = createService();

    service.setTrack(3, false);
    service.setRepeatMode("one");
    service.handleEnded();

    assert.equal(service.trackIndex, 3);
  });

  it("still changes tracks manually when repeat one is active", () => {
    const { service } = createService();

    service.setTrack(3, false);
    service.setRepeatMode("one");
    service.nextTrack();

    assert.equal(service.trackIndex, 4);
  });

  it("cycles repeat modes off -> all -> one -> off", () => {
    const { service } = createService();

    assert.equal(service.cycleRepeatMode(), "all");
    assert.equal(service.cycleRepeatMode(), "one");
    assert.equal(service.cycleRepeatMode(), "off");
  });

  it("does not change the current track when shuffle is toggled", () => {
    const { service } = createService();

    service.setTrack(2, false);
    service.toggleShuffle();

    assert.equal(service.trackIndex, 2);
    assert.equal(service.shuffle, true);
  });

  it("avoids repeating the current track while shuffling", () => {
    const { service } = createService();

    // Always take the last candidate; the current track is never a candidate.
    Math.random = () => 0.999;
    service.setShuffle(true);

    const played = new Set([service.trackIndex]);

    for (let step = 0; step < service.tracks.length - 1; step += 1) {
      const previous = service.trackIndex;
      service.nextTrack();

      assert.notEqual(service.trackIndex, previous);
      played.add(service.trackIndex);
    }

    // Every track in the playlist is played once per shuffle cycle.
    assert.equal(played.size, MUSIC_TRACKS.default.length);
  });

  it("replays shuffle history when navigating forward after previous", () => {
    const { service } = createService();

    Math.random = () => 0;
    service.setShuffle(true);

    service.nextTrack();
    const second = service.trackIndex;
    service.nextTrack();
    const third = service.trackIndex;

    service.previousTrack();
    assert.equal(service.trackIndex, second);

    service.previousTrack();
    assert.equal(service.trackIndex, 0);

    service.nextTrack();
    assert.equal(service.trackIndex, second);

    service.nextTrack();
    assert.equal(service.trackIndex, third);
  });

  it("notifies when automatic playback stops at the end with repeat off", () => {
    let stopped = false;
    const service = new MusicService(
      "/",
      null,
      () => {},
      () => {
        stopped = true;
      }
    );

    service.setTheme(false, false);
    service.setTrack(service.tracks.length - 1, false);
    service.setRepeatMode("off");
    service.handleEnded();

    assert.equal(stopped, true);
  });

  it("clears stale shuffle history when the playlist changes", () => {
    const { service } = createService();

    Math.random = () => 0;
    service.setShuffle(true);
    service.nextTrack();
    service.nextTrack();

    service.setTheme(true, false);

    assert.equal(service.trackIndex, 0);
    assert.deepEqual(service.shuffleHistory, [0]);

    service.previousTrack();
    assert.equal(service.trackIndex, 0);
  });
});
