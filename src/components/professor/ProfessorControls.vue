<template>
  <nav
    class="professor-controls"
    aria-label="Solution navigation"
  >
    <button
      type="button"
      class="control-button secondary"
      :disabled="currentStep === 0"
      @click="$emit('previous')"
    >
      ← Previous
    </button>

    <span class="step-count">
      {{ currentStep }} / {{ totalSteps }}
    </span>

    <button
      v-if="!isComplete"
      type="button"
      class="control-button primary"
      @click="$emit('next')"
    >
      Next move →
    </button>
    <button
      v-else
      type="button"
      class="control-button primary"
      @click="$emit('restart')"
    >
      ↻ Replay
    </button>
  </nav>
</template>

<script>
export default {
  name: 'ProfessorControls',

  props: {
    currentStep: {
      type: Number,
      required: true,
    },
    totalSteps: {
      type: Number,
      required: true,
    },
    isComplete: {
      type: Boolean,
      default: false,
    },
  },

  emits: ['previous', 'next', 'restart'],
};
</script>

<style scoped>
.professor-controls {
  display: flex;
  grid-column: 1 / -1;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 2px;
}

.control-button {
  min-width: 112px;
  padding: 9px 16px;
  border: 0;
  border-radius: 20px;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 800;
  cursor: pointer;
}

.control-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.control-button.primary {
  background: #9383b5;
  color: #fff;
}

.control-button.primary:hover:not(:disabled) {
  background: #7f6fa2;
}

.control-button.secondary {
  background: #eee9f4;
  color: #625477;
}

.step-count {
  min-width: 48px;
  color: #81788b;
  font-size: 0.82rem;
  font-weight: 800;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 420px) {
  .professor-controls {
    gap: 7px;
  }

  .control-button {
    min-width: 0;
    padding: 9px 12px;
  }
}
</style>
