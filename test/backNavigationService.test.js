import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBackNavigationController,
  initialBackStack,
  isStandaloneMode,
} from '../src/services/backNavigationService.js';
import { getUpdateBlocker } from '../src/pwa/updateManager.js';

// Minimal synchronous History-like fake: entries + pointer, popstate is
// delivered synchronously to the controller, like the real event loop's
// dispatch but without the async hop. `back()`/`forward()` at the ends of
// the stack record an "exit attempt" instead of moving.
class FakeHistory {
  constructor(initialEntries = [null]) {
    this.entries = initialEntries.map((state) => ({ state }));
    this.index = this.entries.length - 1;
    this.exitAttempts = 0;
    this.controller = null;
  }

  get state() {
    return this.entries[this.index]?.state ?? null;
  }

  pushState(state) {
    this.entries = this.entries.slice(0, this.index + 1);
    this.entries.push({ state });
    this.index += 1;
  }

  replaceState(state) {
    this.entries[this.index] = { state };
  }

  back() {
    if (this.index <= 0) {
      this.exitAttempts += 1;
      return;
    }
    this.index -= 1;
    this.controller?.handlePopState(this.state);
  }

  forward() {
    if (this.index >= this.entries.length - 1) return;
    this.index += 1;
    this.controller?.handlePopState(this.state);
  }
}

function createHarness({ standalone = false, initialEntries, dismissTopOverlay } = {}) {
  const history = new FakeHistory(initialEntries);
  const navigations = [];
  const exitScreenChanges = [];
  let screen = 'dragonland';

  const controller = createBackNavigationController({
    historyAdapter: history,
    isStandalone: standalone,
    onNavigate: (target) => {
      navigations.push(target);
      screen = target;
      controller.notifyScreenChanged(target, { fromBack: true });
      return target;
    },
    onExitScreenChange: (open) => exitScreenChanges.push(open),
    dismissTopOverlay: dismissTopOverlay ?? (() => false),
  });
  history.controller = controller;

  const goTo = (next) => {
    screen = next;
    controller.notifyScreenChanged(next);
  };

  return {
    history,
    controller,
    navigations,
    exitScreenChanges,
    goTo,
    get screen() {
      return screen;
    },
  };
}

describe('backNavigation controller (browser)', () => {
  it('claims the initial entry and keeps exactly one guard on top', () => {
    const { history, controller } = createHarness();
    controller.start('dragonland');

    assert.equal(history.entries.length, 2);
    assert.equal(controller.getState().guardActive, true);
    assert.deepEqual(controller.getState().stack, ['dragonland']);
  });

  it('Back dismisses an open overlay before navigating away', () => {
    let overlayOpen = true;
    const { history, controller, goTo, navigations } = createHarness({
      dismissTopOverlay: () => {
        if (!overlayOpen) return false;
        overlayOpen = false;
        controller.setOverlayOpen('modal', false);
        return true;
      },
    });
    controller.start('dragonland');
    goTo('lesson');
    controller.setOverlayOpen('modal', true);

    history.back();

    assert.equal(overlayOpen, false);
    assert.deepEqual(navigations, []);
    assert.equal(controller.getState().currentScreen, 'lesson');
    // Guard was replaced so a further Back still cannot leave silently.
    assert.equal(controller.getState().guardActive, true);
    assert.equal(history.exitAttempts, 0);
  });

  it('Back walks previously visited screens in order', () => {
    const { history, controller, goTo } = createHarness();
    controller.start('dragonland');
    goTo('lesson');
    goTo('puzzle');
    goTo('professor');

    history.back();
    assert.equal(controller.getState().currentScreen, 'puzzle');

    history.back();
    assert.equal(controller.getState().currentScreen, 'lesson');

    history.back();
    assert.equal(controller.getState().currentScreen, 'dragonland');
    assert.deepEqual(controller.getState().stack, ['dragonland']);
  });

  it('Back at Dragonland with no earlier app entry shows the exit screen', () => {
    const { history, controller, exitScreenChanges } = createHarness();
    controller.start('dragonland');

    history.back();

    assert.deepEqual(exitScreenChanges, [true]);
    assert.equal(controller.getState().exitScreenOpen, true);
    assert.equal(controller.getState().guardActive, false);
    assert.equal(history.exitAttempts, 0);
    assert.equal(history.index, 0);
  });

  it('Returning from the exit screen restores Dragonland', () => {
    const { history, controller, exitScreenChanges } = createHarness();
    controller.start('dragonland');
    history.back();
    assert.equal(controller.getState().exitScreenOpen, true);

    controller.returnFromExitScreen();

    assert.deepEqual(exitScreenChanges, [true, false]);
    assert.equal(controller.getState().exitScreenOpen, false);
    assert.equal(controller.getState().currentScreen, 'dragonland');
    assert.equal(controller.getState().guardActive, true);
  });

  it('Repeated Back presses do not duplicate entries or loop', () => {
    const { history, controller, goTo } = createHarness();
    controller.start('dragonland');
    goTo('lesson');

    history.back(); // -> dragonland
    history.back(); // -> exit screen
    history.back(); // -> leaves the app entries (exitAttempts) once
    history.back(); // still no loop/re-push

    assert.equal(controller.getState().currentScreen, 'dragonland');
    assert.equal(history.entries.length, 2);
    assert.equal(history.exitAttempts, 2);
  });

  it('Navigating forward in-app does not duplicate stack entries', () => {
    const { controller, goTo } = createHarness();
    controller.start('dragonland');
    goTo('lesson');
    goTo('dragonland'); // header/back-button style return
    goTo('lesson');

    assert.deepEqual(controller.getState().stack, ['dragonland', 'lesson']);
  });
});

