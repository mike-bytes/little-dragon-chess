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

export class MusicService {
  constructor(
    baseUrl,
    onPlaybackError,
    onTrackChange,
    onPlaybackStateChange,
    mediaSessionOptions = {}
  ) {
    this.audio = new Audio();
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

    this.handleEnded = this.handleEnded.bind(this);
    this.handlePlaying = this.handlePlaying.bind(this);
    this.handlePause = this.handlePause.bind(this);
    this.handleError = this.handleError.bind(this);

    this.audio.addEventListener('ended', this.handleEnded);
    this.audio.addEventListener('playing', this.handlePlaying);
    this.audio.addEventListener('pause', this.handlePause);
    this.audio.addEventListener('error', this.handleError);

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

      if (requestId === this.playbackRequestId) {
        this.updateMediaSessionPlaybackState(!this.audio.paused);
      }
    } catch (error) {
      // Ignore errors from requests that are no longer current.
      if (requestId !== this.playbackRequestId) {
        return;
      }

      // An interrupted playback request is not necessarily a real failure.
      if (isAbortError(error)) {
        // Keep the UI in sync with the element if no pause event follows.
        this.notifyPlaybackState(!this.audio.paused);
        return;
      }

      this.notifyPlaybackState(false);
      console.warn('Music playback failed:', error);
      this.onPlaybackError?.(error);
    }
  }

  pause() {
    // Invalidate pending play requests before pausing.
    this.playbackRequestId += 1;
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

      // Invalidate playback requests for the previous source.
      this.playbackRequestId += 1;

      this.audio.src = src;
      this.audio.load();
    }

    this.updateMediaSessionMetadata();
    this.onTrackChange?.(this.trackIndex);

    if (shouldPlay) {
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
    this.updateMediaSessionPlaybackState(isPlaying);
    this.onPlaybackStateChange?.(isPlaying);
  }

  handlePlaying() {
    this.notifyPlaybackState(true);
  }

  handlePause() {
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

    console.warn('Music playback error:', details);
    this.notifyPlaybackState(false);
    this.onPlaybackError?.(details);
  }

  handleEnded() {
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

    this.audio.pause();
    this.audio.removeEventListener('ended', this.handleEnded);
    this.audio.removeEventListener('playing', this.handlePlaying);
    this.audio.removeEventListener('pause', this.handlePause);
    this.audio.removeEventListener('error', this.handleError);
    this.audio.src = '';
    this.loadedSrc = '';
  }
}
