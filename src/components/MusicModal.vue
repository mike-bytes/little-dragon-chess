<template>
  <div
    v-if="isOpen"
    class="music-modal"
    @click.self="$emit('close')"
  >
    <div
      ref="dialog"
      class="music-modal-container"
      role="dialog"
      aria-modal="true"
      aria-labelledby="music-modal-title"
      tabindex="-1"
      @click.stop
      @keydown="handleKeydown"
    >
      <div class="music-modal-header">
        <h2 id="music-modal-title">
          <div v-if="christmasMode">
            Jingle Dragon Radio
          </div>
          <div v-else>
            Little Dragon Radio
          </div>
        </h2>

        <button
          ref="closeButton"
          class="music-modal-close-button"
          type="button"
          aria-label="Close music"
          @click="$emit('close')"
        >
          ×
        </button>
      </div>

      <div class="music-modal-body">
        <div class="radio-animation-container">
          <img
            class="music-modal-radio"
            :class="{ 'radio-playing': musicEnabled }"
            :src="
              christmasMode
                ? 'images/radio/christmas-radio.webp'
                : 'images/radio/dragon-radio.webp'
            "
            :alt="
              christmasMode
                ? 'Christmas-themed radio for little dragons'
                : 'Cute pastel lavender radio for little dragons who love chess'
            "
          >

          <div
            v-if="musicEnabled"
            class="music-notes"
            aria-hidden="true"
          >
            <span class="music-note note-one">❤︎</span>
            <span class="music-note note-two">♪</span>
            <span class="music-note note-three">♫</span>
            <span class="music-note note-four">♬</span>
            <span class="music-note note-five">♪</span>
          </div>
        </div>

        <p class="current-track">
          {{ currentTrack?.title || "No track selected" }}
        </p>

        <div class="music-controls">
          <button
            class="music-control-button"
            type="button"
            aria-label="Previous song"
            @click="$emit('previous-track')"
          >
            ⏮
          </button>

          <button
            class="music-control-button play-button"
            type="button"
            :aria-label="musicEnabled ? 'Pause music' : 'Play music'"
            @click="$emit('toggle-play')"
          >
            <span :class="musicEnabled ? 'pause-icon' : 'play-icon'">
              {{ musicEnabled ? PAUSE_ICON : "▶" }}
            </span>
          </button>

          <button
            class="music-control-button"
            type="button"
            aria-label="Next song"
            @click="$emit('next-track')"
          >
            ⏭
          </button>
        </div>

        <ul class="music-track-list">
          <li
            v-for="(track, index) in tracks"
            :key="track.file"
            class="music-track-item"
            :class="{
              'music-track-item-selected': currentTrackIndex === index,
            }"
          >
            <button
              type="button"
              class="music-track-button"
              :aria-pressed="currentTrackIndex === index"
              @click="$emit('select-track', index)"
            >
              <span>{{ track.title }}</span>

              <span v-if="currentTrackIndex === index">
                {{ musicEnabled ? "♫" : PAUSE_ICON }}
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script>
import { nextTick } from "vue";

const PAUSE_ICON = "||";

export default {
  name: "MusicModal",

  props: {
    isOpen: {
      type: Boolean,
      required: true,
    },
    tracks: {
      type: Array,
      required: true,
    },
    currentTrackIndex: {
      type: Number,
      required: true,
    },
    musicEnabled: {
      type: Boolean,
      required: true,
    },
    christmasMode: {
      type: Boolean,
      default: false,
    },
  },

  emits: [
    "close",
    "toggle-play",
    "next-track",
    "previous-track",
    "select-track",
  ],

  data() {
    return {
      previouslyFocusedElement: null,
      PAUSE_ICON,
    };
  },

  computed: {
    currentTrack() {
      return this.tracks[this.currentTrackIndex] ?? null;
    },
  },

  watch: {
    isOpen(isOpen) {
      if (isOpen) {
        this.openModal();
      } else {
        this.restoreFocus();
      }
    },
  },

  mounted() {
    if (this.isOpen) {
      this.openModal();
    }
  },

  beforeUnmount() {
    this.restoreFocus();
  },

  methods: {
    async openModal() {
      this.previouslyFocusedElement = document.activeElement;

      await nextTick();

      this.$refs.closeButton?.focus();
    },

    restoreFocus() {
      const element = this.previouslyFocusedElement;

      if (element?.isConnected) {
        element.focus();
      }

      this.previouslyFocusedElement = null;
    },

    handleKeydown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        this.$emit("close");
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusableElements = this.$refs.dialog?.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );

      if (!focusableElements?.length) {
        event.preventDefault();
        this.$refs.dialog?.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    },
  },
};
</script>