describe('backNavigation controller (installed PWA)', () => {
  it('does not push a guard at the root, so Back exits via the platform', () => {
    const { history, controller } = createHarness({ standalone: true });
    controller.start('dragonland');

    assert.equal(history.entries.length, 1);
    assert.equal(controller.getState().guardActive, false);

    history.back();
    assert.equal(history.exitAttempts, 1);
  });

  it('Back navigates in-app screens and stops guarding at the root', () => {
    const { history, controller, goTo, navigations } = createHarness({
      standalone: true,
    });
    controller.start('dragonland');
    goTo('lesson');
    assert.equal(controller.getState().guardActive, true);

    history.back();
    assert.deepEqual(navigations, ['dragonland']);
    assert.equal(controller.getState().guardActive, false);
    assert.equal(history.exitAttempts, 0);

    // Next Back is the platform exit: no guard pushed, no exit screen.
    history.back();
    assert.equal(history.exitAttempts, 1);
    assert.equal(controller.getState().exitScreenOpen, false);
  });

  it('Back at the root dismisses an overlay instead of exiting', () => {
    let overlayOpen = false;
    const { history, controller } = createHarness({
      standalone: true,
      dismissTopOverlay: () => {
        if (!overlayOpen) return false;
        overlayOpen = false;
        controller.setOverlayOpen('music', false);
        return true;
      },
    });
    controller.start('dragonland');
    overlayOpen = true;
    controller.setOverlayOpen('music', true);
    assert.equal(controller.getState().guardActive, true);

    history.back();

    assert.equal(overlayOpen, false);
    assert.equal(history.exitAttempts, 0);
    // Overlay was the last thing to intercept: guard stays consumed.
    assert.equal(controller.getState().guardActive, false);
  });

  it('Closing the last overlay at the root removes the guard', () => {
    const { history, controller } = createHarness({ standalone: true });
    controller.start('dragonland');
    controller.setOverlayOpen('music', true);
    controller.setOverlayOpen('music', false);

    assert.equal(controller.getState().guardActive, false);
    history.back();
    assert.equal(history.exitAttempts, 1);
  });
});

describe('backNavigation cold starts', () => {
  it('Refresh on a guarded entry does not add duplicate entries', () => {
    const first = createHarness();
    first.controller.start('dragonland');
    first.goTo('lesson');
    const entriesAfterFirstMount = first.history.entries.length;

    // Simulate a refresh: same history stack, new controller instance.
    const refreshed = createHarness({
      initialEntries: first.history.entries.map((entry) => entry.state),
    });
    refreshed.controller.start('lesson', ['dragonland', 'lesson']);

    assert.equal(refreshed.history.entries.length, entriesAfterFirstMount);
    assert.equal(refreshed.controller.getState().guardActive, true);
  });

  it('Direct launch in a browser still guards the root Back', () => {
    const { history, controller } = createHarness();
    controller.start('dragonland');
    history.back();
    assert.equal(controller.getState().exitScreenOpen, true);
    assert.equal(history.exitAttempts, 0);
  });

  it('initialBackStack reconstructs plausible ancestors for restored screens', () => {
    assert.deepEqual(initialBackStack('dragonland'), ['dragonland']);
    assert.deepEqual(initialBackStack('dragon-introduction'), [
      'dragon-introduction',
    ]);
    assert.deepEqual(initialBackStack('lesson'), ['dragonland', 'lesson']);
    assert.deepEqual(
      initialBackStack('lesson', { tutorialReturnScreen: 'puzzle' }),
      ['dragonland', 'puzzle', 'lesson']
    );
    assert.deepEqual(
      initialBackStack('puzzle', { hasSelectedLesson: true }),
      ['dragonland', 'lesson', 'puzzle']
    );
    assert.deepEqual(initialBackStack('professor'), [
      'dragonland',
      'puzzle',
      'professor',
    ]);
    assert.deepEqual(
      initialBackStack('dragon-profile', { profileReturnScreen: 'puzzle' }),
      ['dragonland', 'puzzle', 'dragon-profile']
    );
  });

  it('Completing the introduction replaces it instead of stacking it', () => {
    const { controller } = createHarness({ standalone: true });
    controller.start('dragon-introduction');
    controller.notifyScreenChanged('dragonland');

    assert.deepEqual(controller.getState().stack, ['dragonland']);
  });

  it('isStandaloneMode detects display-mode and iOS navigator.standalone', () => {
    assert.equal(
      isStandaloneMode({
        matchMedia: () => ({ matches: true }),
        navigatorStandalone: undefined,
      }),
      true
    );
    assert.equal(
      isStandaloneMode({
        matchMedia: () => ({ matches: false }),
        navigatorStandalone: true,
      }),
      true
    );
    assert.equal(
      isStandaloneMode({
        matchMedia: () => ({ matches: false }),
        navigatorStandalone: undefined,
      }),
      false
    );
  });
});

describe('existing behaviour preserved', () => {
  it('PWA update deferrals still key off the current screen', () => {
    assert.equal(getUpdateBlocker({ currentScreen: 'lesson' }), 'lesson');
    assert.equal(getUpdateBlocker({ currentScreen: 'puzzle' }), 'lesson');
    assert.equal(getUpdateBlocker({ currentScreen: 'professor' }), 'lesson');
    assert.equal(getUpdateBlocker({ currentScreen: 'dragonland' }), 'dragonland');
    assert.equal(
      getUpdateBlocker({ currentScreen: 'dragon-profile', musicEnabled: true }),
      'music'
    );
    assert.equal(getUpdateBlocker({ currentScreen: 'dragon-profile' }), null);
  });
});
