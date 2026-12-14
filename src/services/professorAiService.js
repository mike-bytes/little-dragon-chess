const WORKER_URL = "https://little-dragon-api.littledragonchess.workers.dev/";

function hasExactlyTwoSentences(text) {
  if (typeof text !== "string" || !text.trim()) {
    return false;
  }

  const sentences = text.trim().match(/[^.!?]+[.!?]+(?=\s|$)/g);

  return sentences?.length === 2 && sentences.join("").trim() === text.trim();
}

function validateLesson(lesson, solution) {
  if (
    !lesson ||
    typeof lesson.conclusion !== "string" ||
    !lesson.conclusion.trim() ||
    !Array.isArray(lesson.moves) ||
    lesson.moves.length !== solution.length
  ) {
    throw new Error("The AI returned an incomplete lesson.");
  }

  for (let index = 0; index < solution.length; index += 1) {
    const move = lesson.moves[index];

    if (
      !move ||
      move.uci !== solution[index] ||
      !hasExactlyTwoSentences(move.spokenText)
    ) {
      throw new Error(
        `The AI returned an invalid explanation for move ${index + 1}.`
      );
    }
  }

  return lesson;
}

function getRelevantTacticalFacts(facts) {
  if (!facts || typeof facts !== "object" || Array.isArray(facts)) {
    return [];
  }

  const relevantFacts = [];

  const factFields = [
    "newlyPinnedPieces",
    "fork",
    "skewer",
    "discoveredAttacks",
    "underdefendedTargets",
  ];

  for (const field of factFields) {
    const value = facts[field];

    if (value && (Array.isArray(value) ? value.length > 0 : true)) {
      relevantFacts.push({
        type: field,
        details: value,
      });
    }
  }

  return relevantFacts;
}

function validateMoveContext(moveContext, solution) {
  if (!Array.isArray(moveContext) || moveContext.length !== solution.length) {
    throw new Error("The chess move context is incomplete.");
  }

  return moveContext.map((move, index) => {
    if (
      !move ||
      move.uci !== solution[index] ||
      typeof move.san !== "string" ||
      typeof move.from !== "string" ||
      !/^[a-h][1-8]$/.test(move.from) ||
      typeof move.to !== "string" ||
      !/^[a-h][1-8]$/.test(move.to) ||
      !["w", "b"].includes(move.color) ||
      typeof move.piece !== "string" ||
      typeof move.isCapture !== "boolean" ||
      typeof move.isCheck !== "boolean" ||
      typeof move.isCheckmate !== "boolean" ||
      typeof move.isPlayerMove !== "boolean" ||
      !Number.isInteger(move.moveNumber) ||
      move.moveNumber < 1 ||
      !move.tacticalFacts ||
      typeof move.tacticalFacts !== "object" ||
      Array.isArray(move.tacticalFacts)
    ) {
      throw new Error(
        `The chess move context is invalid at move ${index + 1}.`
      );
    }

    return {
      uci: move.uci,
      san: move.san,
      from: move.from,
      to: move.to,
      color: move.color,
      piece: move.piece,
      captured: move.captured || null,
      promotion: move.promotion || null,
      isCapture: move.isCapture,
      isCheck: move.isCheck,
      isCheckmate: move.isCheckmate,
      isPlayerMove: move.isPlayerMove,
      moveNumber: move.moveNumber,
      tacticalFacts: getRelevantTacticalFacts(move.tacticalFacts),
    };
  });
}

export async function generateProfessorLesson(
  puzzle,
  primaryTheme,
  moveContext,
  signal
) {
  if (
    !puzzle ||
    typeof puzzle.fen !== "string" ||
    !Array.isArray(puzzle.solution) ||
    puzzle.solution.length === 0
  ) {
    throw new Error("The puzzle data is incomplete.");
  }

  if (typeof primaryTheme !== "string" || !primaryTheme.trim()) {
    throw new Error("The lesson theme is missing.");
  }

  if (signal?.aborted) {
    throw new DOMException("The request was cancelled.", "AbortError");
  }

  const validatedMoveContext = validateMoveContext(
    moveContext,
    puzzle.solution
  );

  const response = await fetch(WORKER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fen: puzzle.fen,
      solution: puzzle.solution,
      theme: primaryTheme.trim(),
      moveContext: validatedMoveContext,
    }),
    signal,
  });

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("The AI service returned an unreadable response.");
  }

  if (!response.ok) {
    throw new Error(
      result?.error || "The AI service could not generate the lesson."
    );
  }

  return validateLesson(result, puzzle.solution);
}
