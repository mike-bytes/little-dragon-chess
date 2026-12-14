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
            <p>{{ displayedMoveExplanation }}</p>
          </div>
        </template>

        <template v-else-if="isComplete">
          <h3>Brilliant work!</h3>
          <p>{{ displayedConclusion }}</p>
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
    primaryTheme: {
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

    displayedConclusion() {
      if (
        typeof this.aiLesson?.conclusion === "string" &&
        this.aiLesson.conclusion.trim()
      ) {
        return this.aiLesson.conclusion;
      }

      return (
        `Excellent work! You've completed this ${this.primaryTheme.toLowerCase()} lesson. ` +
        "Keep practising and look for these ideas in your next puzzles!"
      );
    },

    moveExplanation() {
      if (!this.currentMove || !this.puzzle?.fen) {
        return "Let's study the position together. Look carefully for checks, captures, and threats.";
      }

      try {
        const game = new Chess(this.puzzle.fen);
        const solution = this.puzzle.solution || [];

        // Reconstruct the position immediately before this move.
        for (let i = 0; i < this.currentStep - 1; i += 1) {
          const uci = solution[i];

          if (typeof uci !== "string" || uci.length < 4) {
            return "Let's study the position together. Look carefully at how the pieces work together.";
          }

          const previousMove = game.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length === 5 ? uci[4] : undefined,
          });

          if (!previousMove) {
            return "Let's study the position together. Look carefully at how the pieces work together.";
          }
        }

        const uci = this.currentMove.uci;

        if (typeof uci !== "string" || uci.length < 4) {
          return "Let's study the position together. Look carefully at how the pieces work together.";
        }

        const move = game.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length === 5 ? uci[4] : undefined,
        });

        if (!move) {
          return "Let's study the position together. Look carefully at how the pieces work together.";
        }

        const isPlayerMove = this.currentMove.isPlayerMove;
        const mover = isPlayerMove ? "Your move" : "Your opponent's move";

        if (game.isCheckmate()) {
          return isPlayerMove
            ? "Checkmate! The enemy king has no legal escape. You've found the winning move!"
            : "Checkmate! Your opponent has delivered checkmate. Look at how the position became impossible to defend.";
        }

        if (game.isCheck()) {
          return isPlayerMove
            ? "Check! Your move attacks the enemy king. Your opponent must respond to this threat."
            : "Your opponent gives check! Your king is under attack, so look carefully at the available replies.";
        }

        if (move.isPromotion()) {
          const promotedPiece = this.pieceName(move.promotion);

          return isPlayerMove
            ? `Promotion! Your pawn reaches the other side of the board and becomes a ${promotedPiece}. What new possibilities does this create?`
            : `Your opponent promotes a pawn to a ${promotedPiece}. Consider how this changes the threats on the board.`;
        }

        if (move.isKingsideCastle() || move.isQueensideCastle()) {
          return isPlayerMove
            ? "You've castled! Your king moves towards safety, and your rook joins the game. A useful way to improve king safety."
            : "Your opponent castles, moving their king towards safety and bringing their rook into play. How does this change your plan?";
        }

        if (move.isCapture()) {
          const capturedPiece = this.pieceName(move.captured);

          return isPlayerMove
            ? `Nice capture! You've taken an enemy ${capturedPiece}. Now look at what has changed: are there any new threats or weaknesses?`
            : `Your opponent captures your ${capturedPiece}. Think about what this changes and whether you have a useful response.`;
        }

        if (!isPlayerMove) {
          return `Your opponent moves their ${this.pieceName(move.piece)} to ${
            move.to
          }. Look carefully at what this move threatens and whether it changes your plan.`;
        }

        const basicExplanation =
          move.piece === "p"
            ? `Your pawn moves to ${move.to}. Pawns control important squares and can open lines for your other pieces.`
            : `Your ${this.pieceName(move.piece)} moves to ${
                move.to
              }. Look at the squares it now attacks and the threats it may create.`;

        return `${basicExplanation} ${this.getThemeGuidance()}`;
      } catch {
        return "Let's study the position together. Look carefully at how the pieces work together.";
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

    getThemeGuidance() {
      const theme = this.primaryTheme.trim().toLowerCase();

      const guidance = {
        "mate in 1":
          "Look for a move that leaves the enemy king with no legal escape.",
        "hanging pieces":
          "Look for enemy pieces that are undefended or not adequately protected.",
        forks:
          "Look for a move that attacks two or more enemy pieces at the same time.",
        pins: "Look for a piece that cannot safely move because something valuable is behind it.",
        skewers:
          "Look for an attack on a valuable piece that may force it to move and expose another piece.",
        "mate in 2":
          "Look for a forcing move that prepares checkmate on your next move.",
        "discovered attacks":
          "Look at what your moving piece has uncovered. Has another piece gained a new attack?",
        "removing the defender":
          "Consider whether you can capture or drive away an enemy piece that protects something important.",
        deflection:
          "Look for a way to distract an enemy piece from defending an important square or piece.",
        "trapped pieces":
          "Consider whether an enemy piece has safe squares available or is running out of escape routes.",
        "mate in 3":
          "Look for a sequence of forcing moves that gradually takes away the enemy king's escape squares.",
        attraction:
          "Consider whether you can lure an enemy piece onto a square where it becomes vulnerable.",
        clearance:
          "Look for a piece that can move out of the way to open a line or create a new opportunity.",
        interference:
          "Look for a way to interrupt the connection between two enemy pieces.",
        "mixed tactics":
          "Look for checks, captures, threats, and pieces that may be vulnerable.",
      };

      return (
        guidance[theme] ||
        "Look carefully for the threats this move creates and how the position changes."
      );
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
  gap: 10px;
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
  padding: 10px 10px;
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
  line-height: 1.5;
}

.move-detail {
  font-weight: 700;
}

.teaching-note {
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
