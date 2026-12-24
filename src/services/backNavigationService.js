// Back-navigation controller.
//
// Model: the app owns exactly one "guard" history entry on top of its base
// entry whenever Back needs to be intercepted (a non-root screen is showing,
// an overlay is open, or — in a browser tab — the root screen is showing and
// Back must land on the exit screen instead of leaving the site). Each Back
// press consumes the guard (popstate); the controller then decides whether
// to dismiss the topmost overlay, walk the in-app screen stack, show the
// browser exit screen, or (installed PWA at the root) let the platform exit
// the app by simply not replacing the guard.
//
// The controller is environment-agnostic: `history` only needs
// pushState/replaceState/back/forward and a readable `state`.

export const BACK_GUARD_KIND = "guard";
export const BACK_BASE_KIND = "base";

const DEFAULT_ROOT_SCREENS = ["dragonland", "dragon-introduction"];

export function isStandaloneMode({
  matchMedia = typeof window !== "undefined" ? window.matchMedia : null,
  navigatorStandalone = typeof navigator !== "undefined"
    ? navigator.standalone
    : undefined,
} = {}) {
  if (navigatorStandalone === true) return true;

  try {
    return Boolean(matchMedia?.("(display-mode: standalone)")?.matches);
  } catch {
    return false;
  }
}

/**
 * Builds the in-app screen stack for a cold start (direct launch, refresh,
 * or restored navigation state), so Back from a restored screen walks the
 * screens the user would expect instead of exiting immediately.
 */
export function initialBackStack(screen, options = {}) {
  const {
    tutorialReturnScreen = "dragonland",
    profileReturnScreen = "dragonland",
    hasSelectedLesson = false,
  } = options;

  const toPuzzle = () => {
    const stack = ["dragonland"];
    if (hasSelectedLesson) stack.push("lesson");
    stack.push("puzzle");
    return stack;
  };

  const stackFor = (value, seen = new Set()) => {
    if (seen.has(value)) return ["dragonland"];
    seen.add(value);

    switch (value) {
      case "dragon-introduction":
        return ["dragon-introduction"];
      case "lesson":
        return tutorialReturnScreen === "puzzle"
          ? ["dragonland", "puzzle", "lesson"]
          : ["dragonland", "lesson"];
      case "puzzle":
        return toPuzzle();
      case "professor":
        return [...toPuzzle(), "professor"];
      case "dragon-profile": {
        const base =
          profileReturnScreen &&
          profileReturnScreen !== "dragon-profile" &&
          profileReturnScreen !== "dragon-introduction"
            ? stackFor(profileReturnScreen, seen)
            : ["dragonland"];
        return [...base, "dragon-profile"];
      }
      case "dragonland":
      default:
        return ["dragonland"];
    }
  };

  return stackFor(screen);
}

