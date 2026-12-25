import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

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

describe('offline puzzle progress service', () => {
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

  it('starts with no completed puzzles', () => {
    assert.equal(progress.completedIds.size, 0);
    assert.equal(progress.isCompleted('abc1'), false);
  });

  it('marks a puzzle completed and persists it', () => {
    assert.equal(progress.markCompleted('abc1'), true);
    assert.equal(progress.isCompleted('abc1'), true);

    // Persisted across a new service instance (simulating a restart).
    const restarted = new OfflinePuzzleProgressService({ storage });
    assert.equal(restarted.isCompleted('abc1'), true);
  });

  it('does not duplicate an already-completed puzzle', () => {
    progress.markCompleted('abc1');
    assert.equal(progress.markCompleted('abc1'), true);
    assert.equal(progress.completedIds.size, 1);
  });

  it('ignores invalid puzzle IDs', () => {
    assert.equal(progress.markCompleted(''), false);
    assert.equal(progress.markCompleted(null), false);
    assert.equal(progress.isCompleted(''), false);
    assert.equal(progress.completedIds.size, 0);
  });

  it('handles missing storage data safely', () => {
    storage.removeItem('chess-puzzle-trainer-offline-completed');
    const fresh = new OfflinePuzzleProgressService({ storage });
    assert.equal(fresh.completedIds.size, 0);
  });

  it('handles corrupted storage data safely', () => {
    storage.setItem('chess-puzzle-trainer-offline-completed', 'not-json');
    const fresh = new OfflinePuzzleProgressService({ storage });
    assert.equal(fresh.completedIds.size, 0);
  });

  it('filters out non-string entries from stored data', () => {
    storage.setItem('chess-puzzle-trainer-offline-completed', JSON.stringify(['abc1', 42, null, 'def2']));
    const fresh = new OfflinePuzzleProgressService({ storage });
    assert.equal(fresh.isCompleted('abc1'), true);
    assert.equal(fresh.isCompleted('def2'), true);
    assert.equal(fresh.completedIds.size, 2);
  });

  it('unmarks and clears completed puzzles', () => {
    progress.markCompleted('abc1');
    progress.markCompleted('def2');

    assert.equal(progress.unmark('abc1'), true);
    assert.equal(progress.isCompleted('abc1'), false);
    assert.equal(progress.isCompleted('def2'), true);

    progress.clear();
    assert.equal(progress.completedIds.size, 0);
    assert.equal(progress.isCompleted('def2'), false);
  });

  it('saveCompletedIds persists the full set', () => {
    progress.markCompleted('abc1');
    progress.markCompleted('def2');

    const raw = storage.getItem('chess-puzzle-trainer-offline-completed');
    const parsed = JSON.parse(raw);
    assert.deepEqual(parsed.sort(), ['abc1', 'def2']);
  });
});
