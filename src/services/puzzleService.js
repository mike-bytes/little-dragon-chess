import { Chess } from "chess.js";
import { fetchRandomPuzzle, fetchPuzzleById } from "./lichessService.js";

const SOURCE = "lichess";

/**
 * Fetch a random puzzle from Lichess and convert it into the internal puzzle
 * format used by the application.
 *
 * @returns {Promise<Object>} { id, fen, solution, rating, themes, source }
 * @throws {Error} if the puzzle cannot be fetched or parsed
 */
export async function getNextPuzzle() {
  const raw = await fetchRandomPuzzle();
  return parseLichessPuzzle(raw);
}

/**
 * Retrieve a selected puzzle's full details from Lichess.
 *
 * @param {{id: string, rating: number, theme: string}} selectedPuzzle
 * @returns {Promise<Object>} Parsed internal puzzle object.
 */
export async function getPuzzleById(
  selectedPuzzle,
  fetchPuzzle = fetchPuzzleById
) {
  if (
    !selectedPuzzle ||
    typeof selectedPuzzle.id !== "string" ||
    !selectedPuzzle.id
  ) {
    throw new Error("A valid selected puzzle is required");
  }

  const raw = await fetchPuzzle(selectedPuzzle.id);
  const puzzle = parseLichessPuzzle(raw);

  if (puzzle.id !== selectedPuzzle.id) {
    throw new Error(
      `Lichess returned puzzle ${puzzle.id} instead of ${selectedPuzzle.id}`
    );
  }

  if (
    typeof puzzle.fen !== "string" ||
    !Array.isArray(puzzle.solution) ||
    puzzle.solution.length === 0 ||
    !Number.isFinite(puzzle.rating)
  ) {
    throw new Error(
      `Invalid puzzle data returned for puzzle ${selectedPuzzle.id}`
    );
  }

  return puzzle;
}

/**
 * Convert a raw Lichess puzzle response into the internal puzzle object.
 *
 * Lichess does not guarantee a `fen` field, so the puzzle's starting position
 * is reconstructed from the game PGN using chess.js:
 *   1. replay the game moves up to `initialPly`
 *   2. apply `lastMove` to reach the actual puzzle position
 *
 * The internal format is intentionally independent of the Lichess response.
 *
 * @param {Object} raw - raw Lichess puzzle API response
 * @returns {Object} { id, fen, preMoveFen, initialMove, solution, rating, themes, source }
 * @throws {Error} if the response is malformed or the position cannot be rebuilt
 */
export function parseLichessPuzzle(raw) {
  if (!raw || !raw.game || !raw.puzzle) {
    throw new Error(
      "Invalid Lichess puzzle response: missing game or puzzle data"
    );
  }

  const { game, puzzle } = raw;

  const id = puzzle.id;
  const rating = puzzle.rating;
  const themes = Array.isArray(puzzle.themes) ? puzzle.themes : [];
  const solution = Array.isArray(puzzle.solution) ? puzzle.solution : [];
  const lastMove = typeof puzzle.lastMove === "string" ? puzzle.lastMove : null;

  const reconstructed = reconstructFen(
    game.pgn,
    puzzle.initialPly,
    lastMove,
    puzzle.fen
  );

  return {
    id,
    fen: reconstructed.fen,
    preMoveFen: reconstructed.preMoveFen ?? null,
    initialMove: reconstructed.initialMove ?? null,
    solution,
    rating,
    themes,
    source: SOURCE,
  };
}

/**
 * Reconstruct the puzzle's starting FEN from the game PGN.
 *
 * In the Lichess puzzle API, `initialPly` is the number of plies played before
 * `lastMove`. Replaying `initialPly` plies and then applying `lastMove` yields
 * the position the user is expected to solve.
 *
 * Fallback chain:
 *   1. rebuild from PGN + initialPly + lastMove (preferred, no fen assumed)
 *   2. the `fen` field on the response, if present
 *
 * @param {string} pgn - the game PGN movetext
 * @param {number} initialPly - plies played before lastMove
 * @param {string} lastMove - the move that leads to the puzzle position (UCI)
 * @param {string} fen - optional FEN field from the response (fallback only)
 * @returns {Object} { fen, preMoveFen, initialMove }
 * @throws {Error} if no position can be determined
 */
function reconstructFen(pgn, initialPly, lastMove, fen) {
  if (typeof pgn === "string" && pgn.length > 0) {
    try {
      const rebuilt = rebuildFenFromPgn(pgn, initialPly, lastMove);
      if (rebuilt) {
        return rebuilt;
      }
    } catch (error) {
      // fall through to the fallback below
    }
  }

  if (typeof fen === "string" && fen.length > 0) {
    return { fen, preMoveFen: null, initialMove: null };
  }

  throw new Error(
    "Unable to reconstruct puzzle position from Lichess response"
  );
}

/**
 * Replay `initialPly` plies from the PGN, then apply `lastMove`.
 * @returns {Object|null} { fen, preMoveFen, initialMove } or null if it could not be built
 */
function rebuildFenFromPgn(pgn, initialPly, lastMove) {
  const reference = new Chess();
  reference.loadPgn(pgn);
  const moves = reference.history({ verbose: true });

  const game = new Chess();
  const pliesToReplay = Math.min(
    Math.max(Number(initialPly) || 0, 0),
    moves.length
  );
  for (let i = 0; i < pliesToReplay; i++) {
    const move = moves[i];
    if (
      !game.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion || undefined,
      })
    ) {
      throw new Error("Illegal move encountered while replaying PGN");
    }
  }

  // Position immediately before the opponent's last move.
  const preMoveFen = game.fen();

  if (typeof lastMove === "string" && lastMove.length >= 4) {
    const promotion = lastMove.length === 5 ? lastMove[4] : undefined;
    if (
      !game.move({
        from: lastMove.slice(0, 2),
        to: lastMove.slice(2, 4),
        promotion,
      })
    ) {
      throw new Error("Illegal last move");
    }
  }

  return {
    preMoveFen,
    fen: game.fen(),
    initialMove: lastMove,
  };
}
