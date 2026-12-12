<template>
  <div
    v-if="isOpen"
    class="music-modal"
    @click.self="closeModal"
  >
    <div
      class="music-modal-container"
      @click.stop
    >
      <div class="music-modal-header">
        <h2>Music</h2>
        <button
          class="music-modal-close-button"
          aria-label="Close"
          @click="closeModal"
        >
          ×
        </button>
      </div>
      <div class="music-modal-body">
        <div class="music-controls">
          <button
            :disabled="currentTrack <= 0"
            :aria-label="currentTrack <= 0 ? 'Previous song (disabled)' : 'Previous song'"
            @click="previousTrack"
          >
            ⏮️
          </button>
          <button
            :aria-label="isPlaying ? 'Pause music' : 'Play music'"
            @click="togglePlayPause"
          >
            {{ isPlaying ? '⏸️' : '▶️' }}
          </button>
          <button
            :disabled="currentTrack >= musicTracks.length - 1"
            :aria-label="currentTrack >= musicTracks.length - 1 ? 'Next song (disabled)' : 'Next song'"
            @click="nextTrack"
          >
            ⏭️
          </button>
        </div>
        <ul>
          <li
            v-for="(track, index) in musicTracks"
            :key="index"
            class="music-track-item"
            :class="{ 'music-track-item-selected': currentTrack === index }"
            @click="selectTrack(index)"
          >
            {{ track }}
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script>
import { MUSIC_TRACKS } from '@/constants/music'

export default {
  name: 'MusicModal',

  props: {
    isOpen: {
      type: Boolean,
      required: true,
    },
  },

  emits: ['close'],

  data() {
    return {
      currentTrack: 0,
      isPlaying: false,
    }
  },

  computed: {
    musicTracks() {
      return MUSIC_TRACKS.default
    },
  },

  methods: {
    togglePlayPause() {
      this.isPlaying = !this.isPlaying
    },

    nextTrack() {
      if (this.currentTrack < this.musicTracks.length - 1) {
        this.currentTrack++
      }
    },

    previousTrack() {
      if (this.currentTrack > 0) {
        this.currentTrack--
      }
    },

    selectTrack(index) {
      this.currentTrack = index
      this.isPlaying = true
    },

    closeModal() {
      this.$emit('close')
    },
  },
}
</script>

<style scoped>
.music-modal {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.music-modal-container {
  background: white;
  border-radius: 16px;
  width: 90%;
  max-width: 500px;
  max-height: 80vh;
  overflow-y: auto;
  padding: 24px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.music-modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  padding-bottom: 16px;
  border-bottom: 1px solid #eee;
}

.music-modal-close-button {
  background: none;
  border: none;
  color: #666;
  font-size: 1.5rem;
  cursor: pointer;
}

.music-controls {
  display: flex;
  gap: 12px;
  margin: 20px 0;
  justify-content: center;
}

.music-control-button {
  background: none;
  border: 1px solid #ddd;
  border-radius: 50%;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #666;
  cursor: pointer;
  font-size: 1rem;
  transition: background 0.2s ease, color 0.2s ease;
}

.music-control-button:hover {
  background: #f5f5f5;
  color: #333;
}

.music-control-button:focus-visible {
  outline: 2px solid #9383b5;
  outline-offset: 2px;
}

.music-control-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.music-track-list {
  max-height: 300px;
  overflow-y: auto;
}

.music-track-item {
  padding: 8px 12px;
  margin: 4px 0;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.9rem;
  transition: background 0.2s ease;
}

.music-track-item:hover {
  background: #f5f5f5;
}

.music-track-item-selected {
  background: #9383b5;
  color: white;
}

@media (max-width: 480px) {
  .music-modal-container {
    margin: 10px;
    width: calc(100% - 20px);
    max-width: none;
  }

  .music-controls {
    flex-direction: column;
    align-items: center;
  }

  .music-control-button {
    width: 36px;
    height: 36px;
  }
}
</style>