import { createApp } from "vue";
import App from "./App.vue";
import { registerServiceWorker } from "./pwa/registerServiceWorker";
import { useOrientationLock } from "./services/orientationLockService";

import "chessground/assets/chessground.base.css";
import "chessground/assets/chessground.brown.css";
import "chessground/assets/chessground.cburnett.css";
import "@/styles/styles.css";
import "@/styles/board-theme.scss";

const app = createApp(App);

// --- Fix for Android Chrome incognito viewport ---
// On some Android Chrome versions (especially incognito), window.innerHeight
// doesn't reliably account for the browser chrome when the address bar
// auto-hides/shows. window.visualViewport.height provides a more accurate
// measure of the visible viewport and fires visualviewportresize events
// on address bar changes.
//
// Strategy: use visualViewport.height as the primary source, fall back
// to innerHeight. This ensures --vh correctly reflects the actual visible
// height for:
//   - calc(var(--vh, 1vh) * 100) on .app
//   - Height cascading to .dragonland-screen → .map
//   - Safe-area handling via env(safe-area-inset-*) in App.vue
const setVh = () => {
  let height;
  if (window.visualViewport) {
    height = window.visualViewport.height;
  } else {
    height = window.innerHeight;
  }
  document.documentElement.style.setProperty("--vh", `${height * 0.01}px`);
};

setVh();

// visualViewport resize event for address bar auto-hide/show on mobile
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", setVh);
}

// Traditional resize/orientation events as fallback
window.addEventListener("resize", setVh);
window.addEventListener("orientationchange", setVh);

// --- Best-effort portrait orientation lock ---
// Attempt to lock the screen to portrait after the app has mounted and
// the document is visible.  All errors are swallowed so the app continues
// normally regardless of whether the lock succeeds.
const orientationLock = useOrientationLock();

// Mount the app.
app.mount("#app");

// Initialize orientation lock after the app is mounted so the DOM is ready.
orientationLock.initialize();

// Register the service worker.
registerServiceWorker();