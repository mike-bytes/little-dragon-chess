<template>
  <section class="professor-lesson">
    <div
      v-if="error"
      class="lesson-error"
      role="alert"
    >
      {{ error }}
    </div>

    <div
      v-else
      class="lesson-content"
    >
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
  </section>
</template>

<script>
import { Chess } from "chess.js";

import ProfessorBoard from "./ProfessorBoard.vue";
import ProfessorExplanation from "./ProfessorExplanation.vue";
import ProfessorControls from "./ProfessorControls.vue";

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
  },

  emits: ["exit", "start-puzzles", "solution-viewed"],

  data() {
    return {
      currentStep: 0,
      positions: [],
      moves: [],
      error: null,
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
    puzzle: {
      immediate: true,
      handler() {
        this.prepareLesson();
      },
    },
  },

  methods: {
    prepareLesson() {
      this.currentStep = 0;
      this.positions = [];
      this.moves = [];
      this.error = null;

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

.lesson-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}

.primary-button,
.secondary-button {
  padding: 9px 18px;
  border: 0;
  border-radius: 20px;
  font: inherit;
  font-size: 0.85rem;
  font-weight: 800;
  cursor: pointer;
}

.primary-button {
  background: #9383b5;
  color: #fff;
}

.primary-button:hover {
  background: #7f6fa2;
}

.secondary-button {
  background: #eee9f4;
  color: #625477;
}

@media (max-width: 680px) {
  .lesson-content {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }

  .lesson-footer {
    justify-content: space-between;
  }
}
</style>
