import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";

import { analyzeMoveTactics } from "../src/services/tacticalAnalyzer.js";

function createMove(fen, uci) {
  const chess = new Chess(fen);

  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci[4];

  const move = chess.move({
    from,
    to,
    ...(promotion ? { promotion } : {}),
  });

  assert.ok(move, `Expected legal move: ${uci}`);

  return {
    uci,
    from,
    to,
    color: move.color,
    previousFen: fen,
    resultingFen: chess.fen(),
  };
}

test("detects an absolute pin", () => {
  const move = createMove("k3r3/8/8/8/8/8/P3N3/4K3 w - - 0 1", "a2a3");

  const result = analyzeMoveTactics(move);

  assert.ok(
    result.pinsBefore.some(
      (pin) =>
        pin.square === "e2" &&
        pin.pinType === "absolute" &&
        pin.pinningPiece.square === "e8"
    )
  );
});

test("detects a relative pin", () => {
  const move = createMove("k3r3/8/8/8/4N3/8/P7/4Q2K w - - 0 1", "a2a3");

  const result = analyzeMoveTactics(move);

  assert.ok(
    result.pinsBefore.some(
      (pin) =>
        pin.square === "e4" &&
        pin.pinType === "relative" &&
        pin.pinnedTo.square === "e1"
    )
  );
});

test("detects a fork against a king and rook", () => {
  const move = createMove("3k3r/8/8/4N3/8/8/8/K7 w - - 0 1", "e5f7");

  const result = analyzeMoveTactics(move);

  assert.ok(result.fork);
  assert.equal(result.fork.attackingPiece.square, "f7");

  const targetSquares = result.fork.targets.map((target) => target.square);

  assert.ok(targetSquares.includes("d8"));
  assert.ok(targetSquares.includes("h8"));
});

test("detects a skewer", () => {
  const move = createMove("k3r3/4q3/8/8/8/8/8/4R2K w - - 0 1", "e1e4");

  const result = analyzeMoveTactics(move);

  assert.ok(result.skewer);
  assert.equal(result.skewer.attackingPiece.square, "e4");
  assert.equal(result.skewer.exposedPiece.square, "e7");
  assert.equal(result.skewer.pieceBehind.square, "e8");
});

test("detects a discovered attack", () => {
  const move = createMove("k3q3/8/8/8/8/8/4B3/4R2K w - - 0 1", "e2f3");

  const result = analyzeMoveTactics(move);

  assert.ok(
    result.discoveredAttacks.some(
      (attack) =>
        attack.attackingPiece.square === "e1" &&
        attack.target.square === "e8" &&
        attack.openedBy.square === "e2"
    )
  );
});

test("detects an undefended enemy target", () => {
  const move = createMove("k6r/8/8/8/8/8/8/K5R1 w - - 0 1", "g1h1");

  const result = analyzeMoveTactics(move);

  assert.ok(
    result.underdefendedTargets.some(
      (target) => target.square === "h8" && target.status === "undefended"
    )
  );
});

test("detects a pin against the opponent", () => {
  const move = createMove("k3q3/4n3/8/8/8/8/P7/4R2K w - - 0 1", "a2a3");

  const result = analyzeMoveTactics(move);

  assert.ok(
    result.opponentPinsBefore.some(
      (pin) =>
        pin.square === "e7" &&
        pin.pinType === "relative" &&
        pin.pinnedTo.square === "e8"
    )
  );
});

test("does not report tactical candidates for a quiet move", () => {
  const move = createMove("7k/8/8/8/8/8/P7/K7 w - - 0 1", "a2a3");

  const result = analyzeMoveTactics(move);

  assert.equal(result.fork, null);
  assert.equal(result.skewer, null);
  assert.deepEqual(result.discoveredAttacks, []);
  assert.deepEqual(result.underdefendedTargets, []);
  assert.deepEqual(result.pinsBefore, []);
  assert.deepEqual(result.pinsAfter, []);
  assert.deepEqual(result.opponentPinsBefore, []);
  assert.deepEqual(result.opponentPinsAfter, []);
  assert.deepEqual(result.newlyPinnedPieces, []);
});
