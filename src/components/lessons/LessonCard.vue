<template>
  <section
    class="lesson-card"
    :style="cardStyle"
  >
    <header
      v-if="$slots.header"
      class="lesson-card-header"
    >
      <slot name="header" />
    </header>

    <div
      v-if="$slots.default"
      class="lesson-card-content"
    >
      <slot name="default" />
    </div>

    <footer
      v-if="$slots.footer"
      class="lesson-card-footer"
    >
      <slot name="footer" />
    </footer>
  </section>
</template>

<script>
export default {
  name: 'LessonCard',

  props: {
    width: {
      type: String,
      default: '100%',
    },
    maxWidth: {
      type: String,
      default: '400px',
    },
    minHeight: {
      type: String,
      default: '0',
    },
    margin: {
      type: String,
      default: '16px auto 20px',
    },
    padding: {
      type: String,
      default: '8px 14px',
    },
    borderRadius: {
      type: String,
      default: '18px',
    },
    background: {
      type: String,
      default: 'rgb(255 255 255 / 94%)',
    },
    border: {
      type: String,
      default: '1px solid rgb(238 224 240 / 90%)',
    },
    shadow: {
      type: String,
      default: '0 3px 12px rgb(65 46 85 / 20%)',
    },
    layout: {
      type: String,
      default: 'flex',
    },
    flexDirection: {
      type: String,
      default: 'column',
    },
    gridTemplateColumns: {
      type: String,
      default: 'none',
    },
    alignItems: {
      type: String,
      default: 'stretch',
    },
    columnGap: {
      type: String,
      default: '0',
    },
    contentDisplay: {
      type: String,
      default: 'block',
    },
  },

  computed: {
    cardStyle() {
      return {
        '--lc-width': this.width,
        '--lc-max-width': this.maxWidth,
        '--lc-min-height': this.minHeight,
        '--lc-margin': this.margin,
        '--lc-padding': this.padding,
        '--lc-border-radius': this.borderRadius,
        '--lc-background': this.background,
        '--lc-border': this.border,
        '--lc-shadow': this.shadow,
        '--lc-layout': this.layout,
        '--lc-flex-direction': this.flexDirection,
        '--lc-grid-template-columns': this.gridTemplateColumns,
        '--lc-align-items': this.alignItems,
        '--lc-column-gap': this.columnGap,
        '--lc-content-display': this.contentDisplay,
      };
    },
  },
};
</script>

<style scoped>
.lesson-card {
  position: relative;
  width: var(--lc-width, 100%);
  max-width: var(--lc-max-width, 400px);
  min-height: var(--lc-min-height, 0);
  box-sizing: border-box;
  display: var(--lc-layout, flex);
  flex-direction: var(--lc-flex-direction, column);
  grid-template-columns: var(--lc-grid-template-columns, none);
  align-items: var(--lc-align-items, stretch);
  column-gap: var(--lc-column-gap, 0);
  gap: 8px;
  margin: var(--lc-margin, 16px auto 20px);
  padding: var(--lc-padding, 8px 14px);
  border-radius: var(--lc-border-radius, 18px);
  background: var(--lc-background, rgb(255 255 255 / 94%));
  border: var(--lc-border, 1px solid rgb(238 224 240 / 90%));
  box-shadow: var(--lc-shadow, 0 3px 12px rgb(65 46 85 / 20%));
  backdrop-filter: blur(5px);
}

.lesson-card-header,
.lesson-card-content,
.lesson-card-footer {
  min-width: 0;
}

.lesson-card-content {
  display: var(--lc-content-display, block);
}
</style>