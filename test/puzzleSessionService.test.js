import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { PuzzleSessionService } from '../src/services/puzzleSessionService.js';
import {
  selectOfflinePuzzle,
  recordOnlineSourceFailure,
} from '../src/services/offlinePuzzleService.js';
import { getOfflinePuzzleById } from '../src/services/offlinePuzzleService.js';
import { clearOfflineCollectionCache } from '../src/services/offlinePuzzleService.js';
import { selectPuzzle } from '../src/services/puzzleSelectionService.js';

const originalFetch = globalThis.fetch;

function installFetch(response) {
  globalThis.fetch = async () => response;
}

function restoreFetch() {
  globalThis.fetch = originalFetch;
}

const lesson = {
  id: 'mate-in-1',
  title: 'Checkmate in 1',
  theme: 'mateIn1',
  startingRating: 650,
  ratingMin: 400,
  ratingMax: 1600,
};

const selectedPuzzle = {
  id: 'puzzle123',
  rating: 650,
  theme: 'mateIn1',
};

const fullPuzzle = {
  id: 'puzzle123',
  fen: 'test-fen',
  solution: ['e2e4'],
  rating: 650,
  themes: ['mateIn1'],
  source: 'lichess',
  theme: 'mateIn1',
};

const offlineSelectedPuzzle = {
  id: 'offline-puzzle',
  rating: 550,
  theme: 'mateIn1',
};

const offlineFullPuzzle = {
  id: 'offline-puzzle',
  fen: 'offline-fen',
  solution: ['d2d4'],
  rating: 550,
  themes: ['mateIn1'],
  source: 'offline',
  theme: 'mateIn1',
};

function createSession({
  select = async () => selectedPuzzle,
  retrieve = async () => fullPuzzle,
  selectOffline = async () => offlineSelectedPuzzle,
  retrieveOffline = async () => offlineFullPuzzle,
} = {}) {
  return new PuzzleSessionService({
    lessons: [lesson],
    select,
    retrieve,
    selectOffline,
    retrieveOffline,
  });
}

