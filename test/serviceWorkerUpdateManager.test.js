import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SERVICE_WORKER_UPDATE_EVENT } from '../src/pwa/registerServiceWorker.js';
import {
  acquireUpdateLock,
  getUpdateBlocker,
  getUpdateTabId,
  readUpdateLock,
  ServiceWorkerUpdateManager,
  UPDATE_LOCK_KEY,
} from '../src/pwa/updateManager.js';

class FakeEventTarget {
  constructor() {
    this.listeners = new Map();
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(handler);
  }

  removeEventListener(type, handler) {
    this.listeners.get(type)?.delete(handler);
  }

  dispatch(type, event = {}) {
    for (const handler of this.listeners.get(type) ?? []) {
      handler(event);
    }
  }
}

class FakeBroadcastChannel extends FakeEventTarget {
  constructor() {
    super();
    this.messages = [];
  }

  postMessage(message) {
    this.messages.push(message);
  }

  close() {}
}

function createStorage() {
  const entries = new Map();

  return {
    entries,
    getItem(key) {
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      entries.set(key, String(value));
    },
    removeItem(key) {
      entries.delete(key);
    },
  };
}

function createWorker() {
  return {
    messages: [],
    postMessage(message) {
      this.messages.push(message);
    },
  };
}

function createManager(overrides = {}) {
  const serviceWorker = new FakeEventTarget();
  const eventTarget = new FakeEventTarget();
  const broadcast = new FakeBroadcastChannel();
  const storage = createStorage();
  const states = [];
  let blocker = null;
  let reloads = 0;
  let timeoutCallback = null;

  const manager = new ServiceWorkerUpdateManager({
    serviceWorker,
    eventTarget,
    broadcast,
    storage,
    tabId: 'tab-a',
    now: () => 1000,
    getBlocker: () => blocker,
    onStateChange: (state) => states.push(state),
    reload: () => {
      reloads += 1;
    },
    setTimeoutFn: (callback) => {
      timeoutCallback = callback;
      return 1;
    },
    clearTimeoutFn: () => {
      timeoutCallback = null;
    },
    ...overrides,
  });

  manager.start();

  return {
    manager,
    serviceWorker,
    eventTarget,
    broadcast,
    storage,
    states,
    get reloads() {
      return reloads;
    },
    get timeoutCallback() {
      return timeoutCallback;
    },
    setBlocker(value) {
      blocker = value;
    },
  };
}

