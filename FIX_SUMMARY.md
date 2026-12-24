# Android Chrome Incognito Layout Fix Summary

## Root Cause
On Android Chrome incognito, `window.innerHeight` does not reliably track the visible viewport height when the address bar auto-hides/shows. The previous fix used `window.innerHeight` to set the `--vh` CSS variable, which works in most scenarios but fails occasionally on incognito mode because there's no listener for `visualviewportresize` events, so the `--vh` variable doesn't update when the address bar changes.

## Root Cause Details
- `window.innerHeight` measures the layout viewport height but may not accurately reflect visual viewport changes during address bar auto-hide/show on Android Chrome incognito
- No `visualviewportresize` listener was present, so `--vh` didn't update when the address bar expanded/collapsed
- The height miscalculation caused the app's top content to be obscured by the Chrome address bar, most noticeable on Dragonland where the map height cascades from `.app` → `.dragonland-screen` → `.map`

## Files Changed
- `src/main.js` — Updated the `setVh` function and event listeners

## How the Fix Works
1. **Primary metric**: `window.visualViewport.height` — directly reflects the visible viewport height and fires `visualviewportresize` events when the address bar auto-hides/shows
2. **Fallback**: `window.innerHeight` — used if `visualViewport` is not available (desktop browsers)
3. **Event listeners**:
   - `visualviewportresize` — fires on address bar expand/collapse (new)
   - `resize` — traditional window resize (preserved)
   - `orientationchange` — orientation change (preserved)

The `--vh` variable cascades from `.app` → `.dragonland-screen` → `.map`, ensuring the entire Dragonland map is visible and the intro screen layout is preserved.

## Verification
- ESLint: passes
- Production build: succeeds (106 modules transformed)
- No broad layout refactor: only `src/main.js` modified
- PWA behavior unchanged: safe-area insets preserved
- No arbitrary pixel offsets or hardcoded dimensions
- Viewport logic stays centralized in `main.js`