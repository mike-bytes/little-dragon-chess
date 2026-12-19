import { MUSIC_TRACKS } from '../constants/music.js';

function isAbortError(error) {
  if (!error) return false;

  return error.name === 'AbortError' || error.code === 'ABORT_ERR';
}

export class MusicService {
  constructor(
    baseUrl,
    onPlaybackError,
    onTrackChange,
    onPlaybackStateChange
  ) {
    this.audio = new Audio();
    this.baseUrl = baseUrl;
    this.onPlaybackError = onPlaybackError;
    this.onTrackChange = onTrackChange;
    this.onPlaybackStateChange = onPlaybackStateChange;

    this.theme = 'default';
    this.trackIndex = 0;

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
    this.theme = isChristmas ? 'christmas' : 'default';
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

    this.onTrackChange?.(this.trackIndex);

    if (shouldPlay) {
      this.play();
    }
  }

  selectTrack(index) {
    this.setTrack(index, true);
  }

  nextTrack() {
    const nextIndex = (this.trackIndex + 1) % this.tracks.length;
    this.setTrack(nextIndex, true);
  }

  previousTrack() {
    const previousIndex =
      (this.trackIndex - 1 + this.tracks.length) % this.tracks.length;

    this.setTrack(previousIndex, true);
  }

  notifyPlaybackState(isPlaying) {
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
    this.nextTrack();
  }

  destroy() {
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
