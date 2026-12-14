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

        <button
          v-if="hasAiContent"
          type="button"
          class="dragon-ai-toggle"
          :class="{ active: useAiForCurrentSpeech }"
          :aria-pressed="useAiForCurrentSpeech"
          :title="
            useAiForCurrentSpeech
              ? 'Switch to the default explanation'
              : 'Switch to the Dragon AI explanation'
          "
          @click="toggleAiExplanation"
        >
          Dragon AI
        </button>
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
      showAiExplanation: true,
      aiAvailableForCurrentSpeech: false,
    };
  },

  computed: {
    speechKey() {
      return this.isComplete
        ? "complete"
        : `${this.currentStep}:${this.currentMove?.uci ?? "intro"}`;
    },

    useAiForCurrentSpeech() {
      return this.showAiExplanation && this.aiAvailableForCurrentSpeech;
    },

    hasAiContent() {
      if (this.currentMove) {
        const aiMove = this.aiLesson?.moves?.[this.currentStep - 1];

        return Boolean(
          aiMove &&
            aiMove.uci === this.currentMove.uci &&
            typeof aiMove.spokenText === "string" &&
            aiMove.spokenText.trim()
        );
      }

      return Boolean(
        this.isComplete &&
          typeof this.aiLesson?.conclusion === "string" &&
          this.aiLesson.conclusion.trim()
      );
    },

    displayedMoveExplanation() {
      const aiMove = this.aiLesson?.moves?.[this.currentStep - 1];

      if (
        this.useAiForCurrentSpeech &&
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
        this.useAiForCurrentSpeech &&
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
        return "Look carefully at how this move changes the position.";
      }

      const game = new Chess(this.puzzle.fen);

      try {
        const moveIndex = this.currentStep - 1;

        // Replay all moves up to and including the current move.
        for (let i = 0; i <= moveIndex; i += 1) {
          const solutionMove = this.puzzle.solution?.[i];

          if (!solutionMove) {
            return "Look carefully at how this move changes the position.";
          }

          const replayedMove = game.move({
            from: solutionMove.slice(0, 2),
            to: solutionMove.slice(2, 4),
            promotion: solutionMove.slice(4, 5) || "q",
          });

          if (!replayedMove) {
            return "Look carefully at how this move changes the position.";
          }

          if (i === moveIndex) {
            return this.explainMove(game, replayedMove);
          }
        }
      } catch {
        return "Look carefully at how this move changes the position.";
      }

      return "Look carefully at how this move changes the position.";
    },
  },

  watch: {
    speechKey: {
      immediate: true,
      handler() {
        // Evaluate AI availability only when a new speech bubble appears.
        // A late AI response will not replace the current offline explanation.
        this.aiAvailableForCurrentSpeech = this.hasAiContent;
      },
    },
  },

  methods: {
    toggleAiExplanation() {
      if (this.useAiForCurrentSpeech) {
        this.showAiExplanation = false;
      } else {
        this.showAiExplanation = true;
        this.aiAvailableForCurrentSpeech = true;
      }
    },

    explainMove(game, move) {
      const isPlayerMove = this.currentMove.isPlayerMove;

      if (game.isCheckmate()) {
        return isPlayerMove
          ? "Checkmate! The enemy king has no legal escape. You've found the winning move!"
          : "Your opponent delivers checkmate. The enemy king has no legal escape.";
      }

      if (game.isCheck()) {
        return isPlayerMove
          ? "Check! Your move attacks the enemy king and forces a response."
          : "Your opponent gives check. Your king is under attack and must be moved or defended.";
      }

      if (move.isPromotion()) {
        const promotedPiece = this.pieceName(move.promotion);

        return isPlayerMove
          ? `Promotion! Your pawn reaches the other side of the board and becomes a ${promotedPiece}. This creates new attacking and defensive possibilities.`
          : `Your opponent promotes a pawn to a ${promotedPiece}, introducing a powerful new piece to the position.`;
      }

      if (move.isKingsideCastle() || move.isQueensideCastle()) {
        return isPlayerMove
          ? "You've castled! Your king moves towards safety, and your rook joins the game. This improves king safety and rook development."
          : "Your opponent castles, moving their king towards safety and bringing their rook into play.";
      }

      if (move.isCapture()) {
        const capturedPiece = this.pieceName(move.captured);

        return isPlayerMove
          ? `Nice capture! You've taken an enemy ${capturedPiece}. This changes the balance of material and may create new threats.`
          : `Your opponent captures your ${capturedPiece}. The position has changed, creating new opportunities and threats.`;
      }

      if (!isPlayerMove) {
        return `Your opponent moves their ${this.pieceName(move.piece)} to ${
          move.to
        }. This move changes the position and may create new threats.`;
      }

      const basicExplanation =
        move.piece === "p"
          ? `Your pawn moves to ${move.to}. Pawns control important squares and can open lines for your other pieces.`
          : `Your ${this.pieceName(move.piece)} moves to ${
              move.to
            }. The piece now controls new squares and may create additional threats.`;

      return `${basicExplanation} ${this.getThemeGuidance()}`;
    },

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
          "Your moving piece has uncovered a new line of attack for another piece.",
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
  padding: 10px 10px 34px;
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

.dragon-ai-toggle {
  position: absolute;
  right: 10px;
  bottom: 8px;
  padding: 4px 9px;
  border: 1px solid #a9c49e;
  border-radius: 12px;
  background: #fff;
  color: #58764f;
  font-size: 0.68rem;
  font-weight: 700;
  cursor: pointer;
}

.dragon-ai-toggle.active {
  background: #58764f;
  color: #fff;
}

.dragon-ai-toggle:hover {
  filter: brightness(0.95);
}

.dragon-ai-toggle:focus-visible {
  outline: 2px solid #58764f;
  outline-offset: 2px;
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
    padding: 10px 12px 34px;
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

  .dragon-ai-toggle {
    right: 8px;
    bottom: 6px;
    padding: 3px 8px;
    font-size: 0.64rem;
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
    padding: 8px 10px 32px;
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
