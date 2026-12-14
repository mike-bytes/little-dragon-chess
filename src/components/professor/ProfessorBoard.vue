<template>
  <div class="professor-board">
    <ChessBoard
      :starting-fen="fen"
      :orientation="orientation"
      :interactive="false"
      board-theme="tutorial"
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
    orientation: {
      type: String,
      default: "white",
      validator: (value) => ["white", "black"].includes(value),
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

@media (max-width: 680px) {
  .professor-board {
    width: min(100%, 78vw, 42vh);
    margin: 0 auto;
  }
}
</style>
