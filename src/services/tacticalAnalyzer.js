import { Chess } from "chess.js";

const PIECE_VALUES = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const PIECE_NAMES = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

const DIRECTIONS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const KNIGHT_OFFSETS = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

function squareName(row, col) {
  return `${"abcdefgh"[col]}${8 - row}`;
}

function squareCoordinates(square) {
  if (typeof square !== "string" || !/^[a-h][1-8]$/.test(square)) {
    return null;
  }

  return {
    row: 8 - Number(square[1]),
    col: square.charCodeAt(0) - 97,
  };
}

function getBoard(fen) {
  const chess = new Chess(fen);
  const board = chess.board();
  const pieces = [];

  board.forEach((rank, row) => {
    rank.forEach((piece, col) => {
      if (piece) {
        pieces.push({
          ...piece,
          square: squareName(row, col),
          row,
          col,
        });
      }
    });
  });

  return pieces;
}

function getPieceAt(board, square) {
  return board.find((piece) => piece.square === square) ?? null;
}

function isSliderForDirection(piece, rowDirection, colDirection) {
  if (!piece) {
    return false;
  }

  if (rowDirection === 0 || colDirection === 0) {
    return piece.type === "r" || piece.type === "q";
  }

  return piece.type === "b" || piece.type === "q";
}

function isPathClear(board, from, to) {
  const rowStep = Math.sign(to.row - from.row);
  const colStep = Math.sign(to.col - from.col);

  let row = from.row + rowStep;
  let col = from.col + colStep;

  while (row !== to.row || col !== to.col) {
    if (board.some((piece) => piece.row === row && piece.col === col)) {
      return false;
    }

    row += rowStep;
    col += colStep;
  }

  return true;
}

function attacksSquare(board, attacker, target) {
  if (!attacker || !target || attacker.square === target.square) {
    return false;
  }

  const rowDifference = target.row - attacker.row;
  const colDifference = target.col - attacker.col;
  const absRow = Math.abs(rowDifference);
  const absCol = Math.abs(colDifference);

  if (attacker.type === "p") {
    const direction = attacker.color === "w" ? -1 : 1;

    return rowDifference === direction && absCol === 1;
  }

  if (attacker.type === "n") {
    return (absRow === 2 && absCol === 1) || (absRow === 1 && absCol === 2);
  }

  if (attacker.type === "k") {
    return absRow <= 1 && absCol <= 1;
  }

  const isDiagonal = absRow === absCol && absRow > 0;
  const isStraight =
    (rowDifference === 0 && colDifference !== 0) ||
    (colDifference === 0 && rowDifference !== 0);

  if (
    (attacker.type === "b" && !isDiagonal) ||
    (attacker.type === "r" && !isStraight) ||
    (attacker.type === "q" && !isDiagonal && !isStraight)
  ) {
    return false;
  }

  return isPathClear(board, attacker, target);
}

function getAttackers(board, target, color) {
  return board.filter(
    (piece) => piece.color === color && attacksSquare(board, piece, target)
  );
}

function describePiece(piece) {
  return {
    square: piece.square,
    piece: PIECE_NAMES[piece.type],
    color: piece.color === "w" ? "white" : "black",
  };
}

function getAbsolutePins(board, pinnedColor) {
  const king = board.find(
    (piece) => piece.type === "k" && piece.color === pinnedColor
  );

  if (!king) {
    return [];
  }

  const opponentColor = pinnedColor === "w" ? "b" : "w";
  const pins = [];

  for (const [rowDirection, colDirection] of DIRECTIONS) {
    let row = king.row + rowDirection;
    let col = king.col + colDirection;
    let candidate = null;

    while (row >= 0 && row < 8 && col >= 0 && col < 8) {
      const piece = board.find((item) => item.row === row && item.col === col);

      if (piece) {
        if (!candidate) {
          if (piece.color !== pinnedColor) {
            break;
          }

          candidate = piece;
        } else {
          if (
            piece.color === opponentColor &&
            isSliderForDirection(piece, rowDirection, colDirection)
          ) {
            pins.push({
              ...describePiece(candidate),
              pinType: "absolute",
              pinnedTo: "king",
              kingSquare: king.square,
              pinningPiece: describePiece(piece),
            });
          }

          break;
        }
      }

      row += rowDirection;
      col += colDirection;
    }
  }

  return pins;
}

function getRelativePins(board, pinnedColor) {
  const opponentColor = pinnedColor === "w" ? "b" : "w";
  const pins = [];

  for (const slider of board) {
    if (
      slider.color !== opponentColor ||
      !["r", "b", "q"].includes(slider.type)
    ) {
      continue;
    }

    for (const [rowDirection, colDirection] of DIRECTIONS) {
      if (!isSliderForDirection(slider, rowDirection, colDirection)) {
        continue;
      }

      let row = slider.row + rowDirection;
      let col = slider.col + colDirection;
      let candidate = null;

      while (row >= 0 && row < 8 && col >= 0 && col < 8) {
        const piece = board.find(
          (item) => item.row === row && item.col === col
        );

        if (piece) {
          if (!candidate) {
            if (piece.color !== pinnedColor) {
              break;
            }

            candidate = piece;
          } else {
            if (
              piece.color === pinnedColor &&
              PIECE_VALUES[piece.type] > PIECE_VALUES[candidate.type]
            ) {
              pins.push({
                ...describePiece(candidate),
                pinType: "relative",
                pinnedTo: describePiece(piece),
                pinningPiece: describePiece(slider),
              });
            }

            break;
          }
        }

        row += rowDirection;
        col += colDirection;
      }
    }
  }

  return pins;
}

