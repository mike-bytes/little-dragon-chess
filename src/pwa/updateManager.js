import { SERVICE_WORKER_UPDATE_EVENT } from "./registerServiceWorker.js";

export const UPDATE_LOCK_KEY = "little-dragon-chess:update-lock";
export const UPDATE_CHANNEL_NAME = "little-dragon-chess:updates";
export const UPDATE_TAB_ID_KEY = "little-dragon-chess:update-tab-id";
export const UPDATE_LOCK_TTL = 15000;

const LESSON_SCREENS = new Set(["lesson", "puzzle", "professor"]);

const INITIAL_STATE = {
  available: false,
  applying: false,
  deferred: false,
  deferredReason: null,
  error: null,
};

export function isLessonScreen(screen) {
  return LESSON_SCREENS.has(screen);
}

export function getUpdateBlocker({ currentScreen, musicEnabled } = {}) {
  if (isLessonScreen(currentScreen)) return "lesson";
  // Applying an update reloads the page. On Android the reload can change
  // the dynamic viewport height the Dragonland map is sized from, so defer
  // it until the user leaves the map instead of resizing it under them.
  if (currentScreen === "dragonland") return "dragonland";
  if (musicEnabled) return "music";
  return null;
}

export function readUpdateLock(storage, now = Date.now()) {
  if (!storage) return null;

  try {
    const raw = storage.getItem(UPDATE_LOCK_KEY);
    if (!raw) return null;

    const lock = JSON.parse(raw);
    if (!lock || typeof lock.tabId !== "string" || lock.expiresAt <= now) {
      return null;
    }

    return lock;
  } catch {
    return null;
  }
}

export function acquireUpdateLock(
  storage,
  tabId,
  now = Date.now(),
  ttl = UPDATE_LOCK_TTL
) {
  if (!storage) return true;

  const existing = readUpdateLock(storage, now);
  if (existing && existing.tabId !== tabId) return false;

  try {
    storage.setItem(
      UPDATE_LOCK_KEY,
      JSON.stringify({ tabId, expiresAt: now + ttl })
    );
    return true;
  } catch {
    return true;
  }
}

export function releaseUpdateLock(storage, tabId) {
  if (!storage) return;

  try {
    const lock = readUpdateLock(storage);
    if (lock?.tabId === tabId) {
      storage.removeItem(UPDATE_LOCK_KEY);
    }
  } catch {
    // Storage may be unavailable (private mode); the lock simply expires.
  }
}

