<template>
  <div class="puzzle-screen">
    <section
      v-if="loading"
      class="message-card loading"
    >
      <p>Finding your next puzzle... ♡</p>
    </section>

    <section
      v-else-if="error"
      class="message-card error"
    >
      <p class="error-message">
        {{ error }}
      </p>
      <button
        class="button button-primary"
        @click="$emit('retry')"
      >
        Try again
      </button>
    </section>

    <template v-else-if="puzzle">
      <div class="top-cards">
        <DragonProgress
          v-if="dragonProfile"
          :profile="dragonProfile"
          :companion-state="companionState"
          @open-profile="$emit('open-dragon-profile')"
        />
      </div>

      <section class="puzzle-card">
        <div class="puzzle-instruction">
          <p class="section-label">
            FIND THE BEST MOVE
          </p>

          <div class="puzzle-status-row">
            <div
              class="status-message"
              :class="
                moveFeedback
                  ? `feedback-${moveFeedback.type}`
                  : 'turn-instruction'
              "
            >
              {{ moveFeedback?.message || turnInstruction }}
            </div>
          </div>
        </div>

        <div class="board-container">
          <ChessBoard
            ref="chessBoardRef"
            :starting-fen="boardFen"
            :orientation="orientation"
            :pre-move-fen="preMoveFen"
            :initial-move="initialMove"
            @board-ready="handleBoardReady"
            @fen-changed="$emit('fen-changed', $event)"
            @move-made="$emit('move-made', $event)"
            @opponent-move-failed="$emit('opponent-move-failed')"
            @opponent-move-complete="$emit('opponent-move-complete')"
            @opening-complete="handleOpeningComplete"
          />
        </div>
      </section>

      <div class="bottom-action">
        <LessonCard
          v-if="lesson && completedCount < puzzlesToComplete"
          max-width="560px"
          margin="0 auto"
          padding="8px 10px"
          border-radius="14px"
          background="#fff"
          border="1px solid #eee7f3"
          shadow="none"
        >
          <div class="lesson-card-actions">
            <div class="theme-card">
              <div class="lesson-heading">
                <div class="lesson-title-group">
                  <h2>{{ lesson.title }} ✨</h2>
                </div>

                <div class="lesson-meta">
                  <span class="puzzle-count">
                    {{ completedCount }} / {{ puzzlesToComplete }}
                  </span>
                </div>
              </div>

              <div class="lesson-progress-track">
                <div
                  class="lesson-progress-fill"
                  :style="{
                    width: `${
                      puzzlesToComplete > 0
                        ? (completedCount / puzzlesToComplete) * 100
                        : 0
                    }%`,
                  }"
                />
              </div>
            </div>

            <button
              type="button"
              class="professor-button"
              @click="$emit('open-professor')"
            >
              Classroom
            </button>

            <button
              v-if="puzzleCompleted"
              type="button"
              class="button button-primary next-puzzle-button"
              @click="$emit('next-puzzle')"
            >
              Next →
            </button>
          </div>
        </LessonCard>

        <div
          v-else-if="completedCount >= puzzlesToComplete"
          class="completion-actions"
        >
          <button
            type="button"
            class="professor-button"
            @click="$emit('open-professor')"
          >
            Classroom
          </button>

          <button
            class="button button-primary dragonland-button"
            @click="$emit('back')"
          >
            ← Back to Dragonland
          </button>
        </div>
      </div>
    </template>

    <section
      v-else
      class="message-card"
    >
      <p>No puzzle loaded.</p>
      <button
        class="button button-primary"
        @click="$emit('retry')"
      >
        Load puzzle
      </button>
    </section>
  </div>
</template>

<script>
import ChessBoard from "./ChessBoard.vue";
import DragonProgress from "./DragonProgress.vue";
import LessonCard from "./lessons/LessonCard.vue";