function getPins(board, color) {
  return [...getAbsolutePins(board, color), ...getRelativePins(board, color)];
}

function getFork(board, move) {
  const attacker = getPieceAt(board, move.to);

  if (!attacker) {
    return null;
  }

  const targets = board.filter(
    (piece) =>
      piece.color !== attacker.color && attacksSquare(board, attacker, piece)
  );

  const valuableTargets = targets.filter(
    (piece) => PIECE_VALUES[piece.type] >= 5
  );

  if (targets.length < 2 || valuableTargets.length === 0) {
    return null;
  }

  return {
    attackingPiece: describePiece(attacker),
    targets: targets.map(describePiece),
  };
}

function getSkewer(board, move) {
  const attacker = getPieceAt(board, move.to);

  if (!attacker || !["r", "b", "q"].includes(attacker.type)) {
    return null;
  }

  for (const [rowDirection, colDirection] of DIRECTIONS) {
    if (!isSliderForDirection(attacker, rowDirection, colDirection)) {
      continue;
    }

    let row = attacker.row + rowDirection;
    let col = attacker.col + colDirection;
    let firstTarget = null;

    while (row >= 0 && row < 8 && col >= 0 && col < 8) {
      const piece = board.find((item) => item.row === row && item.col === col);

      if (piece) {
        if (piece.color === attacker.color) {
          break;
        }

        if (!firstTarget) {
          firstTarget = piece;
        } else {
          if (PIECE_VALUES[firstTarget.type] > PIECE_VALUES[piece.type]) {
            return {
              attackingPiece: describePiece(attacker),
              exposedPiece: describePiece(firstTarget),
              pieceBehind: describePiece(piece),
            };
          }

          break;
        }
      }

      row += rowDirection;
      col += colDirection;
    }
  }

  return null;
}

function getDiscoveredAttacks(beforeBoard, afterBoard, move) {
  const movedPiece = getPieceAt(afterBoard, move.to);

  if (!movedPiece) {
    return [];
  }

  const attacks = [];

  for (const attacker of afterBoard) {
    if (
      attacker.color !== movedPiece.color ||
      attacker.square === move.to ||
      !["r", "b", "q"].includes(attacker.type)
    ) {
      continue;
    }

    for (const target of afterBoard) {
      if (
        target.color === attacker.color ||
        PIECE_VALUES[target.type] < 3 ||
        !attacksSquare(afterBoard, attacker, target)
      ) {
        continue;
      }

      const wasAlreadyAttacked = beforeBoard.some(
        (oldAttacker) =>
          oldAttacker.square === attacker.square &&
          oldAttacker.color === attacker.color &&
          attacksSquare(beforeBoard, oldAttacker, {
            ...target,
            ...squareCoordinates(target.square),
          })
      );

      if (!wasAlreadyAttacked) {
        attacks.push({
          attackingPiece: describePiece(attacker),
          target: describePiece(target),
          openedBy: describePiece({
            ...movedPiece,
            square: move.from,
          }),
        });
      }
    }
  }

  return attacks;
}

function getUnderdefendedTargets(board, attackingColor) {
  const defendingColor = attackingColor === "w" ? "b" : "w";
  const targets = [];

  for (const target of board) {
    if (target.color !== defendingColor || target.type === "k") {
      continue;
    }

    const attackers = getAttackers(board, target, attackingColor);
    const defenders = getAttackers(board, target, defendingColor);

    if (attackers.length > 0 && attackers.length > defenders.length) {
      targets.push({
        ...describePiece(target),
        attackers: attackers.length,
        defenders: defenders.length,
        status: defenders.length === 0 ? "undefended" : "underdefended",
      });
    }
  }

  return targets;
}

function comparePins(beforePins, afterPins) {
  return afterPins.filter(
    (afterPin) =>
      !beforePins.some(
        (beforePin) =>
          beforePin.square === afterPin.square &&
          beforePin.pinType === afterPin.pinType &&
          beforePin.pinningPiece.square === afterPin.pinningPiece.square
      )
  );
}

export function analyzeMoveTactics(move) {
  const beforeBoard = getBoard(move.previousFen);
  const afterBoard = getBoard(move.resultingFen);

  const movingColor = move.color;
  const opponentColor = movingColor === "w" ? "b" : "w";

  const pinsBefore = getPins(beforeBoard, movingColor);
  const pinsAfter = getPins(afterBoard, movingColor);

  const opponentPinsBefore = getPins(beforeBoard, opponentColor);
  const opponentPinsAfter = getPins(afterBoard, opponentColor);

  return {
    pinsBefore,
    pinsAfter,
    opponentPinsBefore,
    opponentPinsAfter,
    newlyPinnedPieces: comparePins(
      [...pinsBefore, ...opponentPinsBefore],
      [...pinsAfter, ...opponentPinsAfter]
    ),
    fork: getFork(afterBoard, move),
    skewer: getSkewer(afterBoard, move),
    discoveredAttacks: getDiscoveredAttacks(beforeBoard, afterBoard, move),
    underdefendedTargets: getUnderdefendedTargets(afterBoard, movingColor),
  };
}

export function analyzeSolutionTactics(moves) {
  if (!Array.isArray(moves)) {
    throw new Error("Invalid move list for tactical analysis.");
  }

  return moves.map((move) => ({
    ...move,
    tacticalFacts: analyzeMoveTactics(move),
  }));
}
