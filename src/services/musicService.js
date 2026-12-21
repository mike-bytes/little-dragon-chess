import { MUSIC_TRACKS } from "../constants/music.js";

const REPEAT_MODES = ["off", "all", "one"];

export class MusicService {
  constructor(baseUrl, onPlaybackError, onTrackChange, onPlaybackStop) {
    this.audio = new Audio();
    this.baseUrl = baseUrl;
    this.onPlaybackError = onPlaybackError;
    this.onTrackChange = onTrackChange;
    this.onPlaybackStop = onPlaybackStop;

    this.theme = "default";
    this.trackIndex = 0;

    this.shuffle = false;
    this.repeatMode = "off";

    // Indices of tracks played while shuffle is enabled, in playback order.
    // shuffleHistoryIndex is the current position in that history, so moving
    // backwards and forwards replays the same sequence before picking a new
    // random track. shuffleCycleStart marks where the current shuffle cycle
    // begins, which lets us avoid repeats until every track has played.
    this.shuffleHistory = [0];
    this.shuffleHistoryIndex = 0;
    this.shuffleCycleStart = 0;

    this.handleEnded = this.handleEnded.bind(this);
    this.audio.addEventListener("ended", this.handleEnded);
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

    try {
      await this.audio.play();
    } catch (error) {
      console.warn("Music playback failed:", error);
      this.onPlaybackError?.();
    }
  }

  pause() {
    this.audio.pause();
  }

  toggle() {
    if (this.audio.paused) {
      return this.play();
    }

    this.pause();
  }

  setTheme(isChristmas, shouldPlay) {
    this.theme = isChristmas ? "christmas" : "default";
    this.setTrack(0, shouldPlay);
    this.resetShuffleHistory(0);
  }

  setTrack(index, shouldPlay = true) {
    const tracks = this.tracks;

    if (index < 0 || index >= tracks.length) return;

    this.trackIndex = index;

    this.audio.src = `${this.baseUrl}audio/${tracks[index].file}`;
    this.audio.load();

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
    if (automatic && isLastTrack && this.repeatMode !== "all") {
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

    let candidates = [];

    for (let index = 0; index < trackCount; index += 1) {
      if (index !== this.trackIndex && !playedIndices.has(index)) {
        candidates.push(index);
      }
    }

    if (candidates.length === 0) {
      // Every track in the playlist has played once during this cycle.
      if (automatic && this.repeatMode === "off") {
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

  handleEnded() {
    if (this.repeatMode === "one") {
      this.setTrack(this.trackIndex, true);
      return;
    }

    const advanced = this.nextTrack({ automatic: true });

    if (!advanced) {
      this.onPlaybackStop?.();
    }
  }

  destroy() {
    this.audio.pause();
    this.audio.removeEventListener("ended", this.handleEnded);
    this.audio.src = "";
  }
}
