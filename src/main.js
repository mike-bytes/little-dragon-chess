import { createApp } from "vue";
import App from "./App.vue";
import { registerServiceWorker } from "./pwa/registerServiceWorker";

import "chessground/assets/chessground.base.css";
import "chessground/assets/chessground.brown.css";
import "chessground/assets/chessground.cburnett.css";
import "@/styles/styles.css";
import "@/styles/board-theme.scss";

const app = createApp(App);

// --- Fix for Android Chrome 100dvh bug ---
// On some Android Chrome versions, 100dvh doesn't properly account for
// the browser chrome (address bar), especially when it auto-hides/shows.
// This dynamically sets the --vh CSS variable so the layout can use
// calc(var(--vh, 1vh) * 100) for a reliably measured height.
const setVh = () => {
  const vh = window.innerHeight * 0.01;
  document.documentElement.style.setProperty("--vh", `${vh}px`);
};
setVh();
window.addEventListener("resize", setVh);
window.addEventListener("orientationchange", setVh);
// ----------------------------------------

app.mount("#app");

registerServiceWorker();
