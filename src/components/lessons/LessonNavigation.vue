<template>
  <section class="lesson-navigation">
    <details>
      <summary>
        <span>Learning Path</span>
        <span class="lesson-count">{{ completedLessons }} / {{ lessons.length }} completed</span>
      </summary>

      <div class="lesson-list">
        <button
          v-for="lesson in lessons"
          :key="lesson.id"
          class="lesson-item"
          :class="{
            'is-current': lesson.id === currentLessonId,
            'is-completed': lesson.completed,
            'is-locked': !lesson.unlocked,
          }"
          :disabled="!lesson.unlocked"
          @click="$emit('select-lesson', lesson.id)"
        >
          <span class="lesson-order">{{ lesson.order }}.</span>
          <span class="lesson-title">{{ lesson.title }}</span>

          <span
            v-if="lesson.completed"
            class="lesson-status"
          >Completed</span>
          <span
            v-else-if="!lesson.unlocked"
            class="lesson-status"
          >Locked</span>
          <span
            v-else-if="lesson.id === currentLessonId"
            class="lesson-status"
          >Current</span>
          <span
            v-else
            class="lesson-status"
          >Available</span>
        </button>
      </div>
    </details>
  </section>
</template>

<script>
export default {
  name: 'LessonNavigation',

  props: {
    lessons: {
      type: Array,
      required: true,
    },
    currentLessonId: {
      type: String,
      default: null,
    },
  },

  emits: ['select-lesson'],

  computed: {
    completedLessons() {
      return this.lessons.filter((lesson) => lesson.completed).length;
    },
  },
};
</script>

<style scoped>
.lesson-navigation {
  margin: 0;
  padding: 11px 13px;
  background: #fff;
  border: 1px solid #eee7f3;
  border-radius: 14px;
  box-shadow: 0 3px 12px rgb(91 72 117 / 6%);
}

summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #494256;
  font-size: 0.85rem;
  font-weight: 800;
  cursor: pointer;
  list-style-position: inside;
}

.lesson-count {
  color: #998bad;
  font-size: 0.7rem;
  font-weight: 700;
}

.lesson-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 12px;
}

.lesson-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #eee7f3;
  border-radius: 9px;
  background: #faf7fc;
  color: #494256;
  text-align: left;
  font-family: inherit;
  font-size: 0.8rem;
  cursor: pointer;
}

.lesson-item:hover:not(:disabled) {
  background: #f1ebf8;
}

.lesson-item.is-current {
  border-color: #a99bc9;
  background: #f1ebf8;
  font-weight: 800;
}

.lesson-item.is-completed {
  border-color: #dce8d6;
  background: #f5f8f2;
}

.lesson-item.is-locked {
  color: #a9a2af;
  background: #f7f5f8;
  cursor: not-allowed;
}

.lesson-order {
  min-width: 19px;
  color: #998bad;
}

.lesson-title {
  flex: 1;
}

.lesson-status {
  color: #81788b;
  font-size: 0.68rem;
  white-space: nowrap;
}

.is-current .lesson-status {
  color: #8275a9;
}

.is-completed .lesson-status {
  color: #68845f;
}
</style>
