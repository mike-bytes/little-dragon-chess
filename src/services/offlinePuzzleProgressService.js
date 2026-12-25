const STORAGE_KEY = 'chess-puzzle-trainer-offline-completed';

/**
 * Persistent tracking of completed offline puzzle IDs.
 *
 * Stored separately from the existing Glicko-2 ratings
 * (`chess-puzzle-trainer-ratings`). A puzzle is added only when it is solved
 * correctly; incorrect or abandoned attempts never mark it completed. When a
 * theme's offline pool is exhausted, completed puzzles may be reused.
 */
export class OfflinePuzzleProgressService {
  constructor({ storage = globalThis.localStorage } = {}) {
    this.storage = storage;
    this._completedIds = null;
  }

  /**
   * Load the set of completed offline puzzle IDs from storage.
   * Corrupted or missing data is treated as empty (never throws).
   */
  loadCompletedIds() {
    if (this._completedIds !== null) return this._completedIds;

    const ids = new Set();

    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) {
        this._completedIds = ids;
        return ids;
      }

      const parsed = JSON.parse(raw);

      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string' && id.length > 0) {
            ids.add(id);
          }
        }
      }
    } catch {
      // Missing or corrupted stored data: start fresh.
    }

    this._completedIds = ids;
    return ids;
  }

  /**
   * Save the completed IDs to storage. Never throws.
   */
  saveCompletedIds(ids) {
    this._completedIds = new Set(ids);

    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Mark a single offline puzzle as completed and persist it.
   */
  markCompleted(puzzleId) {
    if (typeof puzzleId !== 'string' || puzzleId.length === 0) return false;

    const ids = this.loadCompletedIds();
    if (ids.has(puzzleId)) return true;

    ids.add(puzzleId);
    return this.saveCompletedIds(ids);
  }

  /**
   * Whether a puzzle has been completed offline.
   */
  isCompleted(puzzleId) {
    if (typeof puzzleId !== 'string' || puzzleId.length === 0) return false;
    return this.loadCompletedIds().has(puzzleId);
  }

  /**
   * Remove a puzzle from the completed set (rarely needed; mainly for tests).
   */
  unmark(puzzleId) {
    const ids = this.loadCompletedIds();
    ids.delete(puzzleId);
    return this.saveCompletedIds(ids);
  }

  /**
   * Clear all completed offline puzzle IDs. For tests and resets.
   */
  clear() {
    this._completedIds = new Set();
    try {
      this.storage.removeItem(STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Expose the current set (useful for selection filtering).
   */
  get completedIds() {
    return this.loadCompletedIds();
  }
}

export const offlinePuzzleProgress = new OfflinePuzzleProgressService();
