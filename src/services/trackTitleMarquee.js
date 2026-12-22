const MIN_DURATION_SECONDS = 8;
const MAX_DURATION_SECONDS = 30;
const SECONDS_PER_PIXEL = 0.1;
const BASE_DURATION_SECONDS = 6;

/**
 * Calculates the marquee needed to reveal an overflowing title along its
 * scrolling axis (horizontal width or vertical height).
 * Returns null when the title fits inside its container.
 */
export function getTitleMarqueeMetrics(containerSize, titleSize) {
  const distance = Math.ceil(titleSize - containerSize);

  if (!Number.isFinite(distance) || distance <= 1) {
    return null;
  }

  return {
    distance,
    duration: Math.min(
      MAX_DURATION_SECONDS,
      Math.max(
        MIN_DURATION_SECONDS,
        BASE_DURATION_SECONDS + distance * SECONDS_PER_PIXEL
      )
    ),
  };
}
