<template>
  <section
    class="professor-explanation"
    aria-live="polite"
  >
    <div class="teacher-area">
      <div class="teacher-character">
        <img
          class="professor-image"
          :src="TEACHER_BOOK"
          alt="Professor Puff holding his teaching book"
        >
        <strong>Professor Puff</strong>

        <ProfessorControls
          :current-step="currentStep"
          :total-steps="totalSteps"
          :is-complete="isComplete"
          @previous="$emit('previous')"
          @next="$emit('next')"
          @restart="$emit('restart')"
        />
      </div>

      <div class="teacher-speech">
        <template v-if="currentStep === 0">
          <h3>Ready, young dragon?</h3>
          <p>{{ lessonIntroduction }}</p>
        </template>

        <template v-else-if="currentMove">
          <h3>
            {{ currentMove.isPlayerMove ? "Your side" : "The opponent" }}
            plays <strong>{{ currentMove.san }}</strong>.
          </h3>
          <div class="teaching-note">
            <strong>{{ displayedMoveExplanation }}</strong>
          </div>
        </template>

        <template v-else-if="isComplete">
          <h3>Brilliant work!</h3>
          <p>
            {{
              aiLesson?.conclusion ||
                "You've reached the end. Keep practising your chess skills!"
            }}
          </p>
        </template>
      </div>
    </div>
  </section>
</template>

<script>
import { Chess } from "chess.js";
import { TEACHER_BOOK } from "@/constants/teacher";
import ProfessorControls from "./ProfessorControls.vue";

export default {
  name: "ProfessorExplanation",

  components: {
    ProfessorControls,
  },

  props: {
    puzzle: {
      type: Object,
      default: null,
    },
    currentStep: {
      type: Number,
      required: true,
    },
    totalSteps: {
      type: Number,
      required: true,
    },
    currentMove: {
      type: Object,
      default: null,
    },
    isComplete: {
      type: Boolean,
      default: false,
    },
    aiLesson: {
      type: Object,
      default: null,
    },
    lessonIntroduction: {
      type: String,
      required: true,
    },
  },

  emits: ["previous", "next", "restart"],

  data() {
    return {
      TEACHER_BOOK,
    };
  },

  computed: {
    displayedMoveExplanation() {
      const aiMove = this.aiLesson?.moves?.[this.currentStep - 1];

      if (
        aiMove &&
        this.currentMove &&
        aiMove.uci === this.currentMove.uci &&
        typeof aiMove.spokenText === "string" &&
        aiMove.spokenText.trim()
      ) {
        return aiMove.spokenText;
      }

      return this.moveExplanation;
    },

    moveExplanation() {
      if (!this.currentMove || !this.puzzle?.fen) {
        return "Let's study the position together.";
      }

      try {
        const game = new Chess(this.puzzle.fen);
        const solution = this.puzzle.solution || [];

        for (let i = 0; i < this.currentStep - 1; i += 1) {
          const uci = solution[i];

          if (!uci || uci.length < 4) {
            return "Let's study the position together.";
          }

          const previousMove = game.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci[4],
          });

          if (!previousMove) {
            return "Let's study the position together.";
          }
        }

        const uci = this.currentMove.uci;

        if (!uci || uci.length < 4) {
          return "Let's study the position together.";
        }

        const move = game.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci[4],
        });

        if (!move) {
          return "Let's study the position together.";
        }

        if (game.isCheckmate()) {
          return "Checkmate! The game is over.";
        }

        if (game.isCheck()) {
          return "Check! The king is under attack.";
        }

        if (move.isCapture()) {
          return `Capture! You take a ${this.pieceName(move.captured)}.`;
        }

        if (move.isPromotion()) {
          return `Promotion! Your pawn becomes a ${this.pieceName(
            move.promotion
          )}.`;
        }

        if (move.isKingsideCastle() || move.isQueensideCastle()) {
          return "Castling! Move your king to safety.";
        }

        if (!this.currentMove.isPlayerMove) {
          return "The opponent responds. What's your next idea?";
        }

        if (move.piece === "p") {
          return "A pawn move! Control important squares.";
        }

        return `Your ${this.pieceName(move.piece)} moves to ${
          move.to
        }. Look for new threats!`;
      } catch {
        return "Let's study the position together.";
      }
    },
  },

  methods: {
    pieceName(piece) {
      const names = {
        p: "pawn",
        n: "knight",
        b: "bishop",
        r: "rook",
        q: "queen",
        k: "king",
      };

      return names[piece] || "piece";
    },
  },
};
</script>

<style scoped>
.professor-explanation {
  width: 100%;
  min-width: 0;
}

.teacher-area {
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  gap: 24px;
  width: 100%;
}

.teacher-character {
  display: flex;
  flex: 0 0 170px;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  text-align: center;
  color: #58764f;
}

.professor-image {
  display: block;
  width: 150px;
  height: 150px;
  margin-bottom: 12px;
  object-fit: contain;
}

.teacher-character strong {
  margin-bottom: 12px;
  font-size: 0.8rem;
}

.professor-role {
  margin-top: 4px;
  color: #78916f;
  font-size: 0.8rem;
}

.teacher-speech {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  padding: 20px 24px;
  border: 1px solid #dce8d7;
  border-radius: 18px;
  background: #edf4e9;
  color: #58764f;
}

.teacher-speech::before {
  position: absolute;
  top: 32px;
  left: -10px;
  width: 18px;
  height: 18px;
  border-bottom: 1px solid #dce8d7;
  border-left: 1px solid #dce8d7;
  background: #edf4e9;
  content: "";
  transform: rotate(45deg);
}

.teacher-speech h3 {
  margin: 0 0 10px;
  font-size: 1.1rem;
}

.teacher-speech p {
  margin: 0 0 10px;
  font-size: 0.9rem;
  line-height: 1.6;
}

.move-detail {
  font-weight: 700;
}

.teaching-note {
  /* margin-top: 16px; */
  /* padding: 12px 14px; */
  /* border-left: 3px solid #91ad82; */
  /* border-radius: 6px; */
  /* background: rgba(255, 255, 255, 0.55); */
}

.teaching-note strong {
  display: block;
  /* margin-bottom: 6px; */
  font-size: 0.85rem;
}

.teaching-note p {
  margin: 0;
}

@media (max-width: 680px) {
  .teacher-area {
    gap: 10px;
  }

  .teacher-character {
    flex: 0 0 88px;
  }

  .professor-image {
    width: 76px;
    height: 76px;
    margin-bottom: 5px;
  }

  .teacher-character strong {
    margin-bottom: 5px;
    font-size: 0.68rem;
  }

  .teacher-speech {
    padding: 10px 12px;
    border-radius: 12px;
  }

  .teacher-speech::before {
    top: 22px;
    left: -7px;
    width: 12px;
    height: 12px;
  }

  .teacher-speech h3 {
    margin-bottom: 5px;
    font-size: 0.88rem;
  }

  .teacher-speech p {
    margin-bottom: 5px;
    font-size: 0.76rem;
    line-height: 1.4;
  }

  .teaching-note {
    /* margin-top: 8px; */
    /* padding: 7px 9px; */
  }
}

@media (max-width: 680px) and (max-height: 700px) {
  .teacher-character {
    flex-basis: 76px;
  }

  .professor-image {
    width: 64px;
    height: 64px;
  }

  .teacher-speech {
    padding: 8px 10px;
  }

  .teacher-speech h3 {
    font-size: 0.82rem;
  }

  .teacher-speech p {
    font-size: 0.72rem;
    line-height: 1.3;
  }
}
</style>
