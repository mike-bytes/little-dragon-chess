<template>
  <div
    v-if="show"
    class="modal-overlay"
    role="presentation"
    @click.self="$emit('stay')"
  >
    <section
      class="confirmation-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-modal-title"
      aria-describedby="exit-modal-description"
    >
      <img
        class="modal-dragon-avatar"
        :src="currentDragonImage"
        :alt="`${currentDragonName} dragon`"
      >

      <h2 id="exit-modal-title">
        Leaving Dragonland?
      </h2>

      <p id="exit-modal-description">
        Are you sure you want to leave Little Dragon Chess?
      </p>

      <div class="modal-actions">
        <button
          class="stay-button"
          type="button"
          @click="$emit('stay')"
        >
          Stay
        </button>

        <button
          class="exit-button"
          type="button"
          @click="$emit('exit')"
        >
          Exit
        </button>
      </div>
    </section>
  </div>
</template>

<script>
import { DRAGON_EVOLUTION_STAGES } from "@/constants/dragonProfile.js";

export default {
  name: "ExitConfirmationModal",

  props: {
    show: {
      type: Boolean,
      default: false,
    },

    profile: {
      type: Object,
      required: true,
    },
  },

  emits: ["stay", "exit"],

  computed: {
    currentDragonStage() {
      const index = this.profile?.selectedStageIndex ?? 0;

      return DRAGON_EVOLUTION_STAGES[index] ?? DRAGON_EVOLUTION_STAGES[0];
    },

    currentDragonImage() {
      return this.currentDragonStage.image;
    },

    currentDragonName() {
      return this.currentDragonStage.name;
    },
  },
};
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgb(35 27 48 / 55%);
  backdrop-filter: blur(3px);
}

.confirmation-modal {
  width: 100%;
  max-width: 360px;
  box-sizing: border-box;
  padding: 28px 24px;
  border: 2px solid #e9dff3;
  border-radius: 24px;
  background: #fffafd;
  box-shadow: 0 12px 40px rgb(35 27 48 / 20%);
  text-align: center;
}

.modal-dragon-avatar {
  display: block;
  width: 100px;
  height: 100px;
  margin: 0 auto 12px;
  object-fit: contain;
}

.confirmation-modal h2 {
  margin: 0 0 10px;
  color: #594477;
  font-size: 23px;
  font-weight: 800;
}

.confirmation-modal p {
  margin: 0;
  color: #746b7d;
  font-size: 15px;
  line-height: 1.5;
}

.modal-actions {
  display: flex;
  gap: 12px;
  margin-top: 24px;
}

.modal-actions button {
  flex: 1;
  min-height: 44px;
  padding: 10px 16px;
  border: none;
  border-radius: 14px;
  font: inherit;
  font-size: 15px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.15s ease, opacity 0.15s ease;
}

.modal-actions button:hover {
  transform: translateY(-1px);
}

.modal-actions button:focus-visible {
  outline: 3px solid #9b7bc4;
  outline-offset: 3px;
}

.stay-button {
  background: #eee5f7;
  color: #594477;
}

.exit-button {
  background: #8b6ab1;
  color: white;
}

@media (max-width: 380px) {
  .confirmation-modal {
    padding: 24px 18px;
  }

  .confirmation-modal h2 {
    font-size: 21px;
  }

  .modal-dragon-avatar {
    width: 88px;
    height: 88px;
  }
}
</style>
