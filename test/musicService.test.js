import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { MusicService } from "../src/services/musicService.js";
import { MUSIC_TRACKS } from "../src/constants/music.js";

const BASE_URL = "/";

function createAbortError() {
  return new DOMException("The play() request was interrupted", "AbortError");
}

class FakeAudio {
  constructor() {
    this._src = "";
    this.paused = true;
    this.loadCalls = 0;
    this.playCalls = 0;
    this._listeners = {};
    this._playRequests = [];
    this.error = null;
    this.abortError = createAbortError();
    this.failNextPlayWith = null;
    this.abortOnSourceChange = true;
    this.resolveSrc = false;
  }

  addEventListener(type, handler) {
    if (!this._listeners[type]) {
      this._listeners[type] = [];
    }

    this._listeners[type].push(handler);
  }

  removeEventListener(type, handler) {
    const handlers = this._listeners[type] || [];
    const index = handlers.indexOf(handler);

    if (index !== -1) {
      handlers.splice(index, 1);
    }
  }

  emit(type, event = {}) {
    for (const handler of this._listeners[type] || []) {
      handler(event);
    }
  }

  get src() {
    if (!this._src) return "";

    if (this.resolveSrc) {
      return new URL(this._src, "http://localhost/").href;
    }

    return this._src;
  }

  set src(value) {
    if (value === this._src) return;

    this._src = value;

    if (this.abortOnSourceChange) {
      this._abortPendingPlays();
    }
  }

  load() {
    this.loadCalls += 1;

    if (this.abortOnSourceChange) {
      this._abortPendingPlays();
    }
  }

  pause() {
    this.paused = true;
    this._abortPendingPlays();
  }

  play() {
    this.playCalls += 1;

    if (this.failNextPlayWith) {
      const error = this.failNextPlayWith;
      this.failNextPlayWith = null;
      return Promise.reject(error);
    }

    return new Promise((resolve, reject) => {
      this._playRequests.push({ resolve, reject });
    });
  }

  _abortPendingPlays() {
    const pending = this._playRequests;
    this._playRequests = [];

    for (const request of pending) {
      request.reject(this.abortError);
    }
  }

  resolvePendingPlay() {
    const pending = this._playRequests;
    this._playRequests = [];

    for (const request of pending) {
      request.resolve();
    }

    this.paused = false;
  }

  rejectPendingPlay(error, count) {
    const total = count === undefined ? this._playRequests.length : count;

    const pending = this._playRequests.slice(0, total);
    this._playRequests = this._playRequests.slice(total);

    for (const request of pending) {
      request.reject(error);
    }
  }

  emitEnded() {
    this.emit("ended");
  }
}

