import {
  MUSIC_STATION_DETAILS,
  MUSIC_TRACKS,
} from '../constants/music.js';

const REPEAT_MODES = ['off', 'all', 'one'];

const MEDIA_SESSION_ACTIONS = [
  'play',
  'pause',
  'previoustrack',
  'nexttrack',
];

function resolveMediaSession(explicitMediaSession) {
  if (explicitMediaSession !== undefined) return explicitMediaSession;

  if (typeof navigator === 'undefined') return null;

  return navigator.mediaSession ?? null;
}

function resolveMediaMetadata(explicitMediaMetadata) {
  if (explicitMediaMetadata !== undefined) return explicitMediaMetadata;

  return typeof MediaMetadata !== 'undefined' ? MediaMetadata : null;
}

function isAbortError(error) {
  if (!error) return false;

  return error.name === 'AbortError' || error.code === 'ABORT_ERR';
}

function resolveDocument(explicitDocument) {
  if (explicitDocument !== undefined) return explicitDocument;

  return typeof document !== 'undefined' ? document : null;
}

export class MusicService {
  constructor(
    baseUrl,
    onPlaybackError,
    onTrackChange,
    onPlaybackStateChange,
    mediaSessionOptions = {}
  ) {
    this.audio = new Audio();
    // Buffer ahead so automatic transitions become audible quickly; a long
    // silent gap at track change is what lets background playback lapse.
    this.audio.preload = 'auto';
    this.baseUrl = baseUrl;
    this.onPlaybackError = onPlaybackError;
    this.onTrackChange = onTrackChange;
    this.onPlaybackStateChange = onPlaybackStateChange;
    this.mediaSession = resolveMediaSession(
      mediaSessionOptions.mediaSession
    );
    this.MediaMetadataClass = resolveMediaMetadata(
      mediaSessionOptions.MediaMetadata
    );

    this.theme = 'default';
    this.trackIndex = 0;

    this.shuffle = false;
    this.repeatMode = 'off';

    // Indices of tracks played while shuffle is enabled, in playback order.
    // shuffleHistoryIndex is the current position in that history, so moving
    // backwards and forwards replays the same sequence before picking a new
    // random track. shuffleCycleStart marks where the current shuffle cycle
    // begins, which lets us avoid repeats until every track has played.
    this.shuffleHistory = [0];
    this.shuffleHistoryIndex = 0;
    this.shuffleCycleStart = 0;

    // Track the assigned source because audio.src returns an absolute URL.
    this.loadedSrc = '';

    // Identifies the latest valid playback request.
    this.playbackRequestId = 0;

    // True between starting a track change (src/load reset) and the new
    // track actually playing. The reset fires a `pause` event on the
    // element even though playback is continuing into the next track;
    // that transient pause must not be reported as a user pause, or the
    // Media Session state flips to "paused" mid-transition. With the
    // screen locked, Chrome/Android can tear down the media notification
    // and foreground service on that paused state and mute the incoming
    // track a few seconds later.
    this.transitionInProgress = false;

    // Only the first pause of a transition is the load-reset pause (see
    // transitionInProgress). A further pause before `playing` fires is a
    // genuine interruption and must be reported, otherwise the flag would
    // swallow every later pause if the new track never starts.
    this.transitionPauseSuppressed = false;

    // Set by pause()/destroy() so a following `pause` event is logged (and
    // recognised) as application-requested rather than a browser/system
    // interruption. Cleared when playback actually starts.
    this.expectedPause = false;

    // Last state reported via notifyPlaybackState(). Used to tell a genuine
    // mid-track interruption from element teardown noise.
    this.isPlaying = false;

    // One reload-and-play retry for a transient network error (code 2)
    // mid-track; reset when playback starts or the source changes. A second
    // error, or any other error code, keeps the previous terminal behaviour.
    this.errorRetryUsed = false;

    this.document = resolveDocument(mediaSessionOptions.document);

    this.handleEnded = this.handleEnded.bind(this);
    this.handlePlaying = this.handlePlaying.bind(this);
    this.handlePause = this.handlePause.bind(this);
    this.handleError = this.handleError.bind(this);
    this.handleDiagnosticEvent = this.handleDiagnosticEvent.bind(this);
    this.handleLifecycleEvent = this.handleLifecycleEvent.bind(this);

    this.audio.addEventListener('ended', this.handleEnded);
    this.audio.addEventListener('playing', this.handlePlaying);
    this.audio.addEventListener('pause', this.handlePause);
    this.audio.addEventListener('error', this.handleError);
    // Event-only diagnostics: these never change playback state.
    for (const type of ['waiting', 'stalled', 'emptied', 'abort', 'loadstart']) {
      this.audio.addEventListener(type, this.handleDiagnosticEvent);
    }

    if (this.document && typeof this.document.addEventListener === 'function') {
      this.document.addEventListener('visibilitychange', this.handleLifecycleEvent);
      this.document.addEventListener('pagehide', this.handleLifecycleEvent);
      this.document.addEventListener('freeze', this.handleLifecycleEvent);
      this.document.addEventListener('resume', this.handleLifecycleEvent);
    }

    // Bound once so registration is idempotent and destroy() can clear the
    // exact same callbacks. The handlers delegate to this service, so
    // shuffle history and repeat semantics are shared with the in-app UI.
    this.handleMediaSessionPlay = () => {
      this.play();
    };
    this.handleMediaSessionPause = () => {
      this.pause();
    };
    this.handleMediaSessionPreviousTrack = () => {
      this.previousTrack();
    };
    this.handleMediaSessionNextTrack = () => {
      this.nextTrack();
    };

    this.registerMediaSessionHandlers();
  }

