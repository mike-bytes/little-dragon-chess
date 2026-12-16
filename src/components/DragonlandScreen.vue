<template>
  <main class="dragonland-screen">
    <ImageLoading
      v-if="loading"
      :message="loadingText"
    />

    <div
      v-else
      class="screen-content"
    >
      <DragonlandMap
        :lessons="lessons"
        :selected-id="selectedId"
        :is-christmas-map="isChristmasMap"
        :map-image-url="mapImageUrl"
        @select-lesson="selectLesson"
        @theme-toggle="handleThemeToggle"
      />

      <div
        v-if="selectedLesson"
        class="lesson-panel"
      >
        <h2 class="lesson-panel-title">
          {{ selectedLesson.title }}
        </h2>

        <button
          class="start-button"
          type="button"
          @click="$emit('select-lesson', selectedLesson.id)"
        >
          Start →
        </button>
      </div>
    </div>
  </main>
</template>

<script>
import { DRAGONLAND_MAP_IMAGES } from "@/constants/dragonland";

import DragonlandMap from "./DragonlandMap.vue";
import ImageLoading from "./ImageLoading.vue";

export default {
  name: "DragonlandScreen",

  components: {
    DragonlandMap,
    ImageLoading,
  },

  props: {
    lessons: {
      type: Array,
      required: true,
    },
    currentLessonId: {
      type: String,
      default: null,
    },
    isChristmasMap: {
      type: Boolean,
      default: false,
    },
  },

  emits: ["select-lesson", "christmas-theme-change"],

  data() {
    return {
      selectedId: this.currentLessonId,
      loading: true,
      loadedImages: {},
      imageLoadPromises: {},
    };
  },

  computed: {
    mapImageUrl() {
      return `${import.meta.env.BASE_URL}images/maps/${
        this.currentMapImageName
      }`;
    },

    currentMapImageName() {
      return this.isChristmasMap
        ? DRAGONLAND_MAP_IMAGES.christmas
        : DRAGONLAND_MAP_IMAGES.original;
    },

    otherMapImageName() {
      return this.isChristmasMap
        ? DRAGONLAND_MAP_IMAGES.original
        : DRAGONLAND_MAP_IMAGES.christmas;
    },

    loadingText() {
      return this.isChristmasMap
        ? "Loading Christmas map..."
        : "Loading Dragonland map...";
    },

    selectedLesson() {
      return (
        this.lessons.find((lesson) => lesson.id === this.selectedId) ?? null
      );
    },
  },

  watch: {
    currentLessonId(lessonId) {
      if (lessonId) {
        this.selectedId = lessonId;
      }
    },

    isChristmasMap() {
      this.preloadImage(this.otherMapImageName);
    },
  },

  mounted() {
    this.loadCurrentMap();
  },

  methods: {
    selectLesson(lessonId) {
      this.selectedId = lessonId;
    },

    async loadCurrentMap() {
      this.loading = true;

      const loaded = await this.preloadImage(this.currentMapImageName);

      this.loading = false;

      if (!loaded) {
        console.error(
          `Failed to load Dragonland map: ${this.currentMapImageName}`
        );
        return;
      }

      this.preloadImage(this.otherMapImageName);
    },

    preloadImage(imageName) {
      if (this.loadedImages[imageName]) {
        return Promise.resolve(true);
      }

      if (this.imageLoadPromises[imageName]) {
        return this.imageLoadPromises[imageName];
      }

      const url = `${import.meta.env.BASE_URL}images/maps/${imageName}`;

      const imagePromise = new Promise((resolve) => {
        const img = new Image();

        img.onload = () => {
          this.loadedImages[imageName] = true;
          resolve(true);
        };

        img.onerror = () => {
          delete this.loadedImages[imageName];
          resolve(false);
        };

        img.src = url;
      });

      const trackedPromise = imagePromise.finally(() => {
        delete this.imageLoadPromises[imageName];
      });

      this.imageLoadPromises[imageName] = trackedPromise;

      return trackedPromise;
    },

    async handleThemeToggle() {
      const targetImageName = this.otherMapImageName;

      if (this.loadedImages[targetImageName]) {
        this.$emit("christmas-theme-change", !this.isChristmasMap);
        return;
      }

      this.loading = true;

      const loaded = await this.preloadImage(targetImageName);

      this.loading = false;

      if (!loaded) {
        console.error(`Failed to load map: ${targetImageName}`);
        return;
      }

      this.$emit("christmas-theme-change", !this.isChristmasMap);
    },
  },
};
</script>

<style scoped>
.dragonland-screen {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  color: #494256;
}

.screen-content {
  position: relative;
  flex: 1;
  width: 100%;
  min-width: 0;
  min-height: 0;
}

.lesson-panel {
  position: absolute;
  z-index: 20;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);

  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;

  width: min(320px, calc(100% - 32px));
  padding: 10px 12px 10px 18px;

  border: 1px solid rgb(238 224 240 / 90%);
  border-radius: 16px;
  background: rgb(255 255 255 / 95%);
  box-shadow: 0 4px 16px rgb(65 46 85 / 22%);

  backdrop-filter: blur(8px);
}

.lesson-panel-title {
  min-width: 0;
  flex: 1;
  margin: 0;
  color: #57496c;
  font-size: 0.95rem;
  font-weight: 800;
  white-space: normal;
  overflow-wrap: anywhere;
}

.start-button {
  flex-shrink: 0;
  padding: 9px 17px;
  border: 0;
  border-radius: 22px;
  background: #9383b5;
  color: white;
  font-family: inherit;
  font-size: 0.85rem;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}

.start-button:hover {
  background: #7f6fa2;
  transform: translateY(-1px);
}

.start-button:focus-visible {
  outline: 3px solid #70538f;
  outline-offset: 3px;
}

@media (max-width: 480px) {
  .lesson-panel {
    bottom: 12px;
    width: min(290px, calc(100% - 120px));
    padding: 9px 10px 9px 14px;
    gap: 10px;
  }

  .lesson-panel-title {
    font-size: 0.85rem;
  }

  .start-button {
    padding: 8px 13px;
    font-size: 0.8rem;
  }
}
</style>