describe('service worker update manager', () => {
  it('detects an available update from the existing update event', () => {
    const harness = createManager();
    const worker = createWorker();
    const registration = { waiting: worker };

    harness.manager.start();
    harness.eventTarget.dispatch(SERVICE_WORKER_UPDATE_EVENT, {
      detail: { registration },
    });

    assert.equal(harness.manager.state.available, true);
    assert.equal(harness.manager.waitingWorker, worker);
  });

  it('shows a notification once per update and can dismiss it', () => {
    const harness = createManager();
    const registration = { waiting: createWorker() };

    harness.manager.handleUpdateAvailable(registration);
    assert.equal(harness.manager.state.available, true);
    assert.equal(harness.states.length, 1);

    // The same worker must not produce another notification.
    harness.manager.handleUpdateAvailable(registration);
    assert.equal(harness.states.length, 1);

    harness.manager.dismiss();
    assert.equal(harness.manager.state.available, false);

    // Dismissal lasts for this page session; a later visit receives the same
    // waiting event again through a fresh manager.
    const nextVisit = createManager();
    nextVisit.manager.handleUpdateAvailable(registration);
    assert.equal(nextVisit.manager.state.available, true);

    // A genuinely new update is shown again in the same session.
    harness.manager.handleUpdateAvailable({ waiting: createWorker() });
    assert.equal(harness.manager.state.available, true);
  });

  it('applies an update only after the user approves it', () => {
    const harness = createManager();
    const worker = createWorker();

    harness.manager.handleUpdateAvailable({ waiting: worker });
    assert.deepEqual(worker.messages, []);

    harness.manager.requestUpdate();
    assert.deepEqual(worker.messages, [{ type: 'SKIP_WAITING' }]);
    assert.equal(harness.reloads, 0);

    harness.serviceWorker.dispatch('controllerchange');

    assert.equal(harness.reloads, 1);
    assert.equal(harness.broadcast.messages[0].type, 'update-applied');
  });

  it('defers an approved update while a lesson is active', () => {
    const harness = createManager();
    const worker = createWorker();

    harness.setBlocker('lesson');
    harness.manager.handleUpdateAvailable({ waiting: worker });
    harness.manager.requestUpdate();

    assert.deepEqual(worker.messages, []);
    assert.equal(harness.manager.state.deferred, true);
    assert.equal(harness.manager.state.deferredReason, 'lesson');

    harness.manager.maybeApplyPendingUpdate();
    assert.deepEqual(worker.messages, []);
  });

  it('defers an approved update while music is playing', () => {
    const harness = createManager();
    const worker = createWorker();

    harness.setBlocker('music');
    harness.manager.handleUpdateAvailable({ waiting: worker });
    harness.manager.requestUpdate();

    assert.deepEqual(worker.messages, []);
    assert.equal(harness.manager.state.deferred, true);
    assert.equal(harness.manager.state.deferredReason, 'music');
  });

  it('applies a pending update when it becomes safe', () => {
    const harness = createManager();
    const worker = createWorker();

    harness.setBlocker('lesson');
    harness.manager.handleUpdateAvailable({ waiting: worker });
    harness.manager.requestUpdate();

    harness.setBlocker('music');
    harness.manager.maybeApplyPendingUpdate();
    assert.deepEqual(worker.messages, []);

    harness.setBlocker(null);
    harness.manager.maybeApplyPendingUpdate();

    assert.deepEqual(worker.messages, [{ type: 'SKIP_WAITING' }]);
    assert.equal(harness.manager.state.deferred, false);
  });

  it('waits for a safe moment before reloading after a controller change', () => {
    const harness = createManager();

    harness.setBlocker('lesson');
    harness.manager.handleUpdateAvailable({ waiting: createWorker() });
    harness.manager.requestUpdate();

    harness.serviceWorker.dispatch('controllerchange');
    assert.equal(harness.reloads, 0);
    assert.equal(harness.manager.state.deferredReason, 'lesson');

    harness.setBlocker(null);
    harness.manager.maybeApplyPendingUpdate();

    assert.equal(harness.reloads, 1);
  });

  it('does not reload a tab when another tab activated the update', () => {
    const harness = createManager();

    harness.manager.handleUpdateAvailable({ waiting: createWorker() });
    harness.serviceWorker.dispatch('controllerchange');

    assert.equal(harness.reloads, 0);
    assert.equal(harness.manager.state.available, false);
  });

  it('does not start a second update when another tab holds the lock', () => {
    const harness = createManager();
    const worker = createWorker();

    harness.storage.setItem(
      UPDATE_LOCK_KEY,
      JSON.stringify({ tabId: 'tab-b', expiresAt: 2000 })
    );

    harness.manager.handleUpdateAvailable({ waiting: worker });
    harness.manager.requestUpdate();

    assert.deepEqual(worker.messages, []);
    assert.equal(harness.reloads, 0);
    assert.equal(harness.manager.state.available, false);
  });

  it('clears the notification on another tab broadcast without reloading', () => {
    const harness = createManager();

    harness.manager.handleUpdateAvailable({ waiting: createWorker() });
    harness.broadcast.dispatch('message', {
      data: { type: 'update-applied', tabId: 'tab-b' },
    });

    assert.equal(harness.manager.state.available, false);
    assert.equal(harness.reloads, 0);
  });

  it('ignores its own broadcast message', () => {
    const harness = createManager();

    harness.manager.handleUpdateAvailable({ waiting: createWorker() });
    harness.broadcast.dispatch('message', {
      data: { type: 'update-applied', tabId: 'tab-a' },
    });

    assert.equal(harness.manager.state.available, true);
  });

  it('prevents reload loops and duplicate activation requests', () => {
    const harness = createManager();
    const worker = createWorker();

    harness.manager.handleUpdateAvailable({ waiting: worker });
    harness.manager.requestUpdate();
    harness.manager.requestUpdate();

    assert.deepEqual(worker.messages, [{ type: 'SKIP_WAITING' }]);

    harness.serviceWorker.dispatch('controllerchange');
    harness.serviceWorker.dispatch('controllerchange');
    harness.serviceWorker.dispatch('controllerchange');

    assert.equal(harness.reloads, 1);
  });

  it('defers an approved update while Dragonland is active', () => {
    const harness = createManager();
    const worker = createWorker();

    harness.setBlocker('dragonland');
    harness.manager.handleUpdateAvailable({ waiting: worker });
    harness.manager.requestUpdate();

    assert.deepEqual(worker.messages, []);
    assert.equal(harness.reloads, 0);
    assert.equal(harness.manager.state.deferred, true);
    assert.equal(harness.manager.state.deferredReason, 'dragonland');

    harness.manager.maybeApplyPendingUpdate();
    assert.deepEqual(worker.messages, []);
    assert.equal(harness.reloads, 0);
  });

  it('applies a pending update after leaving Dragonland', () => {
    const harness = createManager();
    const worker = createWorker();

    harness.setBlocker('dragonland');
    harness.manager.handleUpdateAvailable({ waiting: worker });
    harness.manager.requestUpdate();
    assert.deepEqual(worker.messages, []);

    // Leaving the map for a lesson keeps deferring (lesson blocker).
    harness.setBlocker('lesson');
    harness.manager.maybeApplyPendingUpdate();
    assert.deepEqual(worker.messages, []);
    assert.equal(harness.manager.state.deferredReason, 'lesson');

    // Leaving Dragonland for a non-blocked screen applies the update.
    harness.setBlocker(null);
    harness.manager.maybeApplyPendingUpdate();

    assert.deepEqual(worker.messages, [{ type: 'SKIP_WAITING' }]);
    assert.equal(harness.manager.state.deferred, false);

    harness.serviceWorker.dispatch('controllerchange');
    assert.equal(harness.reloads, 1);
  });

  it('does not reload on Dragonland after a controller change', () => {
    const harness = createManager();

    harness.setBlocker('dragonland');
    harness.manager.handleUpdateAvailable({ waiting: createWorker() });
    harness.manager.requestUpdate();

    harness.serviceWorker.dispatch('controllerchange');
    assert.equal(harness.reloads, 0);
    assert.equal(harness.manager.state.deferredReason, 'dragonland');

    harness.setBlocker(null);
    harness.manager.maybeApplyPendingUpdate();

    assert.equal(harness.reloads, 1);
  });

  it('recognizes lesson, dragonland and music blockers independently', () => {
    assert.equal(getUpdateBlocker({ currentScreen: 'lesson' }), 'lesson');
    assert.equal(getUpdateBlocker({ currentScreen: 'puzzle' }), 'lesson');
    assert.equal(getUpdateBlocker({ currentScreen: 'professor' }), 'lesson');
    assert.equal(
      getUpdateBlocker({ currentScreen: 'dragonland' }),
      'dragonland'
    );
    assert.equal(
      getUpdateBlocker({ currentScreen: 'dragonland', musicEnabled: true }),
      'dragonland'
    );
    assert.equal(
      getUpdateBlocker({ currentScreen: 'dragon-profile', musicEnabled: true }),
      'music'
    );
    assert.equal(getUpdateBlocker({ currentScreen: 'dragon-profile' }), null);
  });

  it('expires an abandoned cross-tab lock', () => {
    const storage = createStorage();

    assert.equal(acquireUpdateLock(storage, 'tab-a', 1000, 500), true);
    assert.equal(acquireUpdateLock(storage, 'tab-b', 1200, 500), false);
    assert.equal(acquireUpdateLock(storage, 'tab-b', 1600, 500), true);
    assert.equal(readUpdateLock(storage, 1600).tabId, 'tab-b');
  });

  it('keeps a stable tab identity across reloads', () => {
    const storage = createStorage();

    const first = getUpdateTabId(storage);
    const second = getUpdateTabId(storage);

    assert.equal(first, second);
    assert.equal(getUpdateTabId(createStorage()) === first, false);
  });
});
