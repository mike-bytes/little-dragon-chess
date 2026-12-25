import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { MusicService } from "../src/services/musicService.js";
import { MUSIC_TRACKS } from "../src/constants/music.js";

const BASE_URL = "/little-dragon-chess/";

class FakeAudio {
  constructor() {
    this._src = "";
    this.paused = true;
    this.playCalls = 0;
    this._listeners = {};
    this.error = null;
  }

  addEventListener(type, handler) {
    if (!this._listeners[type]) this._listeners[type] = [];
    this._listeners[type].push(handler);
  }

  removeEventListener(type, handler) {
    const handlers = this._listeners[type] || [];
    const index = handlers.indexOf(handler);
    if (index !== -1) handlers.splice(index, 1);
  }

  emit(type, event = {}) {
    for (const handler of this._listeners[type] || []) handler(event);
  }

  get src() {
    return this._src;
  }

  set src(value) {
    this._src = value;
  }

  load() {}

  pause() {
    this.paused = true;
  }

  play() {
    this.playCalls += 1;
    this.paused = false;
    return Promise.resolve();
  }
}

class FakeMediaMetadata {
  constructor(init) {
    Object.assign(this, init);
  }
}

class FakeMediaSession {
  constructor() {
    this.handlers = new Map();
    this.setActionHandlerCalls = [];
    this.metadata = null;
    this.playbackState = "none";
    this.throwOnActions = new Set();
  }

  setActionHandler(action, handler) {
    this.setActionHandlerCalls.push([action, handler]);

    if (this.throwOnActions.has(action)) {
      throw new Error(`Unsupported action: ${action}`);
    }

    if (handler === null) {
      this.handlers.delete(action);
    } else {
      this.handlers.set(action, handler);
    }
  }

  invoke(action) {
    const handler = this.handlers.get(action);
    assert.ok(handler, `expected a ${action} handler`);
    handler();
  }
}

function createService(mediaSessionOptions) {
  const errors = [];
  const trackChanges = [];
  const playbackStates = [];

  const service = new MusicService(
    BASE_URL,
    (error) => errors.push(error),
    (index) => trackChanges.push(index),
    (isPlaying) => playbackStates.push(isPlaying),
    mediaSessionOptions,
  );

  return { service, errors, trackChanges, playbackStates };
}

function createMediaService() {
  const mediaSession = new FakeMediaSession();
  const context = createService({
    mediaSession,
    MediaMetadata: FakeMediaMetadata,
  });

  return { ...context, mediaSession };
}

