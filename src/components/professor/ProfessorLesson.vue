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
      <div class="lesson-content">
        <ProfessorBoard
          :key="puzzleKey"
          :fen="currentFen"
          :pre-move-fen="openingPreMoveFen"
          :initial-move="openingInitialMove"
          :orientation="orientation"
          @opening-started="handleOpeningStarted"
        />

        <ProfessorExplanation
          :puzzle="puzzle"
          :current-step="currentStep"
          :total-steps="moves.length"
          :current-move="currentMove"
          :is-complete="isComplete"
          :ai-lesson="aiLesson"
          :lesson-introduction="lessonIntroduction"
          :primary-theme="primaryTheme"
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
import { analyzeSolutionTactics } from "../../services/tacticalAnalyzer.js";
import { generateProfessorLesson } from "../../services/professorAiService.js";

export default {
  name: "ProfessorLesson",

  components: {
    ProfessorBoard,
    ProfessorExplanation,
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
      openingPlayed: false,
    };
  },

  computed: {
    currentFen() {
      return this.positions[this.currentStep] ?? this.puzzle.fen;
    },

    puzzleKey() {
      return (
        this.puzzle.id ??
        `${this.puzzle.fen}|${this.puzzle.initialMove ?? ""}|${
          Array.isArray(this.puzzle.solution)
            ? this.puzzle.solution.join(" ")
            : ""
        }`
      );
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

    openingPreMoveFen() {
      return this.openingPlayed ? null : this.puzzle.preMoveFen ?? null;
    },

    openingInitialMove() {
      return this.openingPlayed ? null : this.puzzle.initialMove ?? null;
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
    handleOpeningStarted() {
      this.openingPlayed = true;
    },

    prepareLesson() {
      this.currentStep = 0;
      this.positions = [];
      this.moves = [];
      this.error = null;
      this.aiLesson = null;
      this.openingPlayed = false;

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

          const previousFen = chess.fen();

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

          const resultingFen = chess.fen();

          this.moves.push({
            uci,
            san: move.san,
            from: move.from,
            to: move.to,
            color: move.color,
            piece: move.piece,
            captured: move.captured ?? null,
            promotion: move.promotion ?? null,
            isCapture: Boolean(move.captured),
            isCheck: chess.isCheck(),
            isCheckmate: chess.isCheckmate(),
            previousFen,
            resultingFen,
            moveNumber: Math.floor(index / 2) + 1,
            isPlayerMove: index % 2 === 0,
          });

          this.positions.push(resultingFen);
        });

        this.moves = analyzeSolutionTactics(this.moves);
      } catch (error) {
        console.error("Professor lesson preparation failed:", error);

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
          this.moves,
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
  max-width: 560px;
  margin: 0 auto;
  color: #494256;
}

.lesson-content {
  display: flex;
  flex-direction: column;
  align-items: start;
  gap: 10px;
}

.lesson-error {
  padding: 14px;
  border-radius: 12px;
  background: #fff0ef;
  color: #a33b35;
}

@media (max-width: 680px) {
  .lesson-content {
    gap: 8px;
  }
}

@media (max-width: 680px) and (max-height: 700px) {
  .lesson-content {
    gap: 5px;
  }
}
</style>