  registerMediaSessionHandlers() {
    const mediaSession = this.mediaSession;

    if (!mediaSession || typeof mediaSession.setActionHandler !== 'function') {
      return;
    }

    const handlers = {
      play: this.handleMediaSessionPlay,
      pause: this.handleMediaSessionPause,
      previoustrack: this.handleMediaSessionPreviousTrack,
      nexttrack: this.handleMediaSessionNextTrack,
    };

    for (const action of MEDIA_SESSION_ACTIONS) {
      try {
        // setActionHandler replaces any previous handler for the action.
        mediaSession.setActionHandler(action, handlers[action]);
      } catch {
        // Some browsers throw for unsupported actions; ignore those.
      }
    }
  }

  unregisterMediaSessionHandlers() {
    const mediaSession = this.mediaSession;

    if (!mediaSession || typeof mediaSession.setActionHandler !== 'function') {
      return;
    }

    for (const action of MEDIA_SESSION_ACTIONS) {
      try {
        mediaSession.setActionHandler(action, null);
      } catch {
        // Ignore browsers that reject clearing an action.
      }
    }

    try {
      mediaSession.playbackState = 'none';
      mediaSession.metadata = null;
    } catch {
      // Playback/session cleanup must never break destroy().
    }
  }

  updateMediaSessionMetadata() {
    const mediaSession = this.mediaSession;
    const MediaMetadataClass = this.MediaMetadataClass;
    const track = this.currentTrack;

    if (!mediaSession || !MediaMetadataClass || !track) return;

    const station = MUSIC_STATION_DETAILS[
      this.theme === 'christmas' ? 'christmas' : 'classic'
    ];

    const artwork = station
      ? [
          {
            src: `${this.baseUrl}${station.radioImage}`,
            type: 'image/webp',
          },
          {
            src: `${this.baseUrl}icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
          },
        ]
      : undefined;

    try {
      mediaSession.metadata = new MediaMetadataClass({
        title: track.title,
        artist: station?.title ?? 'Little Dragon Chess',
        album: station?.label ?? 'Classic',
        artwork,
      });
    } catch {
      // Metadata is best-effort; in-app playback must not be affected.
    }
  }

  updateMediaSessionPlaybackState(isPlaying) {
    const mediaSession = this.mediaSession;

    if (!mediaSession) return;

    try {
      mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // Ignore browsers with a read-only playbackState.
    }
  }

  // Lightweight, event-only diagnostics (no timers, no continuous logging):
  // correlate what stopped playback with the track/request that was active,
  // whether the pause was requested by this app, and whether the page was
  // hidden/backgrounded at the time.
  logPlaybackEvent(event, details = {}) {
    const mediaSession = this.mediaSession;

    const info = {
      event,
      track: this.currentTrack?.title ?? null,
      trackIndex: this.trackIndex,
      playbackRequestId: this.playbackRequestId,
      transitionInProgress: this.transitionInProgress,
      expectedPause: this.expectedPause,
      isPlaying: this.isPlaying,
      paused: this.audio.paused ?? null,
      ended: this.audio.ended ?? null,
      readyState: this.audio.readyState ?? null,
      networkState: this.audio.networkState ?? null,
      currentTime: this.audio.currentTime ?? null,
      visibilityState:
        typeof this.document?.visibilityState === 'string'
          ? this.document.visibilityState
          : null,
      mediaSessionState: mediaSession?.playbackState ?? null,
      errorCode: this.audio.error?.code ?? null,
      errorMessage: this.audio.error?.message ?? null,
      ...details,
    };

    if (event === 'pause' && details.cause === 'unexpected') {
      console.warn('MusicService: unexpected pause (browser/system)', info);
    } else {
      console.debug('MusicService:', info);
    }

    return info;
  }

  handleDiagnosticEvent(event) {
    this.logPlaybackEvent(event?.type ?? 'audio-event');
  }

  handleLifecycleEvent(event) {
    // Logging only: resuming here would fight a genuine user/system pause.
    this.logPlaybackEvent(event?.type ?? 'lifecycle');
  }

  get tracks() {
    return MUSIC_TRACKS[this.theme];
  }

  get currentTrack() {
    return this.tracks[this.trackIndex];
  }

  async play() {
    if (!this.audio.src) {
      this.setTrack(this.trackIndex, false);
    }

    const requestId = ++this.playbackRequestId;

    try {
      await this.audio.play();

      this.logPlaybackEvent('play-request-resolved', { requestId });

      if (requestId === this.playbackRequestId) {
        // Playback has begun even if the `playing` event has not been
        // delivered yet (it can lag while the page is backgrounded), so
        // the transition is over either way.
        this.transitionInProgress = false;
        this.transitionPauseSuppressed = false;
        this.expectedPause = false;
        this.updateMediaSessionPlaybackState(!this.audio.paused);
      }
    } catch (error) {
      // Ignore errors from requests that are no longer current.
      if (requestId !== this.playbackRequestId) {
        return;
      }

      this.logPlaybackEvent('play-request-rejected', {
        requestId,
        errorName: error?.name ?? null,
        errorMessage: error?.message ?? null,
        abort: isAbortError(error),
      });

      // An interrupted playback request is not necessarily a real failure.
      if (isAbortError(error)) {
        this.transitionInProgress = false;
        this.transitionPauseSuppressed = false;
        // Keep the UI in sync with the element if no pause event follows.
        this.notifyPlaybackState(!this.audio.paused);
        return;
      }

      this.transitionInProgress = false;
      this.transitionPauseSuppressed = false;
      this.notifyPlaybackState(false);
      console.warn('Music playback failed:', error);
      this.onPlaybackError?.(error);
    }
  }

  pause() {
    // Invalidate pending play requests before pausing.
    this.playbackRequestId += 1;
    this.expectedPause = true;
    this.transitionInProgress = false;
    this.transitionPauseSuppressed = false;
    this.audio.pause();
    this.notifyPlaybackState(false);
  }

  toggle() {
    if (this.audio.paused) {
      return this.play();
    }

    this.pause();
  }

  setTheme(isChristmas, shouldPlay) {
    const theme = isChristmas ? 'christmas' : 'default';

    // Re-selecting the active station should not restart its playlist.
    if (this.theme === theme) return;

    this.theme = theme;
    this.resetShuffleHistory(0);
    this.setTrack(0, shouldPlay);
  }

  setTrack(index, shouldPlay = true) {
    const tracks = this.tracks;

    if (index < 0 || index >= tracks.length) return;

    this.trackIndex = index;

    const src = `${this.baseUrl}audio/${tracks[index].file}`;

    if (src !== this.loadedSrc) {
      this.loadedSrc = src;
      this.errorRetryUsed = false;

      // Invalidate playback requests for the previous source.
      this.playbackRequestId += 1;

      this.audio.src = src;
      this.audio.load();
    }

    this.updateMediaSessionMetadata();
    this.onTrackChange?.(this.trackIndex);

    if (shouldPlay) {
      // The src/load reset above fires a transient `pause` event; mark the
      // transition so that event is not reported as a real pause. Cleared
      // when the new track plays (event or play() resolution), errors, a
      // further pause shows it was genuine, or playback is paused.
      this.transitionInProgress = true;
      this.transitionPauseSuppressed = false;
      this.play();
    }
  }

  selectTrack(index) {
    if (index < 0 || index >= this.tracks.length) return;

    this.setTrack(index, true);
    this.resetShuffleHistory(index);
  }

  setShuffle(enabled) {
    const nextValue = Boolean(enabled);

    if (this.shuffle === nextValue) return this.shuffle;

    // Toggling shuffle only changes how the next track is chosen; the track
    // that is currently playing is left untouched.
    this.shuffle = nextValue;
    this.resetShuffleHistory();

    return this.shuffle;
  }

  toggleShuffle() {
    return this.setShuffle(!this.shuffle);
  }

  setRepeatMode(mode) {
    if (REPEAT_MODES.includes(mode)) {
      this.repeatMode = mode;
    }

    return this.repeatMode;
  }

  cycleRepeatMode() {
    const currentIndex = REPEAT_MODES.indexOf(this.repeatMode);
    const nextMode = REPEAT_MODES[(currentIndex + 1) % REPEAT_MODES.length];

    return this.setRepeatMode(nextMode);
  }

  resetShuffleHistory(index = this.trackIndex) {
    this.shuffleHistory = [index];
    this.shuffleHistoryIndex = 0;
    this.shuffleCycleStart = 0;
  }

  nextTrack({ automatic = false } = {}) {
    if (this.shuffle) {
      return this.playNextShuffled({ automatic });
    }

    const isLastTrack = this.trackIndex === this.tracks.length - 1;

    // With repeat off, automatic playback stops at the end of the playlist.
    if (automatic && isLastTrack && this.repeatMode !== 'all') {
      return false;
    }

    const nextIndex = (this.trackIndex + 1) % this.tracks.length;
    this.setTrack(nextIndex, true);

    return true;
  }

  previousTrack() {
    if (this.shuffle) {
      this.playPreviousShuffled();
      return;
    }

    const previousIndex =
      (this.trackIndex - 1 + this.tracks.length) % this.tracks.length;

    this.setTrack(previousIndex, true);
  }

  playNextShuffled({ automatic = false } = {}) {
    // Replay the existing shuffle history when the user navigated backwards.
    if (this.shuffleHistoryIndex < this.shuffleHistory.length - 1) {
      this.shuffleHistoryIndex += 1;
      this.setTrack(this.shuffleHistory[this.shuffleHistoryIndex], true);
      return true;
    }

    const trackCount = this.tracks.length;

    if (trackCount <= 1) {
      this.setTrack(0, true);
      return true;
    }

    const playedIndices = new Set(
      this.shuffleHistory.slice(this.shuffleCycleStart)
    );

    const candidates = [];

    for (let index = 0; index < trackCount; index += 1) {
      if (index !== this.trackIndex && !playedIndices.has(index)) {
        candidates.push(index);
      }
    }

    if (candidates.length === 0) {
      // Every track in the playlist has played once during this cycle.
      if (automatic && this.repeatMode === 'off') {
        return false;
      }

      this.shuffleCycleStart = this.shuffleHistory.length;

      for (let index = 0; index < trackCount; index += 1) {
        if (index !== this.trackIndex) {
          candidates.push(index);
        }
      }
    }

    const nextIndex = candidates[Math.floor(Math.random() * candidates.length)];

    this.shuffleHistory.push(nextIndex);
    this.shuffleHistoryIndex = this.shuffleHistory.length - 1;
    this.setTrack(nextIndex, true);

    return true;
  }

  playPreviousShuffled() {
    if (this.shuffleHistoryIndex > 0) {
      this.shuffleHistoryIndex -= 1;
    } else if (this.shuffleHistory.length > 1) {
      this.shuffleHistoryIndex = this.shuffleHistory.length - 1;
    }

    this.setTrack(this.shuffleHistory[this.shuffleHistoryIndex], true);
  }

  notifyPlaybackState(isPlaying) {
    this.isPlaying = Boolean(isPlaying);
    this.updateMediaSessionPlaybackState(isPlaying);
    this.onPlaybackStateChange?.(isPlaying);
  }

  handlePlaying() {
    this.transitionInProgress = false;
    this.transitionPauseSuppressed = false;
    this.expectedPause = false;
    this.errorRetryUsed = false;
    this.logPlaybackEvent('playing');
    this.notifyPlaybackState(true);
  }

  handlePause() {
    if (this.expectedPause) {
      this.logPlaybackEvent('pause', { cause: 'app-requested' });
      this.transitionInProgress = false;
      this.transitionPauseSuppressed = false;
      this.notifyPlaybackState(false);
      return;
    }

    if (this.transitionInProgress && !this.transitionPauseSuppressed) {
      // Pause caused by the track-change load reset, not by the user or
      // the system. Reporting it would flip the Media Session (and the
      // app's music state) to paused until the next track starts, which
      // can end background playback on Android when the screen is off.
      // Suppress only this one event: a second pause before `playing`
      // means playback really was interrupted, and reporting it is what
      // keeps Media Session/UI honest instead of stuck on "playing".
      this.transitionPauseSuppressed = true;
      this.logPlaybackEvent('pause', { cause: 'transition-load-reset' });
      return;
    }

    this.transitionInProgress = false;
    this.transitionPauseSuppressed = false;
    this.logPlaybackEvent('pause', { cause: 'unexpected' });
    this.notifyPlaybackState(false);
  }

  handleError() {
    const mediaError = this.audio.error;

    const details = {
      code: mediaError?.code ?? null,
      message: mediaError?.message || 'Unknown media error',
      track: this.currentTrack?.title ?? null,
      src: this.loadedSrc,
    };

    this.logPlaybackEvent('error', { src: this.loadedSrc });

    // MEDIA_ERR_NETWORK (2) while we believe playback is active is usually
    // transient (screen-off radio/server stall), unlike a decode/unsupported
    // failure. Reload the same source and try to play once on the same
    // element; errorRetryUsed bounds this to a single attempt per source.
    const isTransientNetworkError = details.code === 2;
    if (
      isTransientNetworkError &&
      this.isPlaying &&
      !this.expectedPause &&
      !this.errorRetryUsed &&
      this.loadedSrc
    ) {
      this.errorRetryUsed = true;
      this.transitionInProgress = false;
      this.transitionPauseSuppressed = false;
      console.warn('Music playback error, retrying once:', details);
      this.audio.load();
      this.play();
      return;
    }

    console.warn('Music playback error:', details);
    this.transitionInProgress = false;
    this.transitionPauseSuppressed = false;
    this.notifyPlaybackState(false);
    this.onPlaybackError?.(details);
  }

  handleEnded() {
    this.logPlaybackEvent('ended');
    if (this.repeatMode === 'one') {
      this.setTrack(this.trackIndex, true);
      return;
    }

    const advanced = this.nextTrack({ automatic: true });

    if (!advanced) {
      // Keep the UI in sync when playback stops naturally at the end.
      this.notifyPlaybackState(false);
    }
  }

  destroy() {
    this.unregisterMediaSessionHandlers();

    // Prevent outstanding playback requests from changing state.
    this.playbackRequestId += 1;
    this.expectedPause = true;
    this.transitionInProgress = false;
    this.transitionPauseSuppressed = false;

    this.audio.pause();
    this.audio.removeEventListener('ended', this.handleEnded);
    this.audio.removeEventListener('playing', this.handlePlaying);
    this.audio.removeEventListener('pause', this.handlePause);
    this.audio.removeEventListener('error', this.handleError);
    for (const type of ['waiting', 'stalled', 'emptied', 'abort', 'loadstart']) {
      this.audio.removeEventListener(type, this.handleDiagnosticEvent);
    }

    if (this.document && typeof this.document.removeEventListener === 'function') {
      this.document.removeEventListener('visibilitychange', this.handleLifecycleEvent);
      this.document.removeEventListener('pagehide', this.handleLifecycleEvent);
      this.document.removeEventListener('freeze', this.handleLifecycleEvent);
      this.document.removeEventListener('resume', this.handleLifecycleEvent);
    }

    this.audio.src = '';
    this.loadedSrc = '';
  }
}
