<template>
  <header class="app-header">
    <div class="header-content">
      <div class="header-left">
        <button
          v-if="currentScreen !== 'dragonland'"
          class="header-back-button"
          @click="$emit('back')"
        >
          ❮
        </button>

        <div class="header-brand">
          <h1>{{ headerTitle }}</h1>
        </div>
      </div>

      <div class="header-right">
        <button
          class="music-button"
          :class="{ 'is-playing': musicEnabled }"
          aria-label="Open music player"
          @click="isMusicModalOpen = true"
        >
          ♫
        </button>

        <button
          class="settings-button"
          aria-label="Open settings"
          @click="$emit('open-settings')"
        >
          ⚙
        </button>

        <button
          v-if="profile"
          class="dragon-profile-button"
          aria-label="Open dragon profile"
          @click="$emit('open-profile')"
        >
          <img
            :src="currentStage.image"
            :alt="`${currentStage.name} dragon`"
          >
          <span class="dragon-profile-info">
            <strong>{{ profile.name || "My Little Dragon" }}</strong>
            <small>🍪 {{ profile.snacks }}</small>
          </span>
        </button>
      </div>
    </div>
  </header>

  <MusicModal
    :is-open="isMusicModalOpen"
    :tracks="musicTracks"
    :current-track-index="currentTrackIndex"
    :music-enabled="musicEnabled"
    :christmas-mode="christmasMode"
    :shuffle="shuffle"
    :repeat-mode="repeatMode"
    @close="isMusicModalOpen = false"
    @toggle-play="$emit('toggle-music')"
    @next-track="$emit('next-track')"
    @previous-track="$emit('previous-track')"
    @select-track="$emit('select-track', $event)"
    @select-station="$emit('select-station', $event)"
    @toggle-shuffle="$emit('toggle-shuffle')"
    @cycle-repeat="$emit('cycle-repeat')"
  />
</template>

<script>
import { DRAGON_EVOLUTION_STAGES } from "@/constants/dragonProfile.js";
import MusicModal from "./MusicModal.vue";

export default {
  name: "AppHeader",

  components: {
    MusicModal,
  },

  props: {
    currentScreen: {
      type: String,
      required: true,
    },
    lessonTitle: {
      type: String,
      default: "",
    },
    profile: {
      type: Object,
      default: null,
    },
    musicEnabled: {
      type: Boolean,
      default: false,
    },
    musicTracks: {
      type: Array,
      required: true,
    },
    currentTrackIndex: {
      type: Number,
      required: true,
    },
    christmasMode: {
      type: Boolean,
      default: false,
    },
    shuffle: {
      type: Boolean,
      default: false,
    },
    repeatMode: {
      type: String,
      default: "off",
    },
  },

  emits: [
    "back",
    "open-profile",
    "open-settings",
    "toggle-music",
    "next-track",
    "previous-track",
    "select-track",
    "select-station",
    "toggle-shuffle",
    "cycle-repeat",
  ],

  data() {
    return {
      isMusicModalOpen: false,
    };
  },

  computed: {
    headerTitle() {
      if (
        this.currentScreen === "lesson" ||
        this.currentScreen === "professor"
      ) {
        return "Professor Puff";
      }

      if (this.currentScreen === "puzzle") {
        return this.lessonTitle || "Puzzle";
      }

      if (this.currentScreen === "dragon-profile") {
        return "My Little Dragon";
      }

      if (this.currentScreen === "settings") {
        return "Settings";
      }

      return "Little Dragon Chess";
    },

    currentStage() {
      const selectedIndex =
        this.profile?.selectedStageIndex ?? this.profile?.levelIndex ?? 0;

      return (
        DRAGON_EVOLUTION_STAGES[selectedIndex] ?? DRAGON_EVOLUTION_STAGES[0]
      );
    },
  },
};
</script>

<style scoped>
.app-header {
  --header-pad-x: 14px;

  height: calc(50px + env(safe-area-inset-top, 0px));
  display: flex;
  align-items: center;
  background: var(--app-header-bg, #8275a9);
  color: white;
  transition: background 0.3s ease;
  padding:
    env(safe-area-inset-top, 0px)
    max(var(--header-pad-x), env(safe-area-inset-right, 0px))
    0
    max(var(--header-pad-x), env(safe-area-inset-left, 0px));
}

.header-content {
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.header-left {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}

.header-brand {
  min-width: 0;
  display: flex;
  align-items: center;
}

.header-content h1 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 800;
  line-height: 1.2;
}

.header-right {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.header-back-button {
  flex-shrink: 0;
  padding: 5px 13px;
  border: 1px solid rgb(255 255 255 / 35%);
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: rgb(255 255 255 / 15%);
  color: white;
  font-family: inherit;
  font-size: 0.78rem;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.2s ease;
}

.header-back-button:hover {
  background: rgb(255 255 255 / 25%);
}

.music-button {
  position: relative;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid rgb(255 255 255 / 45%);
  border-radius: 50%;
  background: rgb(255 255 255 / 15%);
  color: white;
  font-family: inherit;
  font-size: 1.2rem;
  cursor: pointer;
  transition: background 0.2s ease;
}

.settings-button {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid rgb(255 255 255 / 45%);
  border-radius: 50%;
  background: rgb(255 255 255 / 15%);
  color: white;
  font-family: inherit;
  font-size: 1.1rem;
  cursor: pointer;
  transition: background 0.2s ease;
}

.settings-button:hover {
  background: rgb(255 255 255 / 25%);
}

.music-button:hover {
  background: rgb(255 255 255 / 25%);
}

.music-button:not(.is-playing)::after {
  content: "";
  position: absolute;
  width: 25px;
  height: 2px;
  background: white;
  border-radius: 2px;
  transform: rotate(-45deg);
}

.dragon-profile-button {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 3px 9px 3px 4px;
  border: 1px solid rgb(255 255 255 / 35%);
  border-radius: 22px;
  background: rgb(255 255 255 / 15%);
  color: white;
  font-family: inherit;
  cursor: pointer;
}

.dragon-profile-button:hover {
  background: rgb(255 255 255 / 25%);
}

.dragon-profile-button img {
  width: 36px;
  height: 36px;
  object-fit: contain;
  border-radius: 0;
  background: transparent;
}

.dragon-profile-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  line-height: 1.1;
}

.dragon-profile-info strong {
  max-width: 110px;
  overflow: hidden;
  font-size: 0.7rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dragon-profile-info small {
  font-size: 0.6rem;
  opacity: 0.9;
}

.header-back-button:focus-visible,
.music-button:focus-visible,
.settings-button:focus-visible,
.dragon-profile-button:focus-visible {
  outline: 2px solid white;
  outline-offset: 3px;
}

@media (max-width: 480px) {
  .app-header {
    --header-pad-x: 10px;
  }

  .header-content,
  .header-left {
    gap: 8px;
  }

  .header-content h1 {
    font-size: 0.9rem;
  }

  .header-back-button {
    padding: 5px 9px;
    font-size: 0.68rem;
  }

  .header-right {
    gap: 6px;
  }

  .music-button {
    width: 36px;
    height: 36px;
  }

  .dragon-profile-button {
    gap: 5px;
    padding-right: 7px;
  }

  .dragon-profile-button img {
    width: 32px;
    height: 32px;
  }
}
</style>
