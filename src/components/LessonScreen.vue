<template>
  <section class="lesson-screen">
    <LessonCard
      width="100%"
      max-width="560px"
      margin="0 auto"
      padding="12px 15px"
      border-radius="16px"
      background="#fff"
      border="1px solid #eee7f3"
      shadow="0 3px 12px rgb(91 72 117 / 6%)"
    >
      <template #default>
        <h2>{{ lesson.title }} ✨</h2>
        <p class="lesson-description">
          {{ lesson.description }}
        </p>
      </template>
    </LessonCard>

    <ImageLoading
      v-if="loadingTeacherIntro"
      message="Professor Puff is getting ready..."
    />

    <section
      v-else-if="showTeacherIntro"
      class="teacher-introduction"
    >
      <div class="teacher-area">
        <div class="teacher-character">
          <img
            class="teacher-avatar"
            :src="TEACHER_GREETING"
            alt="Professor Puff"
          >
          <span class="teacher-name">Professor Puff</span>
        </div>

        <SpeechBubble
          class="teacher-speech"
          background="#edf4e9"
          color="#58764f"
          outline="#8faf8b"
          placement="left"
          paragraph-gap="12px"
        >
          <p>
            Hello, young chess adventurer! I'm Professor Puff, your chess
            teacher.
          </p>

          <p>Let's explore clever moves and solve tricky puzzles together!</p>

          <p>Ready to begin? Let the magic start!</p>
        </SpeechBubble>
      </div>

      <div class="introduction-footer">
        <button
          class="button button-primary"
          @click="beginLesson"
        >
          Let's begin! →
        </button>
      </div>
    </section>

    <GuidedExample
      v-else-if="example"
      :example="example"
    >
      <template #footer-action>
        <button
          class="button button-primary"
          @click="$emit('start')"
        >
          Puzzles →
        </button>
      </template>
    </GuidedExample>

    <section
      v-else
      class="lesson-footer"
    >
      <button
        class="button button-primary"
        @click="$emit('start')"
      >
        Puzzles →
      </button>
    </section>
  </section>
</template>

<script>
import GuidedExample from './GuidedExample.vue';
import LessonCard from './LessonCard.vue';
import ImageLoading from './ImageLoading.vue';
import SpeechBubble from './SpeechBubble.vue';

import { TEACHER_INTRO_KEY, TEACHER_GREETING } from '@/constants/teacher.js';

export default {
  name: 'LessonScreen',

  components: {
    GuidedExample,
    LessonCard,
    ImageLoading,
    SpeechBubble,
  },

  props: {
    lesson: {
      type: Object,
      required: true,
    },
    example: {
      type: Object,
      default: null,
    },
    progress: {
      type: Object,
      required: true,
    },
  },

  emits: ['start'],

  data() {
    return {
      showTeacherIntro: false,
      loadingTeacherIntro: false,
      teacherIntroLoadId: 0,
      TEACHER_GREETING,
    };
  },

  watch: {
    lesson() {
      this.checkTeacherIntroduction();
    },
  },

  mounted() {
    this.checkTeacherIntroduction();
  },

  beforeUnmount() {
    // Invalidate any image-loading callback still pending.
    this.teacherIntroLoadId += 1;
  },

  methods: {
    checkTeacherIntroduction() {
      // Invalidate any previous image-loading attempt.
      this.teacherIntroLoadId += 1;
      const loadId = this.teacherIntroLoadId;

      this.loadingTeacherIntro = false;
      this.showTeacherIntro = false;

      const isFirstLesson = this.lesson.id === 'mate-in-1';

      if (!isFirstLesson) {
        return;
      }

      const hasSeenIntroduction =
        localStorage.getItem(TEACHER_INTRO_KEY) === 'true';

      if (hasSeenIntroduction) {
        return;
      }

      this.loadingTeacherIntro = true;

      const image = new Image();

      const finishLoading = () => {
        // Ignore callbacks from an outdated lesson or component.
        if (loadId !== this.teacherIntroLoadId) {
          return;
        }

        this.loadingTeacherIntro = false;
        this.showTeacherIntro = true;
      };

      image.onload = finishLoading;
      image.onerror = finishLoading;
      image.src = TEACHER_GREETING;

      // Handle images already available in the browser cache.
      if (image.complete) {
        finishLoading();
      }
    },

    beginLesson() {
      localStorage.setItem(TEACHER_INTRO_KEY, 'true');
      this.showTeacherIntro = false;
    },
  },
};
</script>

<style scoped>
.lesson-screen {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.lesson-screen :deep(.lesson-card) {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  background: #fff;
  border: 1px solid #eee7f3;
  border-radius: 16px;
  padding: 12px 15px;
  box-shadow: 0 3px 12px rgb(91 72 117 / 6%);
}

.lesson-screen :deep(.lesson-card h2) {
  margin: 0;
  font-size: 1rem;
}

.lesson-description {
  margin: 4px 0 0;
  color: #81788b;
  font-size: 0.85rem;
}

.lesson-screen :deep(.image-loading) {
  min-height: 300px;
  border-radius: 16px;
}

.teacher-introduction {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 16px;
  box-sizing: border-box;
  border-radius: 16px;
  background: #fffafc;
  color: #51465f;
}

.teacher-area {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
}

.teacher-character {
  flex: 0 0 360px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.teacher-avatar {
  display: block;
  width: 360px;
  height: 360px;
  object-fit: contain;
}

.teacher-name {
  color: #8063a6;
  font-size: 0.85rem;
  font-weight: 800;
  text-align: center;
  white-space: nowrap;
}

.teacher-speech {
  flex: 1;
  min-width: 0;
  padding: 12px 16px;
}

.teacher-speech :deep(p) {
  font-size: 0.85rem;
}

.introduction-footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.lesson-footer {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  display: flex;
  justify-content: flex-end;
  margin-top: 0;
}

.button {
  padding: 9px 18px;
  border: none;
  border-radius: 20px;
  font-family: inherit;
  font-size: 0.85rem;
  font-weight: 800;
  cursor: pointer;
  transition:
    background 0.2s ease,
    transform 0.2s ease;
}

.button:active {
  transform: scale(0.98);
}

.button-primary {
  background: #9383b5;
  color: white;
}

.button-primary:hover {
  background: #7f6fa2;
}

@media (max-width: 480px) {
  .lesson-screen :deep(.lesson-card) {
    padding: 10px 11px;
    border-radius: 14px;
  }

  .lesson-description {
    font-size: 0.72rem;
  }

  .lesson-screen :deep(.image-loading) {
    min-height: 250px;
  }

  .teacher-introduction {
    padding: 12px;
  }

  .teacher-area {
    flex-direction: column;
    gap: 12px;
  }

  .teacher-character {
    flex: 0 0 auto;
  }

  .teacher-avatar {
    width: 240px;
    height: 240px;
  }

  .teacher-name {
    font-size: 0.85rem;
  }

  .teacher-speech {
    width: 100%;
    padding: 9px 11px;
  }

  .teacher-speech :deep(.speech-bubble-content p) {
    font-size: 0.78rem;
  }

  .button {
    padding: 8px 12px;
    font-size: 0.78rem;
  }
}
</style>
