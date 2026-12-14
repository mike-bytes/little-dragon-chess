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

function validateMoveContext(moveContext, solution) {
  if (!Array.isArray(moveContext) || moveContext.length !== solution.length) {
    throw new Error("The chess move context is incomplete.");
  }

  for (let index = 0; index < solution.length; index += 1) {
    const move = moveContext[index];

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
      typeof move.previousFen !== "string" ||
      move.previousFen.length < 20 ||
      move.previousFen.length > 100 ||
      typeof move.resultingFen !== "string" ||
      move.resultingFen.length < 20 ||
      move.resultingFen.length > 100 ||
      typeof move.isCapture !== "boolean" ||
      typeof move.isCheck !== "boolean" ||
      typeof move.isCheckmate !== "boolean" ||
      typeof move.isPlayerMove !== "boolean" ||
      !Number.isInteger(move.moveNumber) ||
      move.moveNumber < 1 ||
      !move.tacticalFacts ||
      typeof move.tacticalFacts !== "object"
    ) {
      throw new Error(
        `The chess move context is invalid at move ${index + 1}.`
      );
    }
  }

  return moveContext;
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
