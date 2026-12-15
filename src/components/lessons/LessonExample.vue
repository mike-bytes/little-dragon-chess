<template>
  <section class="lesson-example">
    <ChessBoard
      ref="chessBoard"
      :starting-fen="example.startingFen"
      :interactive="false"
      board-theme="tutorial"
    />

    <div class="teacher-area">
      <div class="teacher-character">
        <img
          class="teacher-avatar"
          :src="TEACHER_INSTRUCT"
          alt="Your chess teacher"
        >
        <span class="teacher-name">Professor Puff</span>
      </div>

      <SpeechBubble
        class="teacher-speech"
        background="#edf4e9"
        color="#58764f"
        outline="#8faf8b"
        placement="left"
        paragraph-gap="4px"
      >
        <template v-if="isComplete">
          <h4>Well done!</h4>
          <p>{{ example.conclusion }}</p>
        </template>

        <template v-else-if="currentMove">
          <span class="move-number">
            {{ currentMoveIndex }}. {{ currentMove.san }}
          </span>
          <p>{{ currentMove.explanation }}</p>
        </template>

        <p v-else>
          {{ professorIntroduction }}
        </p>
      </SpeechBubble>
    </div>

    <div class="example-footer">
      <ProfessorControls
        :current-step="currentMoveIndex"
        :total-steps="example.moves.length"
        :is-complete="isComplete"
        @previous="previousMove"
        @next="nextMove"
        @restart="resetExample"
      />

      <slot name="footer-action" />
    </div>
  </section>
</template>

<script>
import { Chess } from "chess.js";
import ChessBoard from "@/components/ChessBoard.vue";
import SpeechBubble from "@/components/SpeechBubble.vue";
import ProfessorControls from "@/components/professor/ProfessorControls.vue";
import { TEACHER_INSTRUCT } from "@/constants/teacher.js";

export default {
  name: "LessonExample",

  components: {
    ChessBoard,
    SpeechBubble,
    ProfessorControls,
  },

  props: {
    example: {
      type: Object,
      required: true,
    },
    professorIntroduction: {
      type: String,
      required: true,
    },
  },

  data() {
    return {
      currentMoveIndex: 0,
      positions: [],
      movesWithSan: [],
      TEACHER_INSTRUCT,
    };
  },

  computed: {
    currentMove() {
      if (this.currentMoveIndex === 0) return null;
      return this.movesWithSan[this.currentMoveIndex - 1];
    },

    isComplete() {
      return this.currentMoveIndex === this.example.moves.length;
    },
  },

  watch: {
    example: {
      handler() {
        this.initializeExample();
      },
      deep: true,
    },
  },

  mounted() {
    this.initializeExample();
  },

  methods: {
    initializeExample() {
      const game = new Chess(this.example.startingFen);

      this.positions = [game.fen()];
      this.movesWithSan = [];

      for (const move of this.example.moves) {
        const promotion = move.uci.length === 5 ? move.uci[4] : undefined;

        const appliedMove = game.move({
          from: move.uci.slice(0, 2),
          to: move.uci.slice(2, 4),
          promotion,
        });

        if (!appliedMove) {
          throw new Error(`Invalid guided example move: ${move.uci}`);
        }

        this.positions.push(game.fen());
        this.movesWithSan.push({
          ...move,
          san: appliedMove.san,
        });
      }

      this.currentMoveIndex = 0;

      this.$nextTick(() => {
        this.updateBoard();
      });
    },

    updateBoard() {
      if (!this.$refs.chessBoard) return;

      this.$refs.chessBoard.resetPosition(
        this.positions[this.currentMoveIndex]
      );
    },

    nextMove() {
      if (this.isComplete) return;

      this.currentMoveIndex += 1;
      this.updateBoard();
    },

    previousMove() {
      if (this.currentMoveIndex === 0) return;

      this.currentMoveIndex -= 1;
      this.updateBoard();
    },

    resetExample() {
      this.currentMoveIndex = 0;
      this.updateBoard();
    },
  },
};
</script>

<style scoped>
.lesson-example {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 5px;
  box-sizing: border-box;
  border-radius: 14px;
  background: #fffafc;
  color: #51465f;
}

.example-header {
  text-align: center;
  margin-bottom: 8px;
}

.example-header h3 {
  margin: 0;
  font-size: 1rem;
}

.example-progress {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 8px 0 6px;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #927eaa;
}

.example-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
  margin-bottom: 2px;
}

.example-footer :deep(.professor-controls) {
  margin-top: 0;
}

/* Teacher and speech bubble */
.teacher-area {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin: 6px auto 0;
}

.teacher-character {
  flex: 0 0 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.teacher-avatar {
  display: block;
  width: 120px;
  height: 120px;
  object-fit: contain;
}

.teacher-name {
  color: #58764f;
  font-size: 0.75rem;
  font-weight: 800;
  text-align: center;
  white-space: nowrap;
}

.teacher-speech {
  flex: 1;
  min-width: 0;
  padding: 8px 10px;
  border-radius: 12px;
  line-height: 1.35;
}

.teacher-speech :deep(.speech-bubble-content p) {
  margin-top: 4px;
  font-size: 1rem;
}

.teacher-speech :deep(.speech-bubble-content h4) {
  margin: 0 0 6px;
  color: #8063a6;
}

.move-number {
  font-weight: 700;
  color: #8063a6;
}

@media (max-width: 480px) {
  .lesson-example {
    padding: 4px;
    border-radius: 12px;
  }

  .example-footer {
    gap: 5px;
    margin-top: 1px;
    margin-bottom: 1px;
  }

  .teacher-area {
    gap: 6px;
    margin-top: 4px;
  }

  .teacher-character {
    flex-basis: 85px;
  }

  .teacher-avatar {
    width: 85px;
    height: 85px;
  }

  .teacher-name {
    font-size: 0.65rem;
  }

  .teacher-speech {
    padding: 7px 8px;
    border-radius: 10px;
    line-height: 1.3;
  }

  .teacher-speech :deep(.speech-bubble-content p) {
    font-size: 0.9rem;
  }

  .teacher-speech :deep(.speech-bubble-content h4) {
    margin-bottom: 5px;
  }
}

@media (max-width: 380px) {
  .teacher-character {
    flex-basis: 62px;
  }

  .teacher-avatar {
    width: 62px;
    height: 62px;
  }

  .teacher-name {
    font-size: 0.6rem;
  }

  .teacher-speech {
    padding: 6px 7px;
  }

  .teacher-speech :deep(.speech-bubble-content p) {
    font-size: 0.8rem;
  }
}
</style>