function createTabId() {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Keeps one identity per browser tab across reloads, so a tab that just
 * updated can reuse its own lock instead of waiting for it to expire.
 */
export function getUpdateTabId(storage) {
  if (!storage) return createTabId();

  try {
    const existing = storage.getItem(UPDATE_TAB_ID_KEY);
    if (existing) return existing;

    const tabId = createTabId();
    storage.setItem(UPDATE_TAB_ID_KEY, tabId);
    return tabId;
  } catch {
    return createTabId();
  }
}

/**
 * Coordinates a user-approved service worker update.
 *
 * The manager deliberately never reloads on its own: a reload only happens
 * after the user chose Update, the app is in a safe state, and this tab owns
 * the cross-tab update lock.
 */
export class ServiceWorkerUpdateManager {
  constructor({
    getBlocker = () => null,
    onStateChange = () => {},
    reload = () => window.location.reload(),
    serviceWorker = typeof navigator !== "undefined"
      ? navigator.serviceWorker
      : null,
    eventTarget = typeof window !== "undefined" ? window : null,
    storage = null,
    broadcast = null,
    tabId = createTabId(),
    now = () => Date.now(),
    setTimeoutFn = (callback, delay) => setTimeout(callback, delay),
    clearTimeoutFn = (id) => clearTimeout(id),
    controllerChangeTimeout = 10000,
  } = {}) {
    this.getBlocker = getBlocker;
    this.onStateChange = onStateChange;
    this.reload = reload;
    this.serviceWorker = serviceWorker;
    this.eventTarget = eventTarget;
    this.storage = storage;
    this.broadcast = broadcast;
    this.tabId = tabId;
    this.now = now;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.controllerChangeTimeout = controllerChangeTimeout;

    this.state = { ...INITIAL_STATE };
    this.waitingWorker = null;
    this.handledWorker = null;
    this.updateRequested = false;
    this.activationRequested = false;
    this.controllerChanged = false;
    this.reloadStarted = false;
    this.started = false;
    this.destroyed = false;
    this.controllerTimeout = null;

    this.handleUpdateEvent = this.handleUpdateEvent.bind(this);
    this.handleControllerChange = this.handleControllerChange.bind(this);
    this.handleBroadcastMessage = this.handleBroadcastMessage.bind(this);
  }

  start() {
    if (this.started || this.destroyed) return;

    this.started = true;
    this.eventTarget?.addEventListener?.(
      SERVICE_WORKER_UPDATE_EVENT,
      this.handleUpdateEvent
    );
    this.serviceWorker?.addEventListener?.(
      "controllerchange",
      this.handleControllerChange
    );
    this.broadcast?.addEventListener?.("message", this.handleBroadcastMessage);
  }

  destroy() {
    if (this.destroyed) return;

    this.destroyed = true;
    this.clearControllerTimeout();
    this.eventTarget?.removeEventListener?.(
      SERVICE_WORKER_UPDATE_EVENT,
      this.handleUpdateEvent
    );
    this.serviceWorker?.removeEventListener?.(
      "controllerchange",
      this.handleControllerChange
    );
    this.broadcast?.removeEventListener?.(
      "message",
      this.handleBroadcastMessage
    );
    this.broadcast?.close?.();
  }

  setState(patch) {
    this.state = { ...this.state, ...patch };

    if (!this.destroyed) {
      this.onStateChange({ ...this.state });
    }
  }

  handleUpdateEvent(event) {
    this.handleUpdateAvailable(event?.detail?.registration);
  }

  handleUpdateAvailable(registration) {
    if (!registration || this.destroyed || this.reloadStarted) return;

    const worker = registration.waiting;
    if (!worker || worker === this.handledWorker) return;

    this.handledWorker = worker;
    this.waitingWorker = worker;
    this.updateRequested = false;
    this.activationRequested = false;
    this.controllerChanged = false;

    this.setState({
      ...INITIAL_STATE,
      available: true,
    });
  }

  dismiss() {
    // Once SKIP_WAITING has been sent the worker is activating; a dismissal
    // cannot safely cancel that. Deferred updates can still be cancelled.
    if (this.activationRequested) return;

    this.updateRequested = false;
    this.setState({
      available: false,
      applying: false,
      deferred: false,
      deferredReason: null,
    });
  }

  requestUpdate() {
    if (!this.waitingWorker || this.reloadStarted) return;

    this.updateRequested = true;
    this.setState({ available: true, applying: true });
    this.maybeApplyPendingUpdate();
  }

  /**
   * Called whenever screen, lesson or music state changes. Applies an update
   * the user already approved once no blocker (lesson, Dragonland, music)
   * applies.
   */
  maybeApplyPendingUpdate() {
    if (!this.updateRequested || this.reloadStarted) return;

    const blocker = this.getBlocker();

    if (blocker) {
      this.setState({
        available: true,
        applying: true,
        deferred: true,
        deferredReason: blocker,
      });
      return;
    }

    this.setState({
      available: true,
      applying: true,
      deferred: false,
      deferredReason: null,
    });

    if (this.controllerChanged) {
      this.finishReload();
      return;
    }

    this.applyWaitingWorker();
  }

  applyWaitingWorker() {
    if (this.activationRequested || this.reloadStarted) return;

    if (!this.waitingWorker) {
      if (this.controllerChanged) this.finishReload();
      return;
    }

    if (!acquireUpdateLock(this.storage, this.tabId, this.now())) {
      // Another tab is already applying this update. Let its broadcast or the
      // controllerchange event clear this tab without a competing reload.
      this.updateRequested = false;
      this.setState({
        available: false,
        applying: false,
        deferred: false,
        deferredReason: null,
      });
      return;
    }

    this.activationRequested = true;
    this.startControllerTimeout();

    try {
      this.waitingWorker.postMessage({ type: "SKIP_WAITING" });
    } catch {
      this.activationRequested = false;
      this.clearControllerTimeout();
      releaseUpdateLock(this.storage, this.tabId);
      this.setState({
        applying: false,
        error: "The update could not be started. Please try again.",
      });
    }
  }

  startControllerTimeout() {
    this.clearControllerTimeout();
    this.controllerTimeout = this.setTimeoutFn(() => {
      this.controllerTimeout = null;
      if (this.reloadStarted) return;

      this.setState({
        applying: false,
        error: "The update is taking longer than expected.",
      });
    }, this.controllerChangeTimeout);
  }

  clearControllerTimeout() {
    if (this.controllerTimeout === null) return;

    this.clearTimeoutFn(this.controllerTimeout);
    this.controllerTimeout = null;
  }

  handleControllerChange() {
    this.controllerChanged = true;
    this.clearControllerTimeout();

    if (this.reloadStarted) return;

    if (!this.updateRequested) {
      // Another tab activated the new worker. Never reload this tab on its
      // behalf; it will pick up the new version on its next navigation.
      this.waitingWorker = null;
      this.setState({
        available: false,
        applying: false,
        deferred: false,
        deferredReason: null,
      });
      return;
    }

    const blocker = this.getBlocker();
    if (blocker) {
      this.setState({
        available: true,
        applying: true,
        deferred: true,
        deferredReason: blocker,
      });
      return;
    }

    this.finishReload();
  }

  finishReload() {
    if (this.reloadStarted) return;

    this.reloadStarted = true;
    this.clearControllerTimeout();
    this.setState({
      available: false,
      applying: false,
      deferred: false,
      deferredReason: null,
    });
    this.broadcast?.postMessage?.({
      type: "update-applied",
      tabId: this.tabId,
    });
    this.reload();
  }

  handleBroadcastMessage(event) {
    const data = event?.data;

    if (
      !data ||
      data.type !== "update-applied" ||
      data.tabId === this.tabId ||
      this.reloadStarted
    ) {
      return;
    }

    // Another tab completed the update. Do not reload here as well.
    this.updateRequested = false;
    this.waitingWorker = null;
    this.setState({
      available: false,
      applying: false,
      deferred: false,
      deferredReason: null,
    });
  }
}
