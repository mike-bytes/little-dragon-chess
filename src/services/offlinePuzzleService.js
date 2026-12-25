import { loadThemeDataset, clearDatasetCache } from './puzzleDatasetService.js';
import { LESSON_THEMES } from '../lessons/lessonMetadata.js';

const OFFLINE_COLLECTION_URL = (() => {
  const base = typeof import.meta.env?.BASE_URL === 'string'
    ? import.meta.env.BASE_URL
    : '/';
  return base.endsWith('/') ? `${base}data/puzzles/offline-puzzles.json`
    : `${base}/data/puzzles/offline-puzzles.json`;
})();

let offlineCollection = null;
let offlineCollectionPromise = null;

/**
 * Network-availability state for the online puzzle source (Lichess).
 *
 * This is based on actual fetch outcomes, not navigator.onLine, which can
 * report "online" even when Lichess is unreachable. It starts optimistic so
 * the first lesson attempt still tries Lichess; after a failure it stays
 * unavailable for the remainder of the session unless a later request
 * succeeds, which avoids repeatedly hammering the network while offline.
 */
let onlineSourceAvailable = true;

/**
 * Load and cache the curated offline puzzle collection.
 *
 * @returns {Promise<{version: number, puzzles: Array<Object>}>}
 */
export async function loadOfflineCollection() {
  if (offlineCollection) return offlineCollection;

  if (offlineCollectionPromise) return offlineCollectionPromise;

  offlineCollectionPromise = (async () => {
    let response;
    try {
      response = await fetch(OFFLINE_COLLECTION_URL);
    } catch (error) {
      throw new Error(`Network error loading offline puzzle collection: ${error.message}`);
    }

    if (!response.ok) {
      throw new Error(
        `Failed to load offline puzzle collection: ${response.status} ${response.statusText}`
      );
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error(`Invalid JSON in offline puzzle collection: ${error.message}`);
    }

    validateOfflineCollection(data);

    offlineCollection = data;
    return data;
  })();

  try {
    return await offlineCollectionPromise;
  } catch (error) {
    offlineCollectionPromise = null;
    throw error;
  }
}

/**
 * Clear the cached offline collection. For tests and explicit resets.
 */
export function clearOfflineCollectionCache() {
  offlineCollection = null;
  offlineCollectionPromise = null;
}

function validateOfflineCollection(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid offline puzzle collection: expected an object');
  }

  if (!Array.isArray(data.puzzles)) {
    throw new Error('Invalid offline puzzle collection: missing puzzles array');
  }

  for (const puzzle of data.puzzles) {
    if (
      !puzzle ||
      typeof puzzle.id !== 'string' ||
      puzzle.id.length === 0 ||
      typeof puzzle.fen !== 'string' ||
      puzzle.fen.length === 0 ||
      !Array.isArray(puzzle.solution) ||
      puzzle.solution.length === 0 ||
      !Number.isFinite(puzzle.rating) ||
      !Array.isArray(puzzle.themes)
    ) {
      throw new Error('Invalid puzzle entry in offline puzzle collection');
    }
  }
}

/**
 * Get a single offline puzzle by ID, structured like the internal puzzle
 * object used by the application.
 *
 * @param {string} id
 * @returns {Promise<{id, fen, solution, rating, themes, preMoveFen, initialMove, source}>}
 */
export async function getOfflinePuzzleById(id) {
  if (typeof id !== 'string' || id.length === 0) {
    throw new Error('A valid puzzle ID is required');
  }

  const collection = await loadOfflineCollection();
  const puzzle = collection.puzzles.find((entry) => entry.id === id);

  if (!puzzle) {
    throw new Error(`Offline puzzle not found: ${id}`);
  }

  return {
    id: puzzle.id,
    fen: puzzle.fen,
    preMoveFen: puzzle.preMoveFen ?? null,
    initialMove: puzzle.initialMove ?? null,
    solution: puzzle.solution,
    rating: puzzle.rating,
    themes: puzzle.themes,
    source: 'offline',
  };
}

/**
 * Build a dataset loader for the offline collection that returns the compact
 * [{id, rating}] shape expected by selectPuzzle(), filtered to a single theme
 * and excluding unavailable and completed puzzles.
 *
 * @param {Set<string>} [excludedIds] - Puzzle IDs to skip (completed/unavailable).
 * @returns {(theme: string) => Promise<Array<{id: string, rating: number}>>}
 */
export function createOfflineDatasetLoader(excludedIds = new Set()) {
  let collection = null;

  return async (theme) => {
    if (!LESSON_THEMES.includes(theme)) {
      throw new Error(`Unknown puzzle theme: ${theme}`);
    }

    if (!collection) {
      const data = await loadOfflineCollection();
      collection = data.puzzles;
    }

    return collection
      .filter((puzzle) => puzzle.themes.includes(theme))
      .filter((puzzle) => !excludedIds.has(puzzle.id))
      .map((puzzle) => ({ id: puzzle.id, rating: puzzle.rating }));
  };
}

/**
 * Select an offline puzzle for the current lesson, reusing the existing
 * selectPuzzle() logic against the bundled collection.
 *
 * @param {import('../src/services/puzzleSelectionService.js').SelectPuzzleOptions} options
 * @param {Function} selectPuzzle - The existing selectPuzzle implementation.
 * @param {Set<string>} [options.completedPuzzleIds] - Persistently completed IDs.
 * @returns {Promise<{id: string, rating: number, theme: string}>}
 */
export async function selectOfflinePuzzle(options, selectPuzzle) {
  const {
    lesson,
    targetRating,
    seenPuzzleIds = new Set(),
    unavailablePuzzleIds = new Set(),
    completedPuzzleIds = new Set(),
    random = Math.random,
  } = options;

  // First preference: unseen, uncompleted puzzles. If the pool is exhausted
  // (every eligible puzzle has been completed), allow completed puzzles to be
  // reused so the lesson can continue. Unavailable puzzles are always excluded.
  const baseExcluded = new Set(unavailablePuzzleIds);

  const loadDataset = (excludeCompleted) => {
    const excluded = new Set(baseExcluded);
    if (excludeCompleted) {
      for (const id of completedPuzzleIds) excluded.add(id);
    }
    return createOfflineDatasetLoader(excluded);
  };

  try {
    return await selectPuzzle({
      lesson,
      targetRating,
      seenPuzzleIds,
      unavailablePuzzleIds: new Set(),
      random,
      loadDataset: loadDataset(true),
    });
  } catch (error) {
    // Pool exhausted: fall back to allowing completed puzzles.
    return await selectPuzzle({
      lesson,
      targetRating,
      seenPuzzleIds,
      unavailablePuzzleIds: new Set(),
      random,
      loadDataset: loadDataset(false),
    });
  }
}

/**
 * Record that the online puzzle source (Lichess) failed. Subsequent lesson
 * puzzle loads will skip the online attempt and use the bundled collection
 * until a successful online retrieval clears the flag.
 */
export function recordOnlineSourceFailure() {
  onlineSourceAvailable = false;
}

/**
 * Record that the online puzzle source (Lichess) succeeded.
 */
export function recordOnlineSourceSuccess() {
  onlineSourceAvailable = true;
}

/**
 * Whether the online puzzle source is currently considered available.
 * Based on actual fetch outcomes, not navigator.onLine.
 */
export function isOnlineSourceAvailable() {
  return onlineSourceAvailable;
}