function flush() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function createService() {
  const playbackErrors = [];
  const playbackErrorDetails = [];
  const playbackStates = [];
  const trackChanges = [];

  const service = new MusicService(
    BASE_URL,
    (error) => {
      playbackErrors.push("playback-error");
      playbackErrorDetails.push(error);
    },
    (index) => trackChanges.push(index),
    (isPlaying) => playbackStates.push(isPlaying),
  );

  return {
    service,
    playbackErrors,
    playbackErrorDetails,
    playbackStates,
    trackChanges,
  };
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
      BASE_URL,
      null,
      () => {},
      () => {
        stopped = true;
      },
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

  it("does not report an AbortError as a playback error", async () => {
    const { service, playbackErrors } = createService();

    service.audio.failNextPlayWith = createAbortError();

    await service.play();

    assert.deepEqual(playbackErrors, []);
  });

  it("reports a genuine play() failure", async () => {
    const { service, playbackErrors } = createService();

    service.audio.failNextPlayWith = new TypeError("play failed");

    await service.play();

    assert.equal(playbackErrors.length, 1);
  });

  it("notifies when playback actually starts", () => {
    const { service, playbackStates } = createService();

    service.audio.emit("playing");

    assert.deepEqual(playbackStates, [true]);
  });

  it("notifies when playback pauses", () => {
    const { service, playbackStates } = createService();

    service.audio.emit("playing");
    service.audio.emit("pause");

    assert.deepEqual(playbackStates, [true, false]);
  });

  it("pausing immediately clears playback state", () => {
    const { service, playbackStates } = createService();

    service.setTrack(0, false);
    service.audio.emit("playing");

    service.pause();

    assert.deepEqual(playbackStates, [true, false]);
  });

  it("reports media errors with diagnostics and clears playback state", () => {
    const { service, playbackErrors, playbackErrorDetails, playbackStates } =
      createService();

    service.audio.emit("playing");
    service.audio.error = { code: 4, message: "Unsupported audio source" };
    service.audio.emit("error");

    assert.deepEqual(playbackStates, [true, false]);
    assert.equal(playbackErrors.length, 1);
    assert.equal(playbackErrorDetails[0].code, 4);
    assert.equal(playbackErrorDetails[0].message, "Unsupported audio source");
  });

  it("keeps App music state synchronized with MusicService events", () => {
    const appState = { musicEnabled: false };

    const service = new MusicService(
      BASE_URL,
      () => {
        appState.musicEnabled = false;
      },
      () => {},
      (isPlaying) => {
        appState.musicEnabled = isPlaying;
      },
    );

    service.audio.emit("playing");
    assert.equal(appState.musicEnabled, true);

    service.audio.emit("pause");
    assert.equal(appState.musicEnabled, false);

    service.audio.emit("playing");
    service.audio.error = { code: 3, message: "Decoding failed" };
    service.audio.emit("error");

    assert.equal(appState.musicEnabled, false);
  });

  it("ignores an AbortError caused by pausing during pending playback", async () => {
    const { service, playbackErrors } = createService();

    service.setTrack(0, false);
    service.play();

    service.pause();

    await flush();

    assert.deepEqual(playbackErrors, []);

    service.toggle();

    assert.equal(service.audio.playCalls, 2);

    service.audio.resolvePendingPlay();
    await flush();

    assert.deepEqual(playbackErrors, []);
  });

  it("an AbortError cancellation never leaves playback marked as playing", async () => {
    const { service, playbackErrors, playbackStates } = createService();

    service.setTrack(0, false);
    service.audio.emit("playing");

    service.audio.failNextPlayWith = createAbortError();

    await service.play();

    assert.deepEqual(playbackErrors, []);
    assert.equal(playbackStates.at(-1), false);
  });

  it("a superseded request does not override the newest playback state", async () => {
    const { service, playbackErrors, playbackStates } = createService();

    service.setTrack(0, false);
    service.audio.abortOnSourceChange = false;

    service.play();
    service.selectTrack(1);

    // Reject the old request after the new one has been issued.
    service.audio.rejectPendingPlay(createAbortError(), 1);

    await flush();

    assert.deepEqual(playbackErrors, []);
    assert.deepEqual(playbackStates, []);

    service.audio.resolvePendingPlay();
    service.audio.emit("playing");

    await flush();

    assert.deepEqual(playbackStates, [true]);
  });

  it("ignores a genuine rejection from an invalidated request after pause", async () => {
    const { service, playbackErrors } = createService();

    service.setTrack(0, false);
    service.audio.abortOnSourceChange = false;

    service.play();
    service.pause();

    // Simulate a delayed rejection from the old request.
    service.audio.rejectPendingPlay(new TypeError("delayed playback failure"));

    await flush();

    assert.deepEqual(playbackErrors, []);
  });

  it("ignores an AbortError from a superseded playback request", async () => {
    const { service, playbackErrors } = createService();

    service.setTrack(0, false);
    service.play();

    service.selectTrack(1);

    await flush();

    assert.deepEqual(playbackErrors, []);
    assert.equal(service.trackIndex, 1);

    assert.equal(
      service.audio.src,
      `${BASE_URL}audio/original/waiting-by-the-door1.mp3`,
    );

    service.audio.resolvePendingPlay();
    await flush();

    assert.deepEqual(playbackErrors, []);
  });

  it("ignores a genuine error from a superseded playback request", async () => {
    const { service, playbackErrors } = createService();

    service.setTrack(0, false);
    service.audio.abortOnSourceChange = false;

    service.play();
    service.selectTrack(1);

    service.audio.rejectPendingPlay(new TypeError("old request failed"), 1);

    await flush();

    assert.deepEqual(playbackErrors, []);
    assert.equal(service.trackIndex, 1);

    service.audio.resolvePendingPlay();
    await flush();

    assert.deepEqual(playbackErrors, []);
    assert.equal(service.currentTrack.title, "Waiting by the Door");
  });

  it("does not reload the audio when selecting the same track", async () => {
    const { service, trackChanges } = createService();

    service.setTrack(0, false);

    assert.equal(service.audio.loadCalls, 1);

    service.selectTrack(0);

    assert.equal(service.audio.loadCalls, 1);

    assert.equal(
      service.audio.src,
      `${BASE_URL}audio/original/baby-dragons1.mp3`,
    );

    assert.deepEqual(trackChanges, [0, 0]);

    service.audio.resolvePendingPlay();
    await flush();
  });

  it("does not reload the audio when the selected track has a resolved src", async () => {
    const { service } = createService();

    service.audio.resolveSrc = true;

    service.setTrack(0, false);
    assert.equal(service.audio.loadCalls, 1);

    service.selectTrack(0);

    assert.equal(service.audio.loadCalls, 1);

    service.audio.resolvePendingPlay();
    await flush();
  });

  it("loads a new source when the track changes", async () => {
    const { service } = createService();

    service.setTrack(0, false);
    service.nextTrack();

    assert.equal(service.trackIndex, 1);
    assert.equal(service.audio.loadCalls, 2);

    assert.equal(
      service.audio.src,
      `${BASE_URL}audio/original/waiting-by-the-door1.mp3`,
    );
  });

  it("keeps the newest track when multiple track changes happen during playback", async () => {
    const { service, playbackErrors } = createService();

    service.setTrack(0, false);
    service.play();
    service.selectTrack(1);
    service.nextTrack();

    await flush();

    assert.equal(service.trackIndex, 2);

    assert.equal(
      service.audio.src,
      `${BASE_URL}audio/original/chess-match-treat.mp3`,
    );

    assert.deepEqual(playbackErrors, []);

    service.audio.resolvePendingPlay();
    await flush();

    assert.deepEqual(playbackErrors, []);
  });

  it("invalidates pending playback requests when destroyed", async () => {
    const { service, playbackErrors } = createService();

    service.setTrack(0, false);
    service.audio.abortOnSourceChange = false;

    service.play();
    service.destroy();

    // Simulate an old request rejecting after destruction.
    service.audio.rejectPendingPlay(new TypeError("delayed failure"));

    await flush();

    assert.deepEqual(playbackErrors, []);
    assert.equal(service.loadedSrc, "");
    assert.equal(service.audio.src, "");
  });

  it("switches to the Christmas track list", () => {
    const { service } = createService();

    service.setTrack(0, false);
    service.setTheme(true, false);

    assert.equal(service.theme, "christmas");

    assert.equal(
      service.audio.src,
      `${BASE_URL}audio/christmas/two-dragons-one-december.mp3`,
    );
  });

  it("starts the new station's first track when switching while playing", async () => {
    const { service } = createService();

    service.setTrack(3, false);
    service.setTheme(true, true);

    assert.equal(service.theme, "christmas");
    assert.equal(service.trackIndex, 0);
    assert.equal(service.audio.playCalls, 1);

    assert.equal(
      service.audio.src,
      `${BASE_URL}audio/christmas/two-dragons-one-december.mp3`,
    );

    service.audio.resolvePendingPlay();
    await flush();
  });

  it("changes station and playlist without starting playback when paused", () => {
    const { service } = createService();

    service.setTrack(2, false);
    service.setTheme(true, false);

    assert.equal(service.theme, "christmas");
    assert.equal(service.trackIndex, 0);
    assert.equal(service.audio.playCalls, 0);

    assert.equal(
      service.audio.src,
      `${BASE_URL}audio/christmas/two-dragons-one-december.mp3`,
    );
  });

  it("preserves shuffle and repeat settings when switching stations", () => {
    const { service } = createService();

    service.setShuffle(true);
    service.setRepeatMode("all");
    service.setTheme(true, false);

    assert.equal(service.shuffle, true);
    assert.equal(service.repeatMode, "all");
  });

  it("resets playback history for the newly selected station", () => {
    const { service } = createService();

    Math.random = () => 0;
    service.setShuffle(true);
    service.nextTrack();
    service.nextTrack();

    assert.ok(service.shuffleHistory.length > 1);

    service.setTheme(true, false);

    assert.deepEqual(service.shuffleHistory, [0]);

    service.previousTrack();

    assert.equal(service.theme, "christmas");
    assert.equal(service.trackIndex, 0);
  });

  it("never returns to the other station's tracks when going previous", () => {
    const { service } = createService();

    service.setTheme(true, false);
    service.previousTrack();

    assert.equal(service.theme, "christmas");
    assert.equal(service.trackIndex, service.tracks.length - 1);
    assert.ok(service.currentTrack.file.startsWith("christmas/"));
  });

  it("keeps shuffle within the selected station", () => {
    const { service } = createService();

    service.setTheme(true, false);
    Math.random = () => 0.999;
    service.setShuffle(true);

    for (let step = 0; step < MUSIC_TRACKS.christmas.length * 2; step += 1) {
      service.nextTrack();

      assert.ok(service.trackIndex < MUSIC_TRACKS.christmas.length);
      assert.ok(service.currentTrack.file.startsWith("christmas/"));
    }
  });

  it("repeats only the selected station's playlist when repeat all is active", () => {
    const { service } = createService();

    service.setTheme(true, false);
    service.setTrack(service.tracks.length - 1, false);
    service.setRepeatMode("all");
    service.handleEnded();

    assert.equal(service.trackIndex, 0);
    assert.equal(service.currentTrack.file, MUSIC_TRACKS.christmas[0].file);
  });

  it("repeats the current track within the selected station when repeat one is active", () => {
    const { service } = createService();

    service.setTheme(true, false);
    service.setTrack(4, false);
    service.setRepeatMode("one");
    service.handleEnded();

    assert.equal(service.theme, "christmas");
    assert.equal(service.trackIndex, 4);
  });

  it("toggles playback", async () => {
    const { service } = createService();

    service.setTrack(0, false);
    service.toggle();

    assert.equal(service.audio.playCalls, 1);

    service.audio.resolvePendingPlay();
    await flush();

    service.pause();
    service.toggle();

    assert.equal(service.audio.playCalls, 2);

    service.audio.resolvePendingPlay();
    await flush();
  });
});
