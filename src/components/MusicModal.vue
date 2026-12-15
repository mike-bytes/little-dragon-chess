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
          Dragon’s Den Radio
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
        <img
          class="music-modal-radio"
          src="/images/dragon-radio.webp"
          alt="Cute pastel lavender radio for little dragons who love chess"
        >

        <p class="current-track">
          {{ currentTrack?.title || 'No track selected' }}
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
              {{ musicEnabled ? PAUSE_ICON : '▶' }}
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
                {{ musicEnabled ? '♫' : PAUSE_ICON }}
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script>
import { nextTick } from 'vue';

const PAUSE_ICON = '||';

export default {
  name: 'MusicModal',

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
  },

  emits: [
    'close',
    'toggle-play',
    'next-track',
    'previous-track',
    'select-track',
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
      if (event.key === 'Escape') {
        event.preventDefault();
        this.$emit('close');
        return;
      }

      if (event.key !== 'Tab') {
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
  max-height: 80vh;
  overflow-y: auto;
  padding: 24px;
  background: white;
  border-radius: 16px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.music-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding-bottom: 16px;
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

.music-modal-radio {
  display: block;
  width: 100%;
  max-width: 360px;
  height: auto;
  aspect-ratio: 3 / 2;
  object-fit: contain;
  margin: 0 auto 16px;
  border-radius: 12px;
}

.current-track {
  margin: 12px 0;
  color: #8275a9;
  font-weight: 700;
  text-align: center;
}

.music-controls {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin: 20px 0;
}

.music-control-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: 1px solid #ddd;
  border-radius: 50%;
  background: white;
  cursor: pointer;
  font-size: 1.5rem;
}

.play-button {
  width: 60px;
  height: 60px;
  background: #8275a9;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}

.music-track-list {
  max-height: 300px;
  overflow-y: auto;
  padding: 0;
  list-style: none;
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
  padding: 10px 12px;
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

@media (max-width: 480px) {
  .music-modal-container {
    width: 100%;
    padding: 20px;
  }
}
</style>
