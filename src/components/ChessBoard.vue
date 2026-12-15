<template>
  <div
    class="board-container"
    :class="`board-${boardTheme}`"
  >
    <div class="board-shell">
      <div
        ref="boardElement"
        class="chessboard"
      />

      <div
        v-if="pendingPromotion"
        class="promotion-overlay"
      >
        <div class="promotion-dialog">
          <p>Promote your pawn</p>

          <div class="promotion-choices">
            <button
              v-for="choice in promotionChoices"
              :key="choice.value"
              type="button"
              class="promotion-choice"
              @click="completePromotion(choice.value)"
            >
              <span class="promotion-piece">{{ choice.symbol }}</span>
              <span>{{ choice.label }}</span>
            </button>
          </div>

          <button
            type="button"
            class="promotion-cancel"
            @click="cancelPromotion"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { Chess } from "chess.js";
import { Chessground } from "chessground";

export default {
  name: "ChessBoard",
  props: {
    startingFen: {
      type: String,
      default: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    },
    orientation: {
      type: String,
      default: "white",
    },
    interactive: {
      type: Boolean,
      default: true,
    },
    boardTheme: {
      type: String,
      default: "puzzle",
      validator: (value) => ["puzzle", "tutorial"].includes(value),
    },
    initialMove: {
      type: String,
      default: null,
    },
    preMoveFen: {
      type: String,
      default: null,
    },
  },
  emits: [
    "fen-changed",
    "move-made",
    "opponent-move-failed",
    "opponent-move-complete",
    "opening-complete",
    "board-ready",
  ],
  data: function (props) {
    return {
      chessGame: null,
      boardElement: null,
      chessgroundInstance: null,
      previousFen: props.startingFen,
      revertFen: props.startingFen,
      revertTimeout: null,
      opponentTimeout: null,
      openingTimeout: null,
      pendingPromotion: null,
      promotionChoices: [
        { value: "q", label: "Queen", symbol: "♕" },
        { value: "r", label: "Rook", symbol: "♖" },
        { value: "b", label: "Bishop", symbol: "♗" },
        { value: "n", label: "Knight", symbol: "♘" },
      ],
    };
  },
  watch: {
    startingFen: function (newFen) {
      if (this.revertTimeout) {
        clearTimeout(this.revertTimeout);
        this.revertTimeout = null;
      }

      if (this.opponentTimeout) {
        clearTimeout(this.opponentTimeout);
        this.opponentTimeout = null;
      }

      if (this.openingTimeout) {
        clearTimeout(this.openingTimeout);
        this.openingTimeout = null;
      }

      this.chessGame.load(newFen);
      this.previousFen = this.chessGame.fen();

      if (this.chessgroundInstance) {
        const color = this.chessGame.turn() === "w" ? "white" : "black";
        this.chessgroundInstance.set({
          fen: this.chessGame.fen(),
          turnColor: color,
          lastMove: [],
          movable: {
            color: this.interactive ? color : undefined,
          },
        });
        this.updateDestinations();
        this.updateCheckHighlight();
      }
    },
    orientation: function (newOrientation) {
      if (this.chessgroundInstance) {
        this.chessgroundInstance.update({ orientation: newOrientation });
      }
    },
  },
  mounted: function () {
    this.chessGame = new Chess(this.startingFen);
    this.boardElement = this.$refs.boardElement;

    if (this.boardElement) {
      this.chessgroundInstance = Chessground(this.boardElement, {
        orientation: this.orientation,
        draggable: true,
        moveSpeed: 200,
        snapSpeed: 50,
        fen: this.chessGame.fen(),
        turnColor: this.chessGame.turn() === "w" ? "white" : "black",
        movable: {
          free: false,
          color: this.interactive
            ? this.chessGame.turn() === "w"
              ? "white"
              : "black"
            : undefined,
        },
        events: {
          move: (orig, dest, capturedPiece) => {
            try {
              const beforeFen = this.chessGame.fen();
              const piece = this.chessGame.get(orig);
              const destinationRank = dest[1];

              if (
                piece?.type === "p" &&
                (destinationRank === "1" || destinationRank === "8")
              ) {
                this.revertFen = beforeFen;
                this.pendingPromotion = {
                  from: orig,
                  to: dest,
                  beforeFen,
                };

                return;
              }

              const move = this.chessGame.move({
                from: orig,
                to: dest,
              });

              if (move) {
                this.revertFen = beforeFen;
                this.previousFen = this.chessGame.fen();
                this.chessgroundInstance.set({
                  fen: this.chessGame.fen(),
                  lastMove: [],
                });

                const color = this.chessGame.turn() === "w" ? "white" : "black";
                this.chessgroundInstance.set({ movable: { color } });

                this.updateCheckHighlight();

                this.$emit("fen-changed", this.chessGame.fen());
                this.$emit("move-made", {
                  from: move.from,
                  to: move.to,
                  promotion: move.promotion,
                  uci: move.lan,
                  san: move.san,
                  fen: this.chessGame.fen(),
                });

                setTimeout(() => this.updateDestinations(), 0);
              } else {
                this.chessgroundInstance.set({ fen: this.previousFen });
              }
            } catch (error) {
              this.chessgroundInstance.set({ fen: this.previousFen });
            }
          },
        },
      });

      this.updateDestinations();
      this.updateCheckHighlight();
      this.$emit("board-ready");
    }
  },
  beforeUnmount: function () {
    if (this.revertTimeout) {
      clearTimeout(this.revertTimeout);
      this.revertTimeout = null;
    }

    if (this.opponentTimeout) {
      clearTimeout(this.opponentTimeout);
      this.opponentTimeout = null;
    }

    if (this.openingTimeout) {
      clearTimeout(this.openingTimeout);
      this.openingTimeout = null;
    }

    if (this.chessgroundInstance) {
      this.chessgroundInstance.destroy();
      this.chessgroundInstance = null;
    }
  },
  methods: {
    updateCheckHighlight() {
      if (!this.chessGame || !this.chessgroundInstance) return;

      const inCheck = this.chessGame.isCheck();
      const checkedColor = this.chessGame.turn() === "w" ? "white" : "black";

      this.chessgroundInstance.set({
        check: inCheck ? checkedColor : false,
      });
    },

    completePromotion(promotion) {
      if (!this.pendingPromotion) return;

      const { from, to } = this.pendingPromotion;
      this.pendingPromotion = null;

      try {
        const move = this.chessGame.move({
          from,
          to,
          promotion,
        });

        if (!move) {
          this.chessGame.load(this.revertFen);
          this.chessgroundInstance.set({ fen: this.revertFen });
          this.updateDestinations();
          this.updateCheckHighlight();
          return;
        }

        this.previousFen = this.chessGame.fen();

        const color = this.chessGame.turn() === "w" ? "white" : "black";

        this.chessgroundInstance.set({
          fen: this.chessGame.fen(),
          turnColor: color,
          lastMove: [],
          movable: { color },
        });

        this.updateCheckHighlight();

        this.$emit("fen-changed", this.chessGame.fen());
        this.$emit("move-made", {
          from: move.from,
          to: move.to,
          promotion: move.promotion,
          uci: move.lan,
          san: move.san,
          fen: this.chessGame.fen(),
        });

        setTimeout(() => this.updateDestinations(), 0);
      } catch {
        this.chessGame.load(this.revertFen);
        this.chessgroundInstance.set({ fen: this.revertFen });
        this.updateDestinations();
        this.updateCheckHighlight();
      }
    },

    cancelPromotion() {
      if (!this.pendingPromotion) return;

      this.pendingPromotion = null;
      this.chessGame.load(this.revertFen);
      this.previousFen = this.revertFen;

      const color = this.chessGame.turn() === "w" ? "white" : "black";

      this.chessgroundInstance.set({
        fen: this.revertFen,
        turnColor: color,
        movable: { color },
      });

      this.updateDestinations();
      this.updateCheckHighlight();
    },

    updateDestinations() {
      if (!this.chessgroundInstance || !this.chessGame) return;

      if (!this.interactive) {
        this.chessgroundInstance.set({
          movable: { color: undefined, dests: new Map() },
        });
        return;
      }

      const moves = this.chessGame.moves({ verbose: true });
      const dests = new Map();

      for (const m of moves) {
        if (!dests.has(m.from)) dests.set(m.from, []);
        dests.get(m.from).push(m.to);
      }

      this.chessgroundInstance.set({ movable: { dests } });
    },

    resetPosition(fen) {
      this.chessGame.load(fen);
      this.previousFen = this.chessGame.fen();

      if (this.chessgroundInstance) {
        const color = this.chessGame.turn() === "w" ? "white" : "black";

        this.chessgroundInstance.set({
          fen: this.chessGame.fen(),
          turnColor: color,
          lastMove: [],
          movable: {
            color: this.interactive ? color : undefined,
          },
        });

        this.updateDestinations();
        this.updateCheckHighlight();
      }
    },

    rejectIncorrectMove() {
      if (!this.chessgroundInstance || !this.chessGame) return;

      if (this.revertTimeout) {
        clearTimeout(this.revertTimeout);
        this.revertTimeout = null;
      }

      this.chessgroundInstance.set({ movable: { color: undefined } });

      const revertFen = this.revertFen;
      const attemptedFen = this.chessGame.fen();

      this.chessgroundInstance.set({
        fen: revertFen,
        animation: { enabled: false },
      });

      this.chessgroundInstance.set({
        fen: attemptedFen,
        animation: { enabled: true, duration: 200 },
      });

      const duration = this.chessgroundInstance.state.animation.duration || 200;

      this.revertTimeout = setTimeout(() => {
        this.revertTimeout = null;
        this.chessGame.load(revertFen);
        this.previousFen = revertFen;

        const color = this.chessGame.turn() === "w" ? "white" : "black";

        this.chessgroundInstance.set({
          fen: revertFen,
          turnColor: color,
          movable: { color },
        });

        this.updateDestinations();
        this.updateCheckHighlight();
        this.$emit("fen-changed", revertFen);
      }, 400 + duration);
    },

    lockInput() {
      if (!this.chessgroundInstance) return;
      this.chessgroundInstance.set({ movable: { color: undefined } });
    },

    playOpponentMove(uci, restoreInput = true) {
      if (!this.chessgroundInstance || !this.chessGame) {
        this.$emit("opponent-move-failed", uci);
        return false;
      }

      if (this.opponentTimeout) {
        clearTimeout(this.opponentTimeout);
        this.opponentTimeout = null;
      }

      this.chessgroundInstance.set({ movable: { color: undefined } });

      const promotion = uci.length === 5 ? uci[4] : undefined;
      let move;

      try {
        move = this.chessGame.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion,
        });
      } catch {
        move = null;
      }

      if (!move) {
        this.$emit("opponent-move-failed", uci);
        return false;
      }

      this.previousFen = this.chessGame.fen();

      const playerColor = this.chessGame.turn() === "w" ? "white" : "black";

      this.chessgroundInstance.set({
        fen: this.chessGame.fen(),
        turnColor: playerColor,
      });

      this.updateCheckHighlight();

      this.$emit("fen-changed", this.chessGame.fen());

      const duration = this.chessgroundInstance.state.animation.duration || 200;

      this.opponentTimeout = setTimeout(() => {
        this.opponentTimeout = null;

        if (restoreInput) {
          this.chessgroundInstance.set({ movable: { color: playerColor } });
          this.updateDestinations();
        }

        this.$emit("opponent-move-complete");
      }, duration + 20);

      return true;
    },

    playOpeningMove(uci, preMoveFen, targetFen) {
      if (!this.chessgroundInstance || !this.chessGame) {
        this.$emit("opening-complete");
        return false;
      }

      if (this.openingTimeout) {
        clearTimeout(this.openingTimeout);
        this.openingTimeout = null;
      }

      const finishWithoutAnimation = () => {
        const color = this.chessGame.turn() === "w" ? "white" : "black";

        this.chessgroundInstance.set({
          fen: this.chessGame.fen(),
          turnColor: color,
          lastMove: [],
          movable: { color: this.interactive ? color : undefined },
        });

        this.updateDestinations();
        this.updateCheckHighlight();
        this.$emit("opening-complete");
        return false;
      };

      if (!uci || !preMoveFen || !targetFen) {
        return finishWithoutAnimation();
      }

      // Reconstruct the opponent's move from the position before it.
      const tempChess = new Chess(preMoveFen);
      const promotion = uci.length === 5 ? uci[4] : undefined;

      let move;

      try {
        move = tempChess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion,
        });
      } catch {
        move = null;
      }

      if (!move) {
        return finishWithoutAnimation();
      }

      const expectedPosition = tempChess.fen().split(" ").slice(0, 4).join(" ");
      const targetPosition = targetFen.split(" ").slice(0, 4).join(" ");

      if (expectedPosition !== targetPosition) {
        return finishWithoutAnimation();
      }

      // Keep chess.js at the final puzzle position.
      const finalFen = this.chessGame.fen();
      const finalColor = this.chessGame.turn() === "w" ? "white" : "black";

      this.chessgroundInstance.set({
        movable: { color: undefined },
        fen: preMoveFen,
        turnColor: preMoveFen.split(" ")[1] === "w" ? "white" : "black",
        lastMove: [move.from, move.to],
        animation: { enabled: false },
      });

      // Allow the browser to render the pre-move position and highlights first.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!this.chessgroundInstance) return;

          this.chessgroundInstance.set({
            fen: finalFen,
            turnColor: finalColor,
            animation: { enabled: true, duration: 200 },
          });

          const duration =
            this.chessgroundInstance.state.animation.duration || 200;

          this.openingTimeout = setTimeout(() => {
            this.openingTimeout = null;

            if (!this.chessgroundInstance) return;

            this.chessgroundInstance.set({
              fen: finalFen,
              turnColor: finalColor,
              lastMove: [move.from, move.to],
              movable: {
                color: this.interactive ? finalColor : undefined,
              },
            });

            this.updateDestinations();
            this.updateCheckHighlight();
            this.$emit("opening-complete");
          }, duration + 20);
        });
      });

      return true;
    },
  },
};
</script>