export function createBackNavigationController({
  historyAdapter,
  isStandalone = false,
  rootScreens = DEFAULT_ROOT_SCREENS,
  onNavigate = (screen) => screen,
  onExitScreenChange = () => {},
  dismissTopOverlay = () => false,
} = {}) {
  if (!historyAdapter) {
    throw new Error("createBackNavigationController requires a historyAdapter");
  }

  const roots = new Set(rootScreens);
  const overlayIds = new Set();

  let started = false;
  let currentScreen = null;
  let stack = [];
  let guardActive = false;
  let exitScreenOpen = false;
  let suppressNextPop = false;
  let handlingBack = false;

  const isRootScreen = (screen) => roots.has(screen);

  const guardShouldBeActive = () =>
    !isStandalone ||
    !isRootScreen(currentScreen) ||
    overlayIds.size > 0;

  function pushGuard() {
    if (guardActive) return;
    historyAdapter.pushState({
      ldcBack: { kind: BACK_GUARD_KIND },
    });
    guardActive = true;
  }

  function removeGuard() {
    if (!guardActive) return;
    guardActive = false;
    if (handlingBack) return;
    suppressNextPop = true;
    historyAdapter.back();
  }

  function reconcileGuard() {
    if (guardShouldBeActive()) {
      pushGuard();
    } else {
      removeGuard();
    }
  }

  function setExitScreen(open) {
    if (exitScreenOpen === open) return;
    exitScreenOpen = open;
    onExitScreenChange(open);
  }

  function getMarkerKind(state) {
    return state?.ldcBack?.kind ?? null;
  }

  function start(initialScreen, initialStack) {
    currentScreen = initialScreen;
    stack =
      Array.isArray(initialStack) && initialStack.length
        ? [...initialStack]
        : [initialScreen];
    started = true;

    const existingKind = getMarkerKind(historyAdapter.state);

    if (existingKind === BACK_GUARD_KIND) {
      // Refresh with our guard still on top: adopt it, no duplicate entry.
      guardActive = true;
      if (!guardShouldBeActive()) removeGuard();
      return;
    }

    if (existingKind !== BACK_BASE_KIND) {
      // Fresh entry (direct launch / deep link / foreign entry): claim this
      // entry as the app base without adding another one.
      historyAdapter.replaceState({
        ldcBack: { kind: BACK_BASE_KIND },
      });
    }

    guardActive = false;
    reconcileGuard();
  }

  function notifyScreenChanged(screen, { fromBack = false } = {}) {
    if (!started || !screen) return;

    const previousScreen = currentScreen;
    currentScreen = screen;

    if (fromBack) return;

    if (screen === "dragonland" && previousScreen === "dragon-introduction") {
      // Onboarding completion replaces the introduction; Back from
      // Dragonland must exit, not return to onboarding.
      stack = ["dragonland"];
    } else {
      const existingIndex = stack.lastIndexOf(screen);
      if (existingIndex >= 0) {
        stack = stack.slice(0, existingIndex + 1);
      } else {
        stack = [...stack, screen];
      }
    }

    reconcileGuard();
  }

  function setOverlayOpen(id, open) {
    if (!id) return;

    const wasOpen = overlayIds.has(id);

    if (open) {
      overlayIds.add(id);
      if (started) reconcileGuard();
      return;
    }

    if (!wasOpen) return;
    overlayIds.delete(id);

    // While handling a Back press the guard has already been consumed and
    // the caller reconciles it afterwards; never call history.back() here.
    if (started) reconcileGuard();
  }

  function handlePopState(state = historyAdapter.state) {
    if (!started) return "ignored";

    const kind = getMarkerKind(state);

    if (suppressNextPop) {
      suppressNextPop = false;
      guardActive = false;
      return "guard-removed";
    }

    if (kind === BACK_GUARD_KIND) {
      // Forward onto the guard (e.g. returning from the exit screen).
      guardActive = true;
      if (exitScreenOpen) {
        setExitScreen(false);
        if (!guardShouldBeActive()) removeGuard();
        return "exit-closed";
      }
      return "ignored";
    }

    // Landed on the base entry or on a foreign entry: the guard was consumed.
    guardActive = false;

    if (exitScreenOpen) {
      if (kind === BACK_BASE_KIND) {
        // Forward back into the app base entry.
        setExitScreen(false);
        reconcileGuard();
        return "exit-closed";
      }
      // Back from the exit screen to whatever preceded the app. Stay on the
      // exit screen if the browser keeps us on this page; if it loads the
      // previous page, this document is gone anyway.
      return "exit-left";
    }

    handlingBack = true;
    try {
      if (dismissTopOverlay()) {
        reconcileGuard();
        return "overlay-dismissed";
      }

      if (stack.length > 1) {
        const target = stack[stack.length - 2];
        const resolved = onNavigate(target) ?? target;
        currentScreen = resolved;

        const resolvedIndex = stack.lastIndexOf(resolved);
        stack =
          resolvedIndex >= 0
            ? stack.slice(0, resolvedIndex + 1)
            : [...stack.slice(0, -1), resolved];

        reconcileGuard();
        return "navigated";
      }
    } finally {
      handlingBack = false;
    }

    // At a root screen with nothing left to dismiss or walk back to.
    if (isStandalone) {
      // Installed PWA: leave the consumed guard gone so the next system
      // Back exits via normal platform behaviour. No blank screen.
      return "exit-allowed";
    }

    // Browser tab with no app entry below: show the neutral exit screen
    // instead of landing on whatever preceded the app.
    setExitScreen(true);
    return "exit-shown";
  }

  function returnFromExitScreen() {
    if (!exitScreenOpen) return false;

    // Normally the guard entry is still ahead of us, so Forward lands on it
    // and handlePopState closes the exit screen. If the user reached the
    // exit screen and then went Back once more, Forward lands on the base
    // entry, which handlePopState also treats as returning to the app.
    historyAdapter.forward();
    return true;
  }

  function getState() {
    return {
      started,
      currentScreen,
      stack: [...stack],
      guardActive,
      exitScreenOpen,
      overlayIds: [...overlayIds],
      isStandalone,
    };
  }

  return {
    start,
    notifyScreenChanged,
    setOverlayOpen,
    handlePopState,
    returnFromExitScreen,
    getState,
  };
}
