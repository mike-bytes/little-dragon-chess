<template>
  <div class="map-container">
    <div class="map-viewport">
      <div
        ref="mapScroll"
        class="map-scroll"
        :class="{
          dragging: isDragging,
          'has-more-left': canScrollLeft,
          'has-more-right': canScrollRight,
        }"
        @mousedown="startMapDrag"
        @mousemove="dragMap"
        @mouseup="stopMapDrag"
        @mouseleave="stopMapDrag"
        @wheel="stopAutoScroll"
        @touchstart="stopAutoScroll"
        @pointerdown="stopAutoScroll"
        @scroll="updateScrollArrows"
      >
        <section
          class="map"
          :style="{ backgroundImage: `url(${mapImageUrl})` }"
        >
          <div class="map-overlay" />

          <div
            v-if="isChristmasMap"
            class="snowfall"
            aria-hidden="true"
          >
            <span
              v-for="flake in snowflakes"
              :key="flake.id"
              class="snowflake"
              :style="{
                left: flake.left,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
                fontSize: flake.size,
                opacity: flake.opacity,
                '--drift': flake.drift,
              }"
            >❄</span>
          </div>

          <button
            type="button"
            class="map-theme-toggle"
            :aria-pressed="isChristmasMap"
            @click="
              scrollMap(1);
              $emit('theme-toggle');
            "
          >
            <span>{{ isChristmasMap ? "🌿" : "🎄" }}</span>
            {{ isChristmasMap ? "Classic" : "Christmas" }}
          </button>

          <div class="marker-layer">
            <button
              v-for="(lesson, index) in lessons"
              :key="lesson.id"
              class="lesson-marker"
              :class="{
                completed: lesson.completed,
                current: lesson.id === selectedId,
                next:
                  lesson.unlocked &&
                  !lesson.completed &&
                  lesson.id !== selectedId,
                locked: !lesson.unlocked,
              }"
              :style="markerPositions[index]"
              :disabled="!lesson.unlocked"
              :aria-label="`${lesson.title}, ${
                lesson.completed
                  ? 'completed'
                  : !lesson.unlocked
                    ? 'locked'
                    : 'available'
              }`"
              @click="selectLesson(lesson.id)"
            >
              <span class="marker-icon">
                <template v-if="lesson.completed">✓</template>
                <template v-else-if="!lesson.unlocked">🔒</template>
                <template v-else>{{
                  chessPieces[index % chessPieces.length]
                }}</template>
              </span>

              <span class="marker-title">{{ lesson.title }}</span>
            </button>
          </div>
        </section>
      </div>

      <button
        v-if="canScrollLeft"
        type="button"
        class="map-scroll-arrow map-scroll-arrow-left"
        aria-label="Scroll map left"
        @click="scrollMap(-1)"
      >
        ‹
      </button>

      <button
        v-if="canScrollRight"
        type="button"
        class="map-scroll-arrow map-scroll-arrow-right"
        aria-label="Scroll map right"
        @click="scrollMap(1)"
      >
        ›
      </button>
    </div>
  </div>
</template>

<script>
import {
  DRAGONLAND_CHESS_PIECES,
  DRAGONLAND_MARKER_POSITIONS,
  DRAGONLAND_SNOWFLAKES,
  DRAGONLAND_SCROLL_DURATION,
} from "@/constants/dragonland";

export default {
  name: "DragonlandMap",

  props: {
    lessons: {
      type: Array,
      required: true,
    },
    selectedId: {
      type: String,
      default: null,
    },
    isChristmasMap: {
      type: Boolean,
      default: false,
    },
    mapImageUrl: {
      type: String,
      required: true,
    },
  },

  emits: ["select-lesson", "theme-toggle"],

  data() {
    return {
      isDragging: false,
      dragStartX: 0,
      scrollStartLeft: 0,
      scrollAnimationFrame: null,
      canScrollLeft: false,
      canScrollRight: false,
      chessPieces: DRAGONLAND_CHESS_PIECES,
      markerPositions: DRAGONLAND_MARKER_POSITIONS,
      snowflakes: DRAGONLAND_SNOWFLAKES,
    };
  },

  watch: {
    selectedId(lessonId) {
      if (lessonId) {
        this.$nextTick(() => {
          this.scrollToLesson(lessonId);
        });
      }
    },
  },

  mounted() {
    window.addEventListener("resize", this.updateScrollArrows);

    this.$nextTick(() => {
      this.updateScrollArrows();
    });
  },

  beforeUnmount() {
    window.removeEventListener("resize", this.updateScrollArrows);
    this.stopAutoScroll();
  },

  methods: {
    selectLesson(lessonId) {
      this.$emit("select-lesson", lessonId);
    },

    updateScrollArrows() {
      const container = this.$refs.mapScroll;
      if (!container) return;

      const maxScrollLeft = Math.max(
        0,
        container.scrollWidth - container.clientWidth
      );

      this.canScrollLeft = container.scrollLeft > 2;
      // Make scroll arrow disappear sooner so it doesn't cover Christmas toggle button.
      this.canScrollRight = container.scrollLeft < maxScrollLeft - 65;
    },

    scrollMap(direction) {
      const container = this.$refs.mapScroll;
      if (!container) return;

      this.stopAutoScroll();

      container.scrollBy({
        left: direction * container.clientWidth * 0.7,
        behavior: "smooth",
      });
    },

    scrollToLesson(lessonId) {
      const scrollContainer = this.$refs.mapScroll;
      const lessonIndex = this.lessons.findIndex(
        (lesson) => lesson.id === lessonId
      );

      if (!scrollContainer || lessonIndex === -1) return;

      const marker =
        scrollContainer.querySelectorAll(".lesson-marker")[lessonIndex];

      if (!marker) return;

      const containerRect = scrollContainer.getBoundingClientRect();
      const markerRect = marker.getBoundingClientRect();

      const markerCenter =
        markerRect.left -
        containerRect.left +
        scrollContainer.scrollLeft +
        markerRect.width / 2;

      const targetScrollLeft = markerCenter - scrollContainer.clientWidth / 2;

      const maxScrollLeft =
        scrollContainer.scrollWidth - scrollContainer.clientWidth;

      const destination = Math.max(
        0,
        Math.min(targetScrollLeft, maxScrollLeft)
      );

      if (this.scrollAnimationFrame !== null) {
        cancelAnimationFrame(this.scrollAnimationFrame);
      }

      const startPosition = scrollContainer.scrollLeft;
      const distance = destination - startPosition;
      const duration = DRAGONLAND_SCROLL_DURATION;
      let startTime = null;

      const animateScroll = (timestamp) => {
        if (startTime === null) {
          startTime = timestamp;
        }

        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / duration, 1);

        const easedProgress =
          progress < 0.5
            ? 4 * progress * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 3) / 2;

        scrollContainer.scrollLeft = startPosition + distance * easedProgress;

        if (progress < 1) {
          this.scrollAnimationFrame = requestAnimationFrame(animateScroll);
        } else {
          this.scrollAnimationFrame = null;
          this.updateScrollArrows();
        }
      };

      this.scrollAnimationFrame = requestAnimationFrame(animateScroll);
    },

    startMapDrag(event) {
      if (event.button !== 0) return;

      if (
        event.target.closest(".lesson-marker") ||
        event.target.closest(".map-theme-toggle")
      ) {
        return;
      }

      const scrollContainer = this.$refs.mapScroll;
      if (!scrollContainer) return;

      this.isDragging = true;
      this.dragStartX = event.clientX;
      this.scrollStartLeft = scrollContainer.scrollLeft;

      event.preventDefault();
    },

    dragMap(event) {
      if (!this.isDragging) return;

      const scrollContainer = this.$refs.mapScroll;
      if (!scrollContainer) return;

      const distance = event.clientX - this.dragStartX;
      scrollContainer.scrollLeft = this.scrollStartLeft - distance;
    },

    stopMapDrag() {
      this.isDragging = false;
    },

    stopAutoScroll() {
      if (this.scrollAnimationFrame !== null) {
        cancelAnimationFrame(this.scrollAnimationFrame);
        this.scrollAnimationFrame = null;
      }
    },
  },
};
</script>

<style scoped>
.map-container {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.map-viewport {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.map-scroll {
  display: flex;
  align-items: center;
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  border-radius: 22px;
  transition: border-radius 0.2s ease;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x;
  cursor: grab;
  user-select: none;
}

.map-scroll.dragging {
  cursor: grabbing;
}

.map-scroll.has-more-left {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}

.map-scroll.has-more-right {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.map {
  position: relative;
  isolation: isolate;
  flex: 0 0 auto;
  height: 100%;
  width: auto;
  aspect-ratio: 3 / 2;
  box-sizing: border-box;
  border: 3px solid #d9c9e9;
  border-radius: 22px;
  margin: 0 auto;
  background-size: 100% 100%;
  background-repeat: no-repeat;
  background-position: center;
  overflow: hidden;
}

.map-overlay {
  position: absolute;
  z-index: -1;
  inset: 0;
  background: rgb(250 247 252 / 8%);
  pointer-events: none;
}

.map-theme-toggle {
  position: absolute;
  z-index: 5;
  right: 16px;
  top: 16px;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 15px;
  border: 1px solid rgb(213 196 229 / 90%);
  border-radius: 22px;
  background: rgb(255 255 255 / 94%);
  color: #57496c;
  font-family: inherit;
  font-size: 0.82rem;
  font-weight: 800;
  box-shadow: 0 3px 10px rgb(65 46 85 / 20%);
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease;
  user-select: none;
}

.map-theme-toggle:hover {
  transform: translateY(-2px);
  background: #fff;
}

.map-theme-toggle:active {
  transform: translateY(0);
}

.map-theme-toggle:focus-visible {
  outline: 3px solid #70538f;
  outline-offset: 3px;
}

.marker-layer {
  position: absolute;
  inset: 0;
}

.lesson-marker {
  position: absolute;
  z-index: 1;
  transform: translate(-50%, -50%);
  width: 44px;
  height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: #57496c;
  font-family: inherit;
  cursor: pointer;
  transition: transform 0.2s ease;
}

.lesson-marker:not(:disabled):hover {
  z-index: 3;
  transform: translate(-50%, -50%) scale(1.12);
}

.lesson-marker:focus-visible {
  outline: 3px solid #70538f;
  outline-offset: 3px;
}

.marker-icon {
  position: relative;
  overflow: hidden;
  width: 38px;
  height: 32px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgb(112 75 155 / 18%);
  border-radius: 50%;
  background: #e2d1f3;
  color: #705092;
  font-size: 1.35rem;
  font-weight: 900;
  text-shadow: 0 1px 1px rgb(255 255 255 / 40%);
  box-shadow: inset 0 -3px 4px rgb(112 75 155 / 18%), 0 6px 0 #9878bc,
    0 8px 9px rgb(65 46 85 / 22%);
}

.marker-icon::before {
  content: "";
  position: absolute;
  top: 3px;
  left: 6px;
  width: 20px;
  height: 6px;
  border-radius: 50%;
  background: rgb(255 255 255 / 25%);
  filter: blur(2px);
  pointer-events: none;
}

.lesson-marker.completed .marker-icon {
  border-color: rgb(74 132 64 / 20%);
  background: #d1e8c7;
  color: #4d8744;
  box-shadow: 0 6px 0 #77a36c, 0 8px 9px rgb(65 85 46 / 20%);
}

.lesson-marker.current {
  z-index: 2;
}

.lesson-marker.current .marker-icon {
  width: 44px;
  height: 37px;
  border-color: rgb(255 255 255 / 60%);
  background: #48a99b;
  color: #ffffff;
  font-size: 1.5rem;
  animation: current-marker-glow 1.8s ease-in-out infinite;
}

@keyframes current-marker-glow {
  0%,
  100% {
    box-shadow: 0 7px 0 #28776e, 0 0 0 4px rgb(72 169 155 / 30%),
      0 0 12px 6px rgb(72 169 155 / 45%);
  }

  50% {
    box-shadow: 0 7px 0 #28776e, 0 0 0 6px rgb(100 210 190 / 45%),
      0 0 20px 10px rgb(72 169 155 / 65%);
  }
}

.lesson-marker.locked .marker-icon {
  border-color: rgb(65 58 75 / 30%);
  background: #77717f;
  color: #ffffff;
  box-shadow: 0 6px 0 #514b59, 0 8px 9px rgb(45 38 55 / 25%);
}

.lesson-marker:active:not(:disabled) .marker-icon {
  transform: translateY(4px);
  box-shadow: 0 2px 0 #9878bc, 0 3px 4px rgb(65 46 85 / 18%);
}

.marker-title {
  position: absolute;
  top: calc(100% + 2px);
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: 96px;
  padding: 3px 6px;
  border: 1px solid rgb(213 196 229 / 85%);
  border-radius: 7px;
  background: rgb(255 255 255 / 95%);
  color: #57496c;
  font-size: 0.6rem;
  font-weight: 800;
  line-height: 1.15;
  text-align: center;
  overflow-wrap: anywhere;
  box-shadow: 0 1px 4px rgb(65 46 85 / 10%);
}

.lesson-marker.completed .marker-title {
  border-color: #b6d0aa;
  background: #f1f8ed;
}

.lesson-marker.current .marker-title {
  border-color: #b49bd0;
  background: #f5eaff;
  color: #70538f;
}

.lesson-marker.next .marker-icon {
  border-color: rgb(255 255 255 / 35%);
  background: #79aaa2;
  color: #ffffff;
  box-shadow: 0 6px 0 #527f79, 0 8px 9px rgb(45 75 70 / 20%);
}

.lesson-marker.locked .marker-title {
  border-color: #d5cddc;
  background: #eeeaf2;
  color: #81768c;
}

.map-scroll-arrow {
  position: absolute;
  z-index: 10;
  top: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid rgb(213 196 229 / 90%);
  border-radius: 50%;
  background: rgb(255 255 255 / 94%);
  color: #70538f;
  font-family: inherit;
  font-size: 2rem;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 3px 10px rgb(65 46 85 / 20%);
  transition: background 0.2s ease, transform 0.2s ease;
}

.map-scroll-arrow:hover {
  background: #eee6f7;
  transform: scale(1.1);
}

.map-scroll-arrow:focus-visible {
  outline: 3px solid #70538f;
  outline-offset: 3px;
}

.map-scroll-arrow-left {
  left: 16px;
}

.map-scroll-arrow-right {
  right: 16px;
}

.snowfall {
  position: absolute;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
}

.snowflake {
  position: absolute;
  top: -20px;
  color: #ffffff;
  text-shadow: 0 0 6px rgb(255 255 255 / 95%);
  pointer-events: none;
  animation-name: snow-fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform;
}

@keyframes snow-fall {
  0% {
    top: -20px;
    transform: translateX(0) rotate(0deg);
  }

  100% {
    top: 100%;
    transform: translateX(var(--drift)) rotate(360deg);
  }
}

@media (max-width: 650px) {
  .map-scroll {
    border-radius: 15px;
  }

  .map-scroll.has-more-left {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  .map-scroll.has-more-right {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }

  .map {
    border-radius: 15px;
  }

  .map-theme-toggle {
    right: 12px;
    top: 12px;
    padding: 9px 12px;
    font-size: 0.76rem;
  }

  .map-scroll-arrow {
    bottom: 12px;
    width: 38px;
    height: 38px;
    font-size: 1.7rem;
  }

  .map-scroll-arrow-left {
    left: 10px;
  }

  .map-scroll-arrow-right {
    right: 10px;
  }
}

@media (max-height: 500px) and (orientation: landscape) {
  .map-scroll {
    border-radius: 0;
  }

  .map {
    border-radius: 0;
  }

  .map-theme-toggle {
    top: 8px;
    right: 8px;
    padding: 7px 10px;
    font-size: 0.7rem;
  }

  .map-scroll-arrow {
    display: none;
  }
}
</style>
