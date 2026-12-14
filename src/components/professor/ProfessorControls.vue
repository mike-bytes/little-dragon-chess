<template>
  <nav
    class="professor-controls"
    aria-label="Solution navigation"
  >
    <button
      type="button"
      class="icon-button secondary"
      :disabled="currentStep === 0"
      aria-label="Previous move"
      title="Previous move"
      @click="$emit('previous')"
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M15 18l-6-6 6-6" />
      </svg>
    </button>

    <span class="step-count">{{ currentStep }} / {{ totalSteps }}</span>

    <button
      v-if="!isComplete"
      type="button"
      class="icon-button primary"
      aria-label="Next move"
      title="Next move"
      @click="$emit('next')"
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M9 18l6-6-6-6" />
      </svg>
    </button>

    <button
      v-else
      type="button"
      class="icon-button primary"
      aria-label="Replay lesson"
      title="Replay lesson"
      @click="$emit('restart')"
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
      </svg>
    </button>
  </nav>
</template>

<script>
export default {
  name: "ProfessorControls",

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

  emits: ["previous", "next", "restart"],
};
</script>

<style scoped>
.professor-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 2px;
}

.icon-button {
  display: inline-flex;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  transition: background-color 0.2s ease, opacity 0.2s ease, transform 0.2s ease;
}

.icon-button:focus-visible {
  outline: 3px solid #91ad82;
  outline-offset: 3px;
}

.icon-button:active:not(:disabled) {
  transform: scale(0.94);
}

.icon-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.icon-button.primary {
  background: #9383b5;
  color: #fff;
}

.icon-button.primary:hover:not(:disabled) {
  background: #7f6fa2;
}

.icon-button.secondary {
  background: #eee9f4;
  color: #625477;
}

.icon-button.secondary:hover:not(:disabled) {
  background: #e2dbea;
}

.step-count {
  min-width: 52px;
  color: #81788b;
  font-size: 0.82rem;
  font-weight: 800;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 680px) {
  .professor-controls {
    gap: 8px;
    margin-top: 4px;
  }

  .icon-button {
    width: 32px;
    height: 32px;
    flex-basis: 32px;
  }

  .icon-button svg {
    width: 17px;
    height: 17px;
  }

  .step-count {
    min-width: 42px;
    font-size: 0.72rem;
  }
}
</style>