<style scoped>
.chessboard {
  width: min(400px, 100%);
  max-width: 100%;
  aspect-ratio: 1 / 1;
  height: auto;
  box-sizing: border-box;
}

/* Puzzle board: lavender */
.board-puzzle {
  --light-square: #f1edf7;
  --dark-square: #a899c8;
}

/* Tutorial board: sage green */
.board-tutorial {
  --light-square: #f0ead6;
  --dark-square: #8faf8b;
}

/* Apply the selected colours to Chessground squares */
.board-container :deep(.cg-wrap square.light) {
  fill: var(--light-square);
}

.board-container :deep(.cg-wrap square.dark) {
  fill: var(--dark-square);
}

/* Highlight the king's square when in check */
.board-container :deep(.cg-wrap square.check) {
  fill: rgba(255, 0, 0, 0.65);
}
.board-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  user-select: none;
  overflow: hidden;
}

.board-container :deep(.cg-wrap coords) {
  -webkit-user-select: none;
  user-select: none;
  pointer-events: none;
  color: #fff;
  font-weight: 700;
  display: flex;
  position: absolute;
  text-transform: lowercase;
}

.board-container :deep(.cg-wrap coords.ranks) {
  flex-flow: column-reverse;
  width: 0.8em;
  height: 100%;
  right: 0;
  left: auto;
  top: 0;
  transform: translateY(-16px);
}

