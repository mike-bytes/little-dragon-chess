<template>
  <div class="professor-board">
    <ChessBoard
      ref="chessBoard"
      :starting-fen="fen"
      :pre-move-fen="preMoveFen"
      :initial-move="initialMove"
      :orientation="orientation"
      :interactive="false"
      board-theme="tutorial"
      @board-ready="handleBoardReady"
    />
  </div>
</template>

<script>
import ChessBoard from "@/components/ChessBoard.vue";

export default {
  name: "ProfessorBoard",

  components: {
    ChessBoard,
  },

  props: {
    fen: {
      type: String,
      required: true,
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
      validator: (value) => ["white", "black"].includes(value),
    },
  },

  emits: ["opening-started"],

  data() {
    return {
      openingStarted: false,
    };
  },

  methods: {
    handleBoardReady() {
      if (this.openingStarted || !this.initialMove || !this.preMoveFen) {
        return;
      }

      const initialMove = this.initialMove;
      const preMoveFen = this.preMoveFen;
      const targetFen = this.fen;

      this.openingStarted = true;
      this.$emit("opening-started");

      this.$refs.chessBoard.playOpeningMove(initialMove, preMoveFen, targetFen);
    },
  },
};
</script>

<style scoped>
.professor-board {
  display: flex;
  justify-content: center;
  width: 100%;
  min-width: 0;
}
</style>
