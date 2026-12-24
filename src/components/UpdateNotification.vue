<template>
  <aside
    v-if="visible"
    class="update-notification"
    role="status"
    aria-live="polite"
    aria-atomic="true"
    aria-labelledby="update-notification-title"
  >
    <div class="update-notification__body">
      <span
        class="update-notification__icon"
        aria-hidden="true"
      >✦</span>

      <div class="update-notification__copy">
        <p
          id="update-notification-title"
          class="update-notification__title"
        >
          {{ title }}
        </p>
        <p class="update-notification__message">
          {{ message }}
        </p>
      </div>
    </div>

    <div class="update-notification__actions">
      <button
        v-if="canUpdate"
        class="update-notification__button update-notification__button--primary"
        type="button"
        @click="$emit('update')"
      >
        Update
      </button>

      <button
        v-if="canDismiss"
        class="update-notification__button update-notification__button--secondary"
        type="button"
        @click="$emit('dismiss')"
      >
        Later
      </button>
    </div>
  </aside>
</template>

<script>
export default {
  name: "UpdateNotification",

  props: {
    state: {
      type: Object,
      default: () => ({}),
    },
  },

  emits: ["update", "dismiss"],

  computed: {
    visible() {
      return Boolean(this.state?.available);
    },

    isDeferred() {
      return Boolean(this.state?.deferred);
    },

    isActivating() {
      return Boolean(this.state?.applying && !this.state?.deferred);
    },

    canUpdate() {
      return !this.isDeferred && !this.isActivating;
    },

    canDismiss() {
      return !this.isActivating;
    },

    title() {
      if (this.isDeferred) return "Update ready";
      if (this.isActivating) return "Updating Little Dragon";
      return "A new version is ready";
    },

    message() {
      if (this.state?.error) return this.state.error;
      if (this.isDeferred && this.state?.deferredReason === "lesson") {
        return "We'll refresh when your lesson is finished.";
      }
      if (this.isDeferred && this.state?.deferredReason === "music") {
        return "We'll refresh when the music stops.";
      }
      if (this.isDeferred && this.state?.deferredReason === "dragonland") {
        return "We'll refresh when you leave the Dragonland map.";
      }
      if (this.isActivating) return "Finishing the update…";
      return "Update now for the latest lessons and fixes.";
    },
  },
};
</script>

<style scoped>
.update-notification {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 9000;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(360px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 14px 16px;
  border: 2px solid #e9dff3;
  border-radius: 18px;
  background: #fffafd;
  box-shadow: 0 10px 30px rgb(35 27 48 / 18%);
  color: #494256;
  font-family: "Nunito", "Arial Rounded MT Bold", Arial, sans-serif;
}

.update-notification__body {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.update-notification__icon {
  flex-shrink: 0;
  font-size: 18px;
  line-height: 1.3;
  color: #8b6ab1;
}

.update-notification__copy {
  min-width: 0;
}

.update-notification__title {
  margin: 0;
  color: #594477;
  font-size: 15px;
  font-weight: 800;
  line-height: 1.3;
}

.update-notification__message {
  margin: 3px 0 0;
  color: #746b7d;
  font-size: 13px;
  line-height: 1.4;
}

.update-notification__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.update-notification__button {
  min-height: 44px;
  padding: 8px 16px;
  border: none;
  border-radius: 12px;
  font: inherit;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.15s ease, opacity 0.15s ease;
}

.update-notification__button:hover {
  transform: translateY(-1px);
}

.update-notification__button:focus-visible {
  outline: 3px solid #9b7bc4;
  outline-offset: 2px;
}

.update-notification__button--primary {
  background: #8b6ab1;
  color: #fff;
}

.update-notification__button--secondary {
  background: #eee5f7;
  color: #594477;
}

@media (max-width: 650px) {
  .update-notification {
    right: 12px;
    bottom: 12px;
    width: calc(100vw - 24px);
    padding: 12px 14px;
  }
}
</style>