export default {
  name: "PuzzleScreen",

  components: {
    ChessBoard,
    DragonProgress,
    LessonCard,
  },

  props: {
    lesson: {
      type: Object,
      default: null,
    },
    lessonProgress: {
      type: Object,
      default: null,
    },
    dragonProfile: {
      type: Object,
      default: null,
    },
    companionState: {
      type: String,
      default: "curious",
    },
    completedCount: {
      type: Number,
      required: true,
    },
    puzzlesToComplete: {
      type: Number,
      required: true,
    },
    targetRating: {
      type: Number,
      default: null,
    },
    loading: {
      type: Boolean,
      required: true,
    },
    error: {
      type: String,
      default: null,
    },
    puzzle: {
      type: Object,
      default: null,
    },
    puzzleCompleted: {
      type: Boolean,
      default: false,
    },
    boardFen: {
      type: String,
      default: null,
    },
    preMoveFen: {
      type: String,
      default: null,
    },
    initialMove: {
      type: String,
      default: null,
    },
    orientation: {
      type: String,
      default: "white",
    },
    moveFeedback: {
      type: Object,
      default: null,
    },
    turnInstruction: {
      type: String,
      default: "",
    },
    openingAnimationEnabled: {
      type: Boolean,
      default: true,
    },
  },

  emits: [
    "retry",
    "fen-changed",
    "move-made",
    "opponent-move-failed",
    "opponent-move-complete",
    "next-puzzle",
    "back",
    "open-dragon-profile",
    "return-to-tutorial",
    "open-professor",
    "opening-complete",
  ],

  data() {
    return {
      boardReady: false,
      openingPlayedSignature: null,
      openingAnimationPending: false,
    };
  },

  watch: {
    puzzle() {
      this.scheduleOpeningMove();
    },

    preMoveFen() {
      this.scheduleOpeningMove();
    },

    initialMove() {
      this.scheduleOpeningMove();
    },

    boardFen() {
      this.scheduleOpeningMove();
    },

    openingAnimationEnabled() {
      this.scheduleOpeningMove();
    },
  },

  methods: {
    handleBoardReady() {
      this.boardReady = true;
      this.scheduleOpeningMove();
    },

    scheduleOpeningMove() {
      if (!this.openingAnimationEnabled || !this.boardReady) return;

      this.$nextTick(() => {
        this.playOpeningMove();
      });
    },

    playOpponentMove(...args) {
      return this.$refs.chessBoardRef?.playOpponentMove(...args);
    },

    lockInput() {
      return this.$refs.chessBoardRef?.lockInput();
    },

    rejectIncorrectMove() {
      return this.$refs.chessBoardRef?.rejectIncorrectMove();
    },

    cancelPendingPromotion() {
      const board = this.$refs.chessBoardRef;

      if (!board?.pendingPromotion) return false;

      board.cancelPromotion();
      return true;
    },

    playOpeningMove() {
      if (!this.openingAnimationEnabled || !this.boardReady) {
        return false;
      }

      if (!this.preMoveFen || !this.initialMove || !this.boardFen) {
        return false;
      }

      const signature = `${this.preMoveFen}|${this.initialMove}|${this.boardFen}`;

      if (this.openingPlayedSignature === signature) {
        return false;
      }

      if (this.openingAnimationPending) return false;

      const board = this.$refs.chessBoardRef;

      if (!board || typeof board.playOpeningMove !== "function") {
        return false;
      }

      this.openingAnimationPending = true;

      const result = board.playOpeningMove(
        this.initialMove,
        this.preMoveFen,
        this.boardFen
      );

      if (result === false) {
        this.openingAnimationPending = false;
        return false;
      }

      this.openingPlayedSignature = signature;

      return true;
    },

    handleOpeningComplete() {
      this.openingAnimationPending = false;
      this.$emit("opening-complete");
    },
  },
};
</script>

<style scoped>
.puzzle-screen {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
}

.top-cards {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: stretch;
  gap: 5px;
  min-width: 0;
}

/* Lesson card */
.lesson-card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.theme-card {
  display: block;
  flex: 1;
  min-width: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
}

.lesson-info-button {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 13px;
  border: 1px solid #ded4eb;
  border-radius: 20px;
  background: #f7f3fa;
  color: #74618d;
  font-family: inherit;
  font-size: 0.78rem;
  font-weight: 800;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.2s ease;
}

.lesson-info-button:hover {
  background: #eee7f5;
  border-color: #cbbddd;
}

.lesson-arrow {
  font-size: 1rem;
}

