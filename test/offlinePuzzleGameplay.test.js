import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { PuzzleSessionService } from '../src/services/puzzleSessionService.js';
import { OfflinePuzzleProgressService } from '../src/services/offlinePuzzleProgressService.js';

const originalStorage = globalThis.localStorage;

function createStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

const lesson = {
  id: 'mate-in-1',
  title: 'Checkmate in 1',
  theme: 'mateIn1',
  startingRating: 500,
  ratingMin: 400,
  ratingMax: 1600,
};

const offlinePuzzle = {
  id: 'offline-1',
  fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1',
  preMoveFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
  initialMove: 'e2e4',
  solution: ['e7e5'],
  rating: 500,
  themes: ['mateIn1'],
  source: 'offline',
  theme: 'mateIn1',
};

function createSession({ storage, progress, selectOffline, retrieveOffline } = {}) {
  return new PuzzleSessionService({
    lessons: [lesson],
    select: async () => ({ id: 'online-1', rating: 500, theme: 'mateIn1' }),
    retrieve: async () => {
      throw new Error('Lichess unreachable');
    },
    selectOffline:
      selectOffline ||
      (async () => ({ id: 'offline-1', rating: 500, theme: 'mateIn1' })),
    retrieveOffline: retrieveOffline || (async () => offlinePuzzle),
    progress: progress || new OfflinePuzzleProgressService({ storage }),
    storage,
  });
}

describe('offline puzzle gameplay and persistence', () => {
  let storage;
  let progress;

  beforeEach(() => {
    storage = createStorage();
    globalThis.localStorage = storage;
    progress = new OfflinePuzzleProgressService({ storage });
  });

  afterEach(() => {
    globalThis.localStorage = originalStorage;
    progress.clear();
  });

  it('completing an offline puzzle marks it completed and persists across restart', async () => {
    const session = createSession({ storage, progress });
    session.startLesson('mate-in-1');

    const puzzle = await session.loadNextPuzzle();
    assert.equal(puzzle.id, 'offline-1');
    assert.equal(puzzle.source, 'offline');

    // Correct completion counts toward ratings/progress and marks the offline
    // puzzle completed.
    session.recordCorrectPuzzle();
    assert.equal(progress.isCompleted('offline-1'), true);

    // Persists across a simulated restart (new service instance, same storage).
    const restarted = new OfflinePuzzleProgressService({ storage });
    assert.equal(restarted.isCompleted('offline-1'), true);
  });

  it('an abandoned offline puzzle is not marked completed', async () => {
    const session = createSession({ storage, progress });
    session.startLesson('mate-in-1');

    await session.loadNextPuzzle();
    session.recordIncorrectMove();
    session.abandonCurrentPuzzle();

    assert.equal(progress.isCompleted('offline-1'), false);
  });

  it('a puzzle solved with a mistake is not marked completed', async () => {
    const session = createSession({ storage, progress });
    session.startLesson('mate-in-1');

    await session.loadNextPuzzle();
    session.recordIncorrectMove();
    session.recordSolvedPuzzleWithMistake();

    assert.equal(progress.isCompleted('offline-1'), false);
  });

  it('completed offline puzzles are excluded from future selection', async () => {
    progress.markCompleted('offline-1');

    let returned = 'offline-2';
    const selectOffline = async () => {
      return { id: returned, rating: 500, theme: 'mateIn1' };
    };
    const retrieveOffline = async (id) => ({
      ...offlinePuzzle,
      id,
    });

    const session = createSession({
      storage,
      progress,
      selectOffline,
      retrieveOffline,
    });
    session.startLesson('mate-in-1');

    const puzzle = await session.loadNextPuzzle();
    assert.equal(puzzle.id, 'offline-2');
    assert.equal(progress.isCompleted('offline-1'), true);
  });

  it('an exhausted offline pool allows reuse of completed puzzles', async () => {
    progress.markCompleted('offline-1');

    const session = createSession({ storage, progress });
    session.startLesson('mate-in-1');

    const puzzle = await session.loadNextPuzzle();
    // Pool exhausted (only offline-1 exists and it is completed), so selection
    // reuses it, mirroring selectPuzzle's seen-puzzle reuse behaviour.
    assert.equal(puzzle.id, 'offline-1');
  });
});
