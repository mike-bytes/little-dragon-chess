import { createApp } from "vue";
import App from "./App.vue";
import { registerServiceWorker } from "./pwa/registerServiceWorker";

import "chessground/assets/chessground.base.css";
import "chessground/assets/chessground.brown.css";
import "chessground/assets/chessground.cburnett.css";
import "@/styles/styles.css";
import "@/styles/board-theme.scss";

const app = createApp(App);

app.mount("#app");

registerServiceWorker();