describe("musicService media session", () => {
  const originalRandom = Math.random;

  beforeEach(() => {
    globalThis.Audio = FakeAudio;
  });

  afterEach(() => {
    Math.random = originalRandom;
    delete globalThis.Audio;
  });

  it("registers play, pause, previous and next handlers once", () => {
    const { mediaSession } = createMediaService();

    assert.deepEqual(
      [...mediaSession.handlers.keys()].sort(),
      ["nexttrack", "pause", "play", "previoustrack"],
    );
    assert.equal(mediaSession.setActionHandlerCalls.length, 4);
  });

  it("updates metadata when the track changes", () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(1, false);

    assert.equal(mediaSession.metadata.title, MUSIC_TRACKS.default[1].title);
    assert.equal(mediaSession.metadata.artist, "Little Dragon Radio");
    assert.equal(mediaSession.metadata.album, "Classic");
    assert.equal(
      mediaSession.metadata.artwork[0].src,
      `${BASE_URL}images/radio/dragon-radio.webp`,
    );
    assert.equal(mediaSession.metadata.artwork[0].type, "image/webp");
    assert.equal(
      mediaSession.metadata.artwork[1].src,
      `${BASE_URL}icon-512.png`,
    );
  });

  it("updates metadata when the station changes", () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(2, false);
    service.setTheme(true, false);

    assert.equal(service.theme, "christmas");
    assert.equal(mediaSession.metadata.title, MUSIC_TRACKS.christmas[0].title);
    assert.equal(mediaSession.metadata.artist, "Jingle Dragon Radio");
    assert.equal(mediaSession.metadata.album, "Christmas");
    assert.equal(
      mediaSession.metadata.artwork[0].src,
      `${BASE_URL}images/radio/christmas-radio.webp`,
    );

    service.nextTrack();
    assert.equal(mediaSession.metadata.title, MUSIC_TRACKS.christmas[1].title);
  });

  it("routes the play handler to the existing playback method", async () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(0, false);
    assert.equal(service.audio.playCalls, 0);

    mediaSession.invoke("play");
    assert.equal(service.audio.playCalls, 1);

    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(mediaSession.playbackState, "playing");
  });

  it("routes the pause handler to the existing playback method", () => {
    const { service, mediaSession, playbackStates } = createMediaService();

    service.setTrack(0, false);
    service.audio.emit("playing");
    assert.equal(mediaSession.playbackState, "playing");

    mediaSession.invoke("pause");

    assert.equal(service.audio.paused, true);
    assert.equal(mediaSession.playbackState, "paused");
    assert.deepEqual(playbackStates, [true, false]);
  });

  it("routes next and previous handlers through existing navigation", () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(0, false);

    mediaSession.invoke("nexttrack");
    assert.equal(service.trackIndex, 1);
    assert.equal(mediaSession.metadata.title, service.currentTrack.title);

    mediaSession.invoke("previoustrack");
    assert.equal(service.trackIndex, 0);
    assert.equal(mediaSession.metadata.title, service.currentTrack.title);
  });

  it("preserves shuffle history for media-session navigation", () => {
    const { service, mediaSession } = createMediaService();

    Math.random = () => 0;
    service.setShuffle(true);
    service.setTrack(0, false);

    mediaSession.invoke("nexttrack");
    const second = service.trackIndex;
    mediaSession.invoke("nexttrack");
    const third = service.trackIndex;

    mediaSession.invoke("previoustrack");
    assert.equal(service.trackIndex, second);

    mediaSession.invoke("previoustrack");
    assert.equal(service.trackIndex, 0);

    mediaSession.invoke("nexttrack");
    assert.equal(service.trackIndex, second);

    mediaSession.invoke("nexttrack");
    assert.equal(service.trackIndex, third);
    assert.equal(mediaSession.metadata.title, service.currentTrack.title);
  });

  it("preserves repeat behaviour for media-session navigation and playback end", () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(3, false);
    service.setRepeatMode("one");

    // Manual next still advances under repeat-one.
    mediaSession.invoke("nexttrack");
    assert.equal(service.trackIndex, 4);

    // Automatic completion still repeats the current track.
    service.handleEnded();
    assert.equal(service.trackIndex, 4);
    assert.equal(mediaSession.metadata.title, service.currentTrack.title);

    // Repeat-off still stops (paused) at the end of the playlist.
    service.setTrack(service.tracks.length - 1, false);
    service.setRepeatMode("off");
    service.audio.emit("playing");
    service.handleEnded();

    assert.equal(service.trackIndex, service.tracks.length - 1);
    assert.equal(mediaSession.playbackState, "paused");
  });

  it("synchronizes playbackState on playing, pause and error", () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(0, false);
    service.audio.emit("playing");
    assert.equal(mediaSession.playbackState, "playing");

    service.audio.emit("pause");
    assert.equal(mediaSession.playbackState, "paused");

    service.audio.emit("playing");
    service.audio.error = { code: 4, message: "Unsupported source" };
    service.audio.emit("error");
    assert.equal(mediaSession.playbackState, "paused");
  });

  it("operates gracefully when mediaSession is unavailable", () => {
    const explicitlyUnavailable = createService({
      mediaSession: null,
      MediaMetadata: null,
    });

    explicitlyUnavailable.service.setTrack(0, false);
    explicitlyUnavailable.service.nextTrack();
    explicitlyUnavailable.service.previousTrack();
    explicitlyUnavailable.service.play();
    explicitlyUnavailable.service.pause();
    explicitlyUnavailable.service.setTheme(true, false);
    explicitlyUnavailable.service.destroy();

    // Node has no navigator.mediaSession, so omitting the option is also safe.
    const defaulted = createService();
    defaulted.service.setTrack(0, false);
    defaulted.service.nextTrack();
    assert.equal(defaulted.service.trackIndex, 1);
    defaulted.service.destroy();
  });

  it("ignores browsers that throw for unsupported actions", () => {
    const mediaSession = new FakeMediaSession();
    mediaSession.throwOnActions.add("previoustrack");

    const { service } = createService({
      mediaSession,
      MediaMetadata: FakeMediaMetadata,
    });

    assert.ok(mediaSession.handlers.has("play"));
    assert.ok(mediaSession.handlers.has("nexttrack"));
    assert.ok(!mediaSession.handlers.has("previoustrack"));

    service.setTrack(0, false);
    mediaSession.invoke("nexttrack");
    assert.equal(service.trackIndex, 1);

    service.destroy();
  });

  it("re-registering replaces handlers instead of stacking stale callbacks", () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(0, false);
    service.registerMediaSessionHandlers();
    service.registerMediaSessionHandlers();

    mediaSession.invoke("nexttrack");

    // One invocation moves exactly one track, proving no duplicate/stale
    // callbacks were stacked by re-registration.
    assert.equal(service.trackIndex, 1);
    assert.equal(mediaSession.metadata.title, service.currentTrack.title);
  });

  it("keeps playbackState playing across an automatic track transition", () => {
    const { service, mediaSession, playbackStates } = createMediaService();

    service.setTrack(0, false);
    service.audio.emit("playing");
    assert.equal(mediaSession.playbackState, "playing");

    // Automatic advance at track end. Changing the source makes the
    // browser fire a transient `pause`; that must not flip the session
    // to paused (on a locked Android screen that can end the media
    // notification/foreground service and stop background playback).
    service.handleEnded();
    assert.equal(service.trackIndex, 1);
    assert.equal(
      mediaSession.metadata.title,
      service.currentTrack.title,
    );

    service.audio.emit("pause");

    assert.equal(mediaSession.playbackState, "playing");
    assert.deepEqual(playbackStates, [true]);

    service.audio.emit("playing");
    assert.equal(mediaSession.playbackState, "playing");

    service.audio.emit("pause");
    assert.equal(mediaSession.playbackState, "paused");
  });

  it("flips playbackState to paused on a genuine second pause during a transition", () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(0, false);
    service.audio.emit("playing");
    service.handleEnded();

    // Load-reset pause: suppressed, session stays "playing".
    service.audio.emit("pause");
    assert.equal(mediaSession.playbackState, "playing");

    // A further pause means the new track really was interrupted; the
    // session must not be left claiming "playing" over a paused element.
    service.audio.emit("pause");
    assert.equal(mediaSession.playbackState, "paused");
  });

  it("cleans up diagnostic listeners on destroy", () => {
    const { service } = createService({
      mediaSession: new FakeMediaSession(),
      MediaMetadata: FakeMediaMetadata,
    });

    service.setTrack(0, false);
    service.destroy();

    for (const type of ["waiting", "stalled", "emptied", "abort", "loadstart"]) {
      assert.equal((service.audio._listeners[type] || []).length, 0);
    }
  });

  it("clears handlers, metadata and playbackState on destroy", () => {
    const { service, mediaSession } = createMediaService();

    service.setTrack(1, false);
    service.audio.emit("playing");

    service.destroy();

    assert.equal(mediaSession.handlers.size, 0);
    assert.equal(mediaSession.metadata, null);
    assert.equal(mediaSession.playbackState, "none");
  });
});