.board-container :deep(.cg-wrap coords.files) {
  text-align: left;
  flex-flow: row;
  width: 100%;
  height: 1.2em;
  bottom: 0;
  left: 2px;
}

/* Coordinate colors: contrast with their underlying squares */
.board-container :deep(.cg-wrap coords.ranks coord:nth-child(odd)),
.board-container :deep(.cg-wrap coords.files coord:nth-child(even)) {
  color: var(--light-square);
}

.board-container :deep(.cg-wrap coords.ranks coord:nth-child(even)),
.board-container :deep(.cg-wrap coords.files coord:nth-child(odd)) {
  color: var(--dark-square);
}

/* Black orientation: rank-number colors */
.board-container
  :deep(.cg-wrap.orientation-black coords.ranks coord:nth-child(odd)) {
  color: var(--light-square);
}

.board-container
  :deep(.cg-wrap.orientation-black coords.ranks coord:nth-child(even)) {
  color: var(--dark-square);
}

/* Black orientation: file-letter colors */
.board-container
  :deep(.cg-wrap.orientation-black coords.files coord:nth-child(odd)) {
  color: var(--light-square);
}

.board-container
  :deep(.cg-wrap.orientation-black coords.files coord:nth-child(even)) {
  color: var(--dark-square);
}

/* Keep reversed file order */
.board-container :deep(.cg-wrap.orientation-black coords.files) {
  flex-direction: row-reverse;
}

.board-shell {
  position: relative;
  width: 100%;
  display: flex;
  justify-content: center;
}

.promotion-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(35, 28, 48, 0.55);
  border-radius: 4px;
}

.promotion-dialog {
  width: min(90%, 320px);
  padding: 20px 16px;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.25);
  text-align: center;
}

.promotion-choices {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.promotion-choice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 10px 4px;
  border: 2px solid #e5def0;
  border-radius: 10px;
  background: #f8f5fc;
  color: #494256;
  font: inherit;
  font-size: 0.7rem;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.promotion-choice:hover {
  background: #eee7f8;
  border-color: #a899c8;
}

.promotion-piece {
  font-size: 2.2rem;
  line-height: 1;
}

.promotion-cancel {
  margin-top: 14px;
  padding: 7px 18px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #74658e;
  font: inherit;
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
}

.promotion-cancel:hover {
  background: #f3eff8;
}
</style>
