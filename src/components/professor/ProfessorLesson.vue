<template>
  <section class="professor-lesson">
    <div
      v-if="error"
      class="lesson-error"
      role="alert"
    >
      {{ error }}
    </div>

    <template v-else>
      <div
        v-if="aiStatus === 'loading'"
        class="ai-status"
        role="status"
        aria-live="polite"
      >
        <span
          class="thinking-spinner"
          aria-hidden="true"
        />
        <span>Professor Puff is thinking...</span>
      </div>

      <p
        v-else-if="aiStatus === 'fallback'"
        class="ai-fallback"
        role="status"
      >
        Dragon AI explanations aren't available right now. Professor Puff will
        use the classroom notes instead.
      </p>

      <div class="lesson-content">
        <ProfessorBoard
          :fen="currentFen"
          :orientation="orientation"
        />

        <ProfessorExplanation
          :puzzle="puzzle"
          :current-step="currentStep"
          :total-steps="moves.length"
          :current-move="currentMove"
          :is-complete="isComplete"
          :ai-lesson="aiLesson"
          :lesson-introduction="lessonIntroduction"
        />

        <ProfessorControls
          :current-step="currentStep"
          :total-steps="moves.length"
          :is-complete="isComplete"
          @previous="previousMove"
          @next="nextMove"
          @restart="restart"
        />
      </div>
    </template>
  </section>
</template>

<script>
import { Chess } from "chess.js";

import ProfessorBoard from "./ProfessorBoard.vue";
import ProfessorExplanation from "./ProfessorExplanation.vue";
import ProfessorControls from "./ProfessorControls.vue";
import { generateProfessorLesson } from "../../services/professorAiService.js";

export default {
  name: "ProfessorLesson",

  components: {
    ProfessorBoard,
    ProfessorExplanation,
    ProfessorControls,
  },

  props: {
    puzzle: {
      type: Object,
      required: true,
    },
    showExitButton: {
      type: Boolean,
      default: true,
    },
    primaryTheme: {
      type: String,
      required: true,
    },
    lessonIntroduction: {
      type: String,
      required: true,
    },
  },

  emits: ["exit", "start-puzzles", "solution-viewed"],

  data() {
    return {
      currentStep: 0,
      positions: [],
      moves: [],
      error: null,
      aiLesson: null,
      aiStatus: "loading",
      aiRequestController: null,
    };
  },

  computed: {
    currentFen() {
      return this.positions[this.currentStep] ?? this.puzzle.fen;
    },

    orientation() {
      return this.puzzle.fen.split(" ")[1] === "b" ? "black" : "white";
    },

    currentMove() {
      return this.moves[this.currentStep - 1] ?? null;
    },

    isComplete() {
      return this.currentStep >= this.moves.length;
    },
  },

  watch: {
    puzzle() {
      this.prepareLesson();
      this.requestAiLesson();
    },

    primaryTheme() {
      this.requestAiLesson();
    },
  },

  created() {
    this.prepareLesson();
  },

  mounted() {
    this.requestAiLesson();
  },

  beforeUnmount() {
    this.aiRequestController?.abort();
  },

  methods: {
    prepareLesson() {
      this.currentStep = 0;
      this.positions = [];
      this.moves = [];
      this.error = null;
      this.aiLesson = null;

      if (
        !this.puzzle ||
        typeof this.puzzle.fen !== "string" ||
        !Array.isArray(this.puzzle.solution) ||
        this.puzzle.solution.length === 0
      ) {
        this.error = "This puzzle does not contain a playable solution.";
        return;
      }

      try {
        const chess = new Chess(this.puzzle.fen);
        this.positions.push(chess.fen());

        this.puzzle.solution.forEach((uci, index) => {
          if (typeof uci !== "string" || uci.length < 4) {
            throw new Error(`Invalid solution move at step ${index + 1}.`);
          }

          const move = chess.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length === 5 ? uci[4] : undefined,
          });

          if (!move) {
            throw new Error(
              `The solution contains an illegal move at step ${index + 1}.`
            );
          }

          this.moves.push({
            uci,
            san: move.san,
            from: move.from,
            to: move.to,
            color: move.color,
            moveNumber: Math.floor(index / 2) + 1,
            isPlayerMove: index % 2 === 0,
          });

          this.positions.push(chess.fen());
        });
      } catch (error) {
        this.positions = [];
        this.moves = [];
        this.error = error.message || "Unable to prepare this puzzle solution.";
      }
    },

    async requestAiLesson() {
      this.aiRequestController?.abort();
      this.aiLesson = null;

      if (this.error) {
        this.aiStatus = "fallback";
        return;
      }

      this.aiStatus = "loading";
      this.aiRequestController = new AbortController();
      const controller = this.aiRequestController;
      const requestedPuzzle = this.puzzle;
      const requestedTheme = this.primaryTheme;

      await this.$nextTick();

      try {
        const lesson = await generateProfessorLesson(
          requestedPuzzle,
          requestedTheme,
          controller.signal
        );

        if (
          controller.signal.aborted ||
          requestedPuzzle !== this.puzzle ||
          requestedTheme !== this.primaryTheme
        ) {
          return;
        }

        this.aiLesson = lesson;
        this.aiStatus = "ready";
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        console.warn("Professor AI lesson unavailable:", error);
        this.aiLesson = null;
        this.aiStatus = "fallback";
      }
    },

    previousMove() {
      if (this.currentStep > 0) {
        this.currentStep -= 1;
      }
    },

    nextMove() {
      if (this.currentStep < this.moves.length) {
        this.currentStep += 1;
        this.$emit("solution-viewed");
      }
    },

    restart() {
      this.currentStep = 0;
    },
  },
};
</script>

<style scoped>
.professor-lesson {
  width: 100%;
  max-width: 920px;
  margin: 0 auto;
  color: #494256;
}

.lesson-content {
  display: grid;
  grid-template-columns: minmax(280px, 1fr) minmax(260px, 0.9fr);
  align-items: start;
  gap: 20px;
}

.lesson-error {
  padding: 14px;
  border-radius: 12px;
  background: #fff0ef;
  color: #a33b35;
}

.ai-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 0 0 16px;
  color: #70568e;
  font-size: 0.9rem;
  font-weight: 700;
  text-align: center;
}

.thinking-spinner {
  width: 17px;
  height: 17px;
  border: 2px solid #e5dcef;
  border-top-color: #8c76ad;
  border-radius: 50%;
  animation: professor-spin 0.8s linear infinite;
}

.ai-fallback {
  margin: 0 0 14px;
  color: #81788b;
  font-size: 0.82rem;
  text-align: center;
}

@keyframes professor-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 680px) {
  .lesson-content {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
}
</style>
