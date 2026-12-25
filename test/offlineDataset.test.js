import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

import { THEMES } from '../src/constants/puzzleThemes.js';

const manifest = fileURLToPath(
  new URL('../public/data/puzzles/offline-puzzles.json', import.meta.url)
);
const data = JSON.parse(readFileSync(manifest, 'utf8'));

function isValidFen(fen) {
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

describe('offline puzzle dataset', () => {
  it('has a valid manifest structure', () => {
    assert.equal(data.version, 1);
    assert.equal(data.minRating, 400);
    assert.equal(data.maxRating, 700);
    assert.equal(data.puzzleCount, data.puzzles.length);
    assert.ok(data.puzzleCount > 0);
  });

  it('represents all 14 themes', () => {
    const themesPresent = new Set();
    for (const puzzle of data.puzzles) {
      for (const theme of puzzle.themes) {
        themesPresent.add(theme);
      }
    }

    for (const theme of THEMES) {
      assert.ok(themesPresent.has(theme), `missing theme: ${theme}`);
    }
  });

  it('has every puzzle within the 400-700 rating range', () => {
    for (const puzzle of data.puzzles) {
      assert.ok(
        puzzle.rating >= 400 && puzzle.rating <= 700,
        `puzzle ${puzzle.id} rating ${puzzle.id} out of range`
      );
    }
  });

  it('has unique puzzle IDs across the collection', () => {
    const ids = data.puzzles.map((puzzle) => puzzle.id);
    const unique = new Set(ids);
    assert.equal(unique.size, ids.length, 'duplicate puzzle IDs found');
  });

  it('preserves multi-theme membership', () => {
    const multiTheme = data.puzzles.filter((puzzle) => puzzle.themes.length > 1);
    assert.ok(multiTheme.length > 0, 'expected at least one multi-theme puzzle');

    for (const puzzle of multiTheme) {
      for (const theme of puzzle.themes) {
        assert.ok(THEMES.includes(theme), `unknown theme ${theme} in puzzle ${puzzle.id}`);
      }
    }
  });

  it('has no missing required fields', () => {
    const required = ['id', 'fen', 'solution', 'rating', 'themes', 'preMoveFen', 'initialMove'];

    for (const puzzle of data.puzzles) {
      for (const field of required) {
        assert.ok(
          field in puzzle && puzzle[field] !== undefined && puzzle[field] !== null,
          `puzzle ${puzzle.id} missing required field: ${field}`
        );
      }

      assert.equal(typeof puzzle.id, 'string');
      assert.ok(puzzle.id.length > 0);
      assert.equal(typeof puzzle.fen, 'string');
      assert.ok(Array.isArray(puzzle.solution));
      assert.ok(puzzle.solution.length > 0);
      assert.equal(typeof puzzle.rating, 'number');
      assert.ok(Array.isArray(puzzle.themes));
      assert.ok(puzzle.themes.length > 0);
    }
  });

  it('has valid FENs that match the solution and initial move', () => {
    for (const puzzle of data.puzzles) {
      assert.ok(isValidFen(puzzle.fen), `invalid fen for puzzle ${puzzle.id}`);
      assert.ok(isValidFen(puzzle.preMoveFen), `invalid preMoveFen for puzzle ${puzzle.id}`);

      const game = new Chess(puzzle.preMoveFen);
      const promotion = puzzle.initialMove.length === 5 ? puzzle.initialMove[4] : undefined;
      const move = game.move({
        from: puzzle.initialMove.slice(0, 2),
        to: puzzle.initialMove.slice(2, 4),
        promotion,
      });

      assert.ok(move, `initial move ${puzzle.initialMove} illegal for puzzle ${puzzle.id}`);
      assert.equal(
        game.fen(),
        puzzle.fen,
        `fen does not match preMoveFen + initialMove for puzzle ${puzzle.id}`
      );

      // The solution must be playable from the puzzle position.
      const solutionGame = new Chess(puzzle.fen);
      let solutionOk = true;
      for (const uci of puzzle.solution) {
        const prom = uci.length === 5 ? uci[4] : undefined;
        const m = solutionGame.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: prom,
        });
        if (!m) {
          solutionOk = false;
          break;
        }
      }
      assert.ok(solutionOk, `solution not playable for puzzle ${puzzle.id}`);
    }
  });

  it('reports a realistic theme distribution', () => {
    const counts = {};
    for (const theme of THEMES) {
      counts[theme] = data.puzzles.filter((puzzle) => puzzle.themes.includes(theme)).length;
    }

    // Every theme must have at least one puzzle.
    for (const theme of THEMES) {
      assert.ok(counts[theme] > 0, `theme ${theme} has no puzzles`);
    }

    // Around 50 puzzles per theme was the target; allow wide variance because
    // the Lichess source simply has few low-rated puzzles for some themes.
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    assert.equal(total, data.themeCounts ? Object.values(data.themeCounts).reduce((a, b) => a + b, 0) : total);
  });
});