describe('PuzzleSessionService', () => {
  beforeEach(() => {
    clearOfflineCollectionCache();
  });

  afterEach(() => {
    restoreFetch();
    clearOfflineCollectionCache();
  });

  it('starts a lesson at its starting rating', () => {
    const session = createSession();

    session.startLesson('mate-in-1');

    assert.equal(session.state.lesson.id, 'mate-in-1');
    assert.equal(session.state.targetRating, 650);
    assert.equal(session.state.completedCount, 0);
    assert.equal(session.state.completed, false);
  });

  it('rejects an unknown lesson', () => {
    const session = createSession();

    assert.throws(() => session.startLesson('unknown'), /Unknown lesson/);
  });

  it('requires a lesson before loading a puzzle', async () => {
    const session = createSession();

    await assert.rejects(session.loadNextPuzzle(), /Start a lesson/);
  });

  it('selects and retrieves the next puzzle', async () => {
    const session = createSession();

    session.startLesson('mate-in-1');
    const puzzle = await session.loadNextPuzzle();

    assert.deepEqual(puzzle, fullPuzzle);
    assert.equal(session.state.currentPuzzle.id, 'puzzle123');
    assert.ok(session.seenPuzzleIds.has('puzzle123'));
  });

  it('prevents loading another puzzle while one is active', async () => {
    const session = createSession();

    session.startLesson('mate-in-1');
    await session.loadNextPuzzle();

    await assert.rejects(
      session.loadNextPuzzle(),
      /Complete the active puzzle before loading another/
    );

    assert.equal(session.state.currentPuzzle.id, 'puzzle123');
  });

  it('passes lesson, rating, and tracking sets to selection', async () => {
    let receivedOptions;

    const session = createSession({
      select: async (options) => {
        receivedOptions = options;
        return selectedPuzzle;
      },
    });

    session.startLesson('mate-in-1');
    await session.loadNextPuzzle();

    assert.equal(receivedOptions.lesson.id, 'mate-in-1');
    assert.equal(receivedOptions.targetRating, 650);
    assert.ok(receivedOptions.seenPuzzleIds instanceof Set);
    assert.ok(receivedOptions.unavailablePuzzleIds instanceof Set);
  });

  it('increases target rating after a completed puzzle', async () => {
    const session = createSession();

    session.startLesson('mate-in-1');
    await session.loadNextPuzzle();
    session.recordCorrectPuzzle();

    assert.equal(session.state.completedCount, 1);
    assert.equal(session.state.targetRating, 665);
    assert.equal(session.state.currentPuzzle, null);
  });

  it('does not increase target above the lesson maximum', async () => {
    const session = createSession();

    session.startLesson('mate-in-1');
    session.targetRating = 1595;
    await session.loadNextPuzzle();
    session.recordCorrectPuzzle();

    assert.equal(session.state.targetRating, 1600);
  });

  it('decreases target rating after an incorrect move', async () => {
    const session = createSession();

    session.startLesson('mate-in-1');
    await session.loadNextPuzzle();
    session.recordIncorrectMove();

    assert.equal(session.state.targetRating, 625);
    assert.equal(session.state.completedCount, 0);
    assert.equal(session.state.currentPuzzle.id, 'puzzle123');
  });

  it('does not reduce target below the lesson minimum', async () => {
    const session = createSession();

    session.startLesson('mate-in-1');
    session.targetRating = 410;
    await session.loadNextPuzzle();
    session.recordIncorrectMove();

    assert.equal(session.state.targetRating, 400);
  });

  it('falls back to a bundled puzzle when Lichess retrieval fails', async () => {
    const session = createSession({
      retrieve: async () => {
        throw new Error('Lichess unavailable');
      },
    });

    session.startLesson('mate-in-1');

    const puzzle = await session.loadNextPuzzle();

    assert.deepEqual(puzzle, offlineFullPuzzle);
    assert.equal(session.state.currentPuzzle.id, 'offline-puzzle');
    // The failed online puzzle is marked unavailable so it is not retried.
    assert.ok(session.unavailablePuzzleIds.has('puzzle123'));
    assert.equal(session.state.completedCount, 0);
  });

  it('marks a puzzle unavailable when both online and offline retrieval fail', async () => {
    const session = createSession({
      retrieve: async () => {
        throw new Error('Lichess unavailable');
      },
      selectOffline: async () => {
        throw new Error('Offline collection missing');
      },
    });

    session.startLesson('mate-in-1');

    await assert.rejects(session.loadNextPuzzle(), /Offline collection missing/);
    assert.equal(session.state.currentPuzzle, null);
    assert.equal(session.state.completedCount, 0);
  });

  it('loads a bundled offline puzzle using the real offline selection pipeline', async () => {
    installFetch({
      ok: true,
      json: async () => ({
        version: 1,
        puzzles: [
          {
            id: 'offline-1',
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

    // Treat the online source as unavailable so the load goes straight to the
    // offline fallback path (as it does on a real mobile device offline).
    recordOnlineSourceFailure();

    const session = new PuzzleSessionService({
      lessons: [lesson],
      select: selectPuzzle,
      retrieve: async () => {
        throw new Error('Lichess unreachable');
      },
      selectOffline: selectOfflinePuzzle,
      retrieveOffline: getOfflinePuzzleById,
    });

    session.startLesson('mate-in-1');

    // Before the fix this threw "t is not a function" because selectOfflinePuzzle
    // was invoked without its required selectPuzzle argument.
    const puzzle = await session.loadNextPuzzle();

    assert.equal(puzzle.id, 'offline-1');
    assert.equal(puzzle.source, 'offline');
    assert.equal(puzzle.theme, 'mateIn1');
    assert.equal(session.state.currentPuzzle.id, 'offline-1');
  });

  it('resets lesson progress when starting another lesson', async () => {
    const secondLesson = {
      ...lesson,
      id: 'forks',
      title: 'Forks',
      theme: 'fork',
      startingRating: 750,
    };

    const session = new PuzzleSessionService({
      lessons: [lesson, secondLesson],
      select: async () => selectedPuzzle,
      retrieve: async () => fullPuzzle,
    });

    session.startLesson('mate-in-1');
    await session.loadNextPuzzle();
    session.recordCorrectPuzzle();

    session.startLesson('forks');

    assert.equal(session.state.lesson.id, 'forks');
    assert.equal(session.state.targetRating, 750);
    assert.equal(session.state.completedCount, 0);
    assert.equal(session.state.currentPuzzle, null);
  });

  it('uses the lesson starting rating when no starting rating is provided', () => {
    const service = new PuzzleSessionService();

    service.startLesson('mate-in-1');

    assert.equal(service.state.targetRating, 400);
  });

  it('uses a supplied starting rating', () => {
    const service = new PuzzleSessionService();

    service.startLesson('mate-in-1', 700);

    assert.equal(service.state.targetRating, 700);
  });

  it('clamps a supplied starting rating to the lesson maximum', () => {
    const service = new PuzzleSessionService();
    const lesson = service.lessons.find((item) => item.id === 'mate-in-1');

    service.startLesson('mate-in-1', lesson.ratingMax + 500);

    assert.equal(service.state.targetRating, lesson.ratingMax);
  });

  it('clamps a supplied starting rating to the lesson minimum', () => {
    const service = new PuzzleSessionService();

    service.startLesson('mate-in-1', 100);

    assert.equal(service.state.targetRating, 400);
  });

  it('rejects a non-finite starting rating', () => {
    const service = new PuzzleSessionService();

    assert.throws(
      () => service.startLesson('mate-in-1', Number.NaN),
      /Starting rating must be a finite number/
    );
  });

  it('restores a supplied completed puzzle count', () => {
    const service = new PuzzleSessionService();

    service.startLesson('mate-in-1', 600, 7);

    assert.equal(service.state.completedCount, 7);
    assert.equal(service.state.targetRating, 600);
  });

  it('defaults completed count to zero', () => {
    const service = new PuzzleSessionService();

    service.startLesson('mate-in-1', 600);

    assert.equal(service.state.completedCount, 0);
  });

  it('rejects a negative completed count', () => {
    const service = new PuzzleSessionService();

    assert.throws(
      () => service.startLesson('mate-in-1', 400, -1),
      /Completed count is outside the valid range/
    );
  });

  it('rejects a completed count above the lesson limit', () => {
    const service = new PuzzleSessionService();

    assert.throws(
      () => service.startLesson('mate-in-1', 400, 11),
      /Completed count is outside the valid range/
    );
  });

  it('rejects a non-integer completed count', () => {
    const service = new PuzzleSessionService();

    assert.throws(
      () => service.startLesson('mate-in-1', 400, 2.5),
      /Completed count is outside the valid range/
    );
  });

  it('recognizes a restored session that has reached the completion limit', () => {
    const service = new PuzzleSessionService();

    service.startLesson('mate-in-1', 600, 10);

    assert.equal(service.state.completed, true);
  });

  it('abandons an active puzzle without changing rating or progress', async () => {
    const session = createSession();

    session.startLesson('mate-in-1');
    await session.loadNextPuzzle();
    session.recordIncorrectMove();

    session.abandonCurrentPuzzle();

    assert.equal(session.state.currentPuzzle, null);
    assert.equal(session.state.currentPuzzleHadIncorrectMove, false);
    assert.equal(session.state.completedCount, 0);
    assert.equal(session.state.targetRating, 625);
    assert.ok(session.seenPuzzleIds.has('puzzle123'));
  });

  it('rejects abandoning when there is no active puzzle', () => {
    const session = createSession();

    session.startLesson('mate-in-1');

    assert.throws(
      () => session.abandonCurrentPuzzle(),
      /There is no active puzzle/
    );
  });
});
