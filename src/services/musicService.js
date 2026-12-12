import { MUSIC_TRACKS } from "../constants/music";

export class MusicService {
  constructor(baseUrl, onPlaybackError, onTrackChange) {
    this.audio = new Audio();
    this.baseUrl = baseUrl;
    this.onPlaybackError = onPlaybackError;
    this.onTrackChange = onTrackChange;

    this.theme = "default";
    this.trackIndex = 0;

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

  handleEnded() {
    this.nextTrack();
  }

  destroy() {
    this.audio.pause();
    this.audio.removeEventListener("ended", this.handleEnded);
    this.audio.src = "";
  }
}
