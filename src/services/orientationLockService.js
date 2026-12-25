/**
 * Best-effort portrait orientation lock for Little Dragon Chess.
 *
 * Attempts to lock the screen to portrait orientation wherever the browser
 * permits it.  Designed to be safe across all deployment targets:
 *   - Installed PWA (standalone mode)
 *   - Normal browser tab (where the browser allows it)
 *
 * Principles:
 *   - Never throws – all errors are swallowed silently.
 *   - No dependency on UI; it runs entirely in the background.
 *   - One active lock at a time; concurrent requests are debounced.
 *   - Retries once after the app returns from background while visible.
 *   - Does not block any app functionality if locking is unsupported or
 *     rejected by the browser.
 */
export function useOrientationLock() {
  let activeLock = null;
  let isLocked = false;
  let initialized = false;
  let retryScheduled = false;

  /**
   * Attempt to lock the screen to portrait orientation.
   * All errors are swallowed; the app continues normally.
   */
  const attemptLock = () => {
    if (activeLock || isLocked) return;

    // If the API is not available, give up silently.
    if (!screen?.orientation?.lock) {
      isLocked = false;
      return;
    }

    try {
      activeLock = screen.orientation.lock('portrait');
    } catch (e) {
      // API exists but threw (e.g. iOS Safari configuration).
      activeLock = null;
      isLocked = false;
      return;
    }

    // The promise rejects if the browser denies the lock.
    activeLock
      .then(() => {
        isLocked = true;
        activeLock = null;
      })
      .catch(() => {
        // Lock was rejected – swallow the error.  The app continues
        // normally.  Do not log unless in dev, to avoid noisy consoles.
        activeLock = null;
        isLocked = false;
      });
  };

  /**
   * Initialize the orientation lock.
   * Call once after the app has mounted and the document is visible.
   * Attempts a lock immediately and arranges a single retry when the
   * document becomes visible (e.g. after returning from background).
   */
  const initialize = () => {
    if (initialized) return;
    initialized = true;

    // First attempt: try immediately (document may already be visible).
    attemptLock();

    // Schedule a single retry when the document becomes visible.
    // This handles the "return from background" case.
    if (retryScheduled) return;
    retryScheduled = true;

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      // Attempt one lock and teardown the listener.
      attemptLock();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      retryScheduled = false;
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
  };

  /**
   * Force-release any pending lock.  Call when the app navigates away
   * or unmounts to avoid leaving a stale lock in place.
   */
  const forceRelease = () => {
    if (activeLock) {
      try {
        activeLock.cancel();
      } catch (_) {}
      activeLock = null;
    }
    isLocked = false;
  };

  return { initialize, forceRelease, isLocked, attemptLock };
}
