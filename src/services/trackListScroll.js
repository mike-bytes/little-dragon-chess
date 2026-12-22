/**
 * Calculates where a scrollable list should scroll to reveal an active item.
 * Returns null when the item is already fully visible (or when scrolling
 * would not change the current position).
 */
export function getTrackListScrollTarget({
  listHeight,
  itemTop,
  itemHeight,
  scrollTop,
  scrollHeight,
}) {
  const values = [listHeight, itemTop, itemHeight, scrollTop, scrollHeight];

  if (
    !values.every(Number.isFinite) ||
    listHeight <= 0 ||
    itemHeight <= 0
  ) {
    return null;
  }

  const maxScroll = Math.max(0, scrollHeight - listHeight);
  const viewportTop = scrollTop;
  const viewportBottom = scrollTop + listHeight;
  const itemBottom = itemTop + itemHeight;

  if (itemTop >= viewportTop && itemBottom <= viewportBottom) {
    return null;
  }

  const partiallyVisible = itemBottom > viewportTop && itemTop < viewportBottom;
  let target;

  if (itemHeight > listHeight || partiallyVisible) {
    // Reveal the hidden edge with the smallest possible movement.
    target = itemTop < viewportTop ? itemTop : itemBottom - listHeight;
  } else {
    // Fully outside: centring is practical because the item fits.
    target = itemTop - (listHeight - itemHeight) / 2;
  }

  const clampedTarget = Math.min(maxScroll, Math.max(0, Math.round(target)));

  return clampedTarget === scrollTop ? null : clampedTarget;
}
