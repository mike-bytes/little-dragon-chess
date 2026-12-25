import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  loadOfflineCollection,
  clearOfflineCollectionCache,
  getOfflinePuzzleById,
  createOfflineDatasetLoader,
  recordOnlineSourceFailure,
  recordOnlineSourceSuccess,
  isOnlineSourceAvailable,
} from '../src/services/offlinePuzzleService.js';
import { selectPuzzle } from '../src/services/puzzleSelectionService.js';
import { selectOfflinePuzzle } from '../src/services/offlinePuzzleService.js';

const originalFetch = globalThis.fetch;

function installFetch(response) {
  globalThis.fetch = async () => response;
}

function restoreFetch() {
  globalThis.fetch = originalFetch;
}

describe('offline puzzle service', () => {
  beforeEach(() => {
    clearOfflineCollectionCache();
    recordOnlineSourceSuccess();
  });

  afterEach(() => {
    restoreFetch();
    clearOfflineCollectionCache();
    recordOnlineSourceSuccess();
  });

  it('loads the offline collection from the bundled file', async () => {
    installFetch({
      ok: true,
      json: async () => ({
        version: 1,
        puzzleCount: 1,
        puzzles: [
          {
            id: 'abc1',
            fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1',
            preMoveFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
            initialMove: 'e2e4',
            solution: ['e7e5'],
            rating: 500,
            themes: ['mateIn1'],
          },
        ],
      }),
    });

    const data = await loadOfflineCollection();

    assert.equal(data.puzzleCount, 1);
    assert.equal(data.puzzles[0].id, 'abc1');
    assert.equal(data.puzzles[0].rating, 500);
  });

  it('rejects an invalid offline collection', async () => {
    installFetch({
      ok: true,
      json: async () => ({ version: 1, puzzles: 'not-an-array' }),
    });

    await assert.rejects(loadOfflineCollection(), /Invalid offline puzzle collection/);
  });

  it('caches the loaded collection', async () => {
    let fetchCount = 0;
    installFetch({
      ok: true,
      json: async () => {
        fetchCount++;
        return {
          version: 1,
          puzzles: [
            {
              id: 'abc1',
              fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1',
              preMoveFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
              initialMove: 'e2e4',
              solution: ['e7e5'],
              rating: 500,
              themes: ['mateIn1'],
            },
          ],
        };
      },
    });

    await loadOfflineCollection();
    await loadOfflineCollection();

    assert.equal(fetchCount, 1);
  });

  it('getOfflinePuzzleById returns a structured puzzle object', async () => {
    installFetch({
      ok: true,
      json: async () => ({
        version: 1,
        puzzles: [
          {
            id: 'abc1',
            fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1',
            preMoveFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
            initialMove: 'e2e4',
            solution: ['e7e5'],
            rating: 500,
            themes: ['mateIn1'],
          },
        ],
      }),
    });

    const puzzle = await getOfflinePuzzleById('abc1');

    assert.equal(puzzle.id, 'abc1');
    assert.equal(puzzle.rating, 500);
    assert.deepEqual(puzzle.solution, ['e7e5']);
    assert.equal(puzzle.initialMove, 'e2e4');
    assert.equal(puzzle.source, 'offline');
  });

  it('getOfflinePuzzleById rejects unknown IDs', async () => {
    installFetch({
      ok: true,
      json: async () => ({ version: 1, puzzles: [] }),
    });

    await assert.rejects(getOfflinePuzzleById('missing'), /Offline puzzle not found/);
  });

  it('createOfflineDatasetLoader filters by theme and excludes IDs', async () => {
    installFetch({
      ok: true,
      json: async () => ({
        version: 1,
        puzzles: [
          { id: 'a', rating: 500, themes: ['mateIn1'], fen: 'x', preMoveFen: 'x', initialMove: 'e2e4', solution: ['e7e5'] },
          { id: 'b', rating: 520, themes: ['mateIn1'], fen: 'x', preMoveFen: 'x', initialMove: 'e2e4', solution: ['e7e5'] },
          { id: 'c', rating: 510, themes: ['fork'], fen: 'x', preMoveFen: 'x', initialMove: 'e2e4', solution: ['e7e5'] },
        ],
      }),
    });

    const loadMateIn1 = createOfflineDatasetLoader(new Set(['a']));
    const mateIn1 = await loadMateIn1('mateIn1');

    assert.deepEqual(mateIn1, [{ id: 'b', rating: 520 }]);

    const loadFork = createOfflineDatasetLoader(new Set());
    const fork = await loadFork('fork');

    assert.deepEqual(fork, [{ id: 'c', rating: 510 }]);
  });

  it('selectOfflinePuzzle reuses the existing selection logic', async () => {
    installFetch({
      ok: true,
      json: async () => ({
        version: 1,
        puzzles: [
          { id: 'a', rating: 500, themes: ['mateIn1'], fen: 'x', preMoveFen: 'x', initialMove: 'e2e4', solution: ['e7e5'] },
          { id: 'b', rating: 700, themes: ['mateIn1'], fen: 'x', preMoveFen: 'x', initialMove: 'e2e4', solution: ['e7e5'] },
        ],
      }),
    });

    const selected = await selectOfflinePuzzle(
      {
        lesson: { theme: 'mateIn1', ratingMin: 400, ratingMax: 1600 },
        targetRating: 600,
        seenPuzzleIds: new Set(),
        unavailablePuzzleIds: new Set(),
        completedPuzzleIds: new Set(),
        random: () => 0,
      },
      selectPuzzle
    );

    assert.equal(selected.id, 'a');
    assert.equal(selected.theme, 'mateIn1');
  });

  it('selectOfflinePuzzle excludes completed puzzles', async () => {
    installFetch({
      ok: true,
      json: async () => ({
        version: 1,
        puzzles: [
          { id: 'a', rating: 500, themes: ['mateIn1'], fen: 'x', preMoveFen: 'x', initialMove: 'e2e4', solution: ['e7e5'] },
          { id: 'b', rating: 520, themes: ['mateIn1'], fen: 'x', preMoveFen: 'x', initialMove: 'e2e4', solution: ['e7e5'] },
        ],
      }),
    });

    const selected = await selectOfflinePuzzle(
      {
        lesson: { theme: 'mateIn1', ratingMin: 400, ratingMax: 1600 },
        targetRating: 600,
        seenPuzzleIds: new Set(),
        unavailablePuzzleIds: new Set(),
        completedPuzzleIds: new Set(['a']),
        random: () => 0,
      },
      selectPuzzle
    );

    assert.equal(selected.id, 'b');
  });

  it('online source availability tracks actual fetch outcomes, not navigator.onLine', () => {
    assert.equal(isOnlineSourceAvailable(), true);

    recordOnlineSourceFailure();
    assert.equal(isOnlineSourceAvailable(), false);

    recordOnlineSourceSuccess();
    assert.equal(isOnlineSourceAvailable(), true);
  });
});