.professor-button {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 0 13px;
  border: 1px solid #d8cbea;
  border-radius: 20px;
  background: #f1ebf8;
  color: #70568e;
  font-family: inherit;
  font-size: 0.78rem;
  font-weight: 800;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.2s ease;
}

.professor-button:hover {
  background: #e8def3;
  border-color: #c5b2dc;
}

.professor-button:focus-visible {
  outline: 3px solid #70538f;
  outline-offset: 3px;
}

.lesson-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.lesson-title-group {
  flex: 1;
  min-width: 0;
}

.lesson-heading h2 {
  margin: 0;
  color: #604b7e;
  font-size: 1rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.lesson-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex-shrink: 0;
  gap: 5px;
}

.puzzle-count {
  color: #958aa1;
  font-size: 0.68rem;
  font-weight: 800;
  white-space: nowrap;
}

.lesson-progress-track {
  height: 4px;
  margin-top: 6px;
  background: #eee8f2;
  border-radius: 10px;
  overflow: hidden;
}

.lesson-progress-fill {
  height: 100%;
  background: #a99bc9;
  border-radius: 10px;
  transition: width 0.3s ease;
}

/* Puzzle area */
.puzzle-card,
.message-card {
  min-width: 0;
  box-sizing: border-box;
  background: #fff;
  border: 1px solid #eee7f3;
  border-radius: 14px;
  padding: 8px 10px;
  box-shadow: 0 3px 12px rgb(91 72 117 / 6%);
}

.puzzle-card {
  padding: 7px;
}

/* Puzzle instructions */
.puzzle-instruction {
  margin-top: 0;
}

.section-label {
  margin: 0 0 1px;
  color: #998bad;
  font-size: 0.6rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-align: center;
}

.puzzle-status-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 2px;
}

.status-message {
  flex: 1;
  min-width: 0;
  min-height: 18px;
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  font-size: 0.85rem;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
  color: #494256;
}

.turn-instruction {
  background: transparent;
  color: #494256;
}

.feedback-correct {
  color: #68845f;
}

.feedback-incorrect {
  color: #b45e75;
}

.board-container {
  display: flex;
  justify-content: center;
  width: 100%;
  min-width: 0;
  overflow: hidden;
}

/* Bottom lesson card / completion actions */
.bottom-action {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
}

.bottom-action :deep(.lesson-card) {
  width: 100%;
}

.next-puzzle-button {
  flex-shrink: 0;
  white-space: nowrap;
}

.completion-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dragonland-button {
  margin: 0 auto;
}

/* Buttons */
.button {
  padding: 8px 16px;
  border: none;
  border-radius: 20px;
  font-family: inherit;
  font-size: 0.82rem;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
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

.button:focus-visible {
  outline: 3px solid #70538f;
  outline-offset: 3px;
}

/* Message cards */
.message-card {
  text-align: center;
  font-size: 0.9rem;
}

.loading {
  color: #81788b;
}

.error {
  color: #b45e75;
}

.error-message {
  margin: 0 0 10px;
}

/* Responsive */
@media (max-width: 650px) {
  .top-cards {
    gap: 5px;
  }

  .lesson-heading h2 {
    font-size: 0.88rem;
  }

  .lesson-info-button,
  .professor-button {
    min-height: 32px;
    padding: 0 11px;
    font-size: 0.75rem;
  }

  .lesson-progress-track {
    margin-top: 5px;
  }

  .puzzle-instruction {
    margin-top: 0;
  }

  .board-container {
    padding: 0;
  }
}

@media (max-width: 380px) {
  .puzzle-screen {
    gap: 4px;
  }

  .top-cards {
    gap: 4px;
  }

  .puzzle-card {
    padding: 6px;
    border-radius: 11px;
  }

  .lesson-heading h2 {
    font-size: 0.8rem;
  }

  .lesson-info-button,
  .professor-button {
    min-height: 30px;
    padding: 0 9px;
    gap: 4px;
    font-size: 0.68rem;
    border-radius: 16px;
  }

  .lesson-arrow {
    font-size: 0.9rem;
  }

  .puzzle-instruction {
    margin-top: 0;
  }

  .status-message {
    font-size: 0.82rem;
  }

  .button {
    padding: 7px 14px;
    font-size: 0.78rem;
  }
}
</style>
