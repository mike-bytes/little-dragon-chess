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

      <LessonCard
        v-if="selectedLesson"
        class="lesson-panel"
        width="calc(100% - 48px)"
        max-width="400px"
        min-height="60px"
        margin="16px auto 20px"
        padding="8px 14px"
        border-radius="18px"
        background="rgb(255 255 255 / 94%)"
        border="1px solid rgb(238 224 240 / 90%)"
        shadow="0 3px 12px rgb(65 46 85 / 20%)"
        layout="grid"
        grid-template-columns="minmax(0, 1fr) auto"
        align-items="center"
        column-gap="12px"
        content-display="contents"
      >
        <template #default>
          <div class="lesson-panel-content">
            <span class="panel-icon">
              {{
                chessPieces[
                  lessons.indexOf(selectedLesson) % chessPieces.length
                ]
              }}
            </span>

            <div class="panel-details">
              <h2>{{ selectedLesson.title }}</h2>
              <p>{{ selectedLesson.description }}</p>
            </div>
          </div>

          <button
            class="start-button"
            @click="$emit('select-lesson', selectedLesson.id)"
          >
            Start →
          </button>
        </template>
      </LessonCard>
    </div>
  </main>
</template>

<script>
import {
  DRAGONLAND_CHESS_PIECES,
  DRAGONLAND_MAP_IMAGES,
} from "@/constants/dragonland";

import DragonlandMap from "./DragonlandMap.vue";
import LessonCard from "./lessons/LessonCard.vue";
import ImageLoading from "./ImageLoading.vue";

export default {
  name: "DragonlandScreen",

  components: {
    DragonlandMap,
    LessonCard,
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
      chessPieces: DRAGONLAND_CHESS_PIECES,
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
      // Preload the other map in the background after a theme change.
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

      // Preload the other map in the background after the current one is ready.
      this.preloadImage(this.otherMapImageName);
    },

    preloadImage(imageName) {
      // Return immediately if this image has already loaded successfully.
      if (this.loadedImages[imageName]) {
        return Promise.resolve(true);
      }

      // Reuse an existing request instead of loading the same image twice.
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
          // Do not mark failed images as loaded.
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

      // If the target map is already loaded, switch immediately.
      if (this.loadedImages[targetImageName]) {
        this.$emit("christmas-theme-change", !this.isChristmasMap);
        return;
      }

      // Otherwise, show loading and wait for the target map.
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
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: #494256;
}

.screen-content {
  width: 100%;
  min-width: 0;
}

.lesson-panel-content {
  grid-column: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 9px;
}

.panel-icon {
  flex-shrink: 0;
  font-size: 2rem;
}

.panel-details {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
}

.panel-details h2 {
  margin: 0 0 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.9rem;
}

.panel-details p {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: #81788b;
  font-size: 0.8rem;
  line-height: 1.25;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.start-button {
  grid-column: 2;
  flex-shrink: 0;
  padding: 12px 17px;
  border: 0;
  border-radius: 22px;
  background: #9383b5;
  color: white;
  font-family: inherit;
  font-size: 0.85rem;
  font-weight: 800;
  cursor: pointer;
}

.start-button:hover {
  background: #7f6fa2;
}

.start-button:focus-visible {
  outline: 3px solid #70538f;
  outline-offset: 3px;
}

@media (max-width: 650px) {
  .lesson-panel {
    width: calc(100% - 20px);
    margin-top: 5px;
    padding: 10px 12px;
    column-gap: 8px;
  }

  .start-button {
    padding: 10px 12px;
    font-size: 0.78rem;
  }
}

@media (max-width: 380px) {
  .lesson-panel {
    padding: 9px 10px;
  }

  .panel-details h2 {
    font-size: 0.9rem;
  }

  .panel-details p {
    font-size: 0.72rem;
  }

  .start-button {
    padding: 9px 10px;
    font-size: 0.72rem;
  }
}

/* Mobile landscape — full-screen map, preserving aspect ratio */
@media (max-height: 500px) and (orientation: landscape) {
  .dragonland-screen {
    width: 100%;
    height: 100dvh;
    gap: 0;
  }

  .lesson-panel {
    width: calc(100% - 16px);
    max-width: 480px;
    min-height: 54px;
    margin: 8px auto;
    padding: 6px 10px;
    column-gap: 8px;
  }

  .panel-icon {
    font-size: 1.5rem;
  }

  .panel-details {
    height: 40px;
  }

  .panel-details h2 {
    font-size: 0.9rem;
  }

  .panel-details p {
    font-size: 0.7rem;
  }

  .start-button {
    padding: 8px 12px;
    font-size: 0.75rem;
  }
}
</style>