<style scoped>
.music-modal {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.5);
}

.music-modal-container {
  width: 90%;
  max-width: 500px;
  height: 90vh;
  height: 90dvh;
  max-height: 90vh;
  max-height: 90dvh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 16px;
  background: white;
  border-radius: 16px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.music-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  border-bottom: 1px solid #eee;
}

.music-modal-header h2 {
  margin: 0;
}

.music-modal-close-button {
  border: none;
  background: none;
  color: #666;
  font-size: 1.5rem;
  cursor: pointer;
}

.music-modal-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: visible;
}

.radio-animation-container {
  position: relative;
  width: 100%;
  max-width: 400px;
  margin: 0 auto;
  overflow: visible;
  flex-shrink: 0;
}

.music-modal-radio {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 3 / 2;
  object-fit: contain;
  border-radius: 12px;
  transform-origin: center bottom;
}

.music-modal-radio.radio-playing {
  animation: radio-bounce 1.2s ease-in-out infinite;
}

@keyframes radio-bounce {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }

  25% {
    transform: translateY(-4px) rotate(-0.8deg);
  }

  50% {
    transform: translateY(0) rotate(0deg);
  }

  75% {
    transform: translateY(-3px) rotate(0.8deg);
  }
}

.music-notes {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}

.music-note {
  position: absolute;
  left: 50%;
  top: 50%;
  color: #9383b5;
  font-size: 2.5rem;
  font-weight: 700;
  opacity: 0;
  animation: float-note 2.8s ease-out infinite;
  text-shadow: 0 2px 4px rgba(130, 117, 169, 0.2);
}

.note-one {
  --note-x: -65px;
  --note-y: -100px;
  --note-rotation: -12deg;
  color: #e8a8b8;
  animation-delay: 0s;
}

.note-two {
  --note-x: 55px;
  --note-y: -115px;
  --note-rotation: 16deg;
  color: #d9ad5b;
  animation-delay: 0.7s;
}

.note-three {
  --note-x: -95px;
  --note-y: -65px;
  --note-rotation: -24deg;
  color: #e5b86b;
  animation-delay: 1.3s;
}

.note-four {
  --note-x: 90px;
  --note-y: -75px;
  --note-rotation: 10deg;
  color: #91b9b1;
  animation-delay: 1.9s;
}

.note-five {
  --note-x: 110px;
  --note-y: -35px;
  --note-rotation: 25deg;
  color: #a995c7;
  animation-delay: 2.5s;
}

@keyframes float-note {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.6) rotate(0deg);
  }

  15% {
    opacity: 1;
  }

  75% {
    opacity: 0.8;
  }

  100% {
    opacity: 0;
    transform: translate(calc(-50% + var(--note-x)), calc(-50% + var(--note-y)))
      scale(1.15) rotate(var(--note-rotation));
  }
}

.current-track {
  margin: 6px 0;
  color: #8275a9;
  font-weight: 700;
  text-align: center;
}

.music-controls {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin: 0 0 8px;
}

.music-control-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: 1px solid #ddd;
  border-radius: 50%;
  background: white;
  cursor: pointer;
  font-size: 1.25rem;
}

.play-button {
  width: 48px;
  height: 48px;
  background: #8275a9;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}

.music-track-list {
  flex: 1;
  min-height: 0;
  max-height: 300px;
  overflow-y: auto;
  padding: 6px;
  margin: 0;
  border: 1px solid #e2d9eb;
  border-radius: 12px;
  background: #faf8fc;
  box-shadow: inset 0 1px 3px rgba(87, 73, 108, 0.06);
}

.music-track-item {
  margin: 4px 0;
  border-radius: 8px;
  transition: background 0.2s ease;
}

.music-track-item-selected {
  background: #9383b5;
  color: white;
}

.music-track-button {
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 7px 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.music-track-item:not(.music-track-item-selected):hover {
  background: #f5f5f5;
}

.music-control-button:focus-visible,
.music-track-button:focus-visible,
.music-modal-close-button:focus-visible {
  outline: 2px solid #9383b5;
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .music-note {
    animation: none;
    opacity: 1;
  }

  .music-modal-radio.radio-playing {
    animation: none;
  }
}

@media (max-width: 480px) {
  .music-modal-container {
    width: 100%;
    padding: 14px;
  }

  .radio-animation-container {
    max-width: 300px;
  }
}
</style>
