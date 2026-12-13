import LESSONS, { LESSON_CONFIG } from "../lessons/lessonMetadata.js";
import { selectPuzzle } from "./puzzleSelectionService.js";
import { getPuzzleById } from "./puzzleService.js";

const SESSION_STORAGE_KEY = "chess-puzzle-trainer-session";

/**
 * Manages an active lesson's puzzle session.
 */
export class PuzzleSessionService {
  constructor({
    lessons = LESSONS,
    select = selectPuzzle,
    retrieve = getPuzzleById,
    storage = globalThis.localStorage,
  } = {}) {
    this.lessons = lessons;
    this.select = select;
    this.retrieve = retrieve;
    this.storage = storage;

    this.lesson = null;
    this.targetRating = null;
    this.completedCount = 0;
    this.seenPuzzleIds = new Set();
    this.unavailablePuzzleIds = new Set();
    this.currentPuzzle = null;
    this.currentPuzzleHadIncorrectMove = false;
    this.ratingEligible = true;
  }

  get state() {
    return {
      lesson: this.lesson,
      targetRating: this.targetRating,
      completedCount: this.completedCount,
      puzzlesToComplete: LESSON_CONFIG.puzzlesToComplete,
      completed: this.completedCount >= LESSON_CONFIG.puzzlesToComplete,
      currentPuzzle: this.currentPuzzle,
      currentPuzzleHadIncorrectMove: this.currentPuzzleHadIncorrectMove,
      ratingEligible: this.ratingEligible,
    };
  }

  startLesson(
    lessonId,
    startingRating = null,
    completedCount = 0,
    { preserveActivePuzzle = false } = {}
  ) {
    const lesson = this.lessons.find((item) => item.id === lessonId);

    if (!lesson) {
      throw new Error(`Unknown lesson: ${lessonId}`);
    }

    const initialRating = startingRating ?? lesson.startingRating;

    if (!Number.isFinite(initialRating)) {
      throw new Error("Starting rating must be a finite number");
    }

    if (
      !Number.isInteger(completedCount) ||
      completedCount < 0 ||
      completedCount > LESSON_CONFIG.puzzlesToComplete
    ) {
      throw new Error("Completed count is outside the valid range");
    }

    this.lesson = lesson;
    this.targetRating = Math.max(
      lesson.ratingMin,
      Math.min(initialRating, lesson.ratingMax)
    );
    this.completedCount = completedCount;
    this.currentPuzzle = null;
    this.currentPuzzleHadIncorrectMove = false;
    this.ratingEligible = true;
    this.unavailablePuzzleIds.clear();

    if (!preserveActivePuzzle) {
      this.clearActivePuzzle();
    }

    return this.state;
  }

  clearActivePuzzle() {
    try {
      this.storage.removeItem(SESSION_STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  saveActivePuzzle(engineSnapshot) {
    if (!this.currentPuzzle || !this.lesson) return false;

    const savedSession = {
      version: 1,
      lessonId: this.lesson.id,
      puzzle: this.currentPuzzle,
      currentPuzzleHadIncorrectMove: this.currentPuzzleHadIncorrectMove,
      ratingEligible: this.ratingEligible,
      engineSnapshot,
    };

    try {
      this.storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(savedSession));
      return true;
    } catch {
      return false;
    }
  }

  restoreActivePuzzle(lessonId) {
    let savedSession;

    try {
      const saved = this.storage.getItem(SESSION_STORAGE_KEY);
      if (!saved) return null;

      savedSession = JSON.parse(saved);
    } catch {
      return null;
    }

    if (
      savedSession?.version !== 1 ||
      savedSession.lessonId !== lessonId ||
      !savedSession.puzzle?.id ||
      typeof savedSession.puzzle.fen !== "string" ||
      !Array.isArray(savedSession.puzzle.solution) ||
      typeof savedSession.currentPuzzleHadIncorrectMove !== "boolean" ||
      (savedSession.ratingEligible !== undefined &&
        typeof savedSession.ratingEligible !== "boolean") ||
      typeof savedSession.engineSnapshot?.fen !== "string" ||
      !Number.isInteger(savedSession.engineSnapshot.solutionIndex) ||
      !Number.isInteger(savedSession.engineSnapshot.playerMovesCount)
    ) {
      return null;
    }

    this.currentPuzzle = savedSession.puzzle;
    this.currentPuzzleHadIncorrectMove =
      savedSession.currentPuzzleHadIncorrectMove;
    this.ratingEligible = savedSession.ratingEligible ?? true;

    this.seenPuzzleIds.add(savedSession.puzzle.id);

    return {
      puzzle: savedSession.puzzle,
      engineSnapshot: savedSession.engineSnapshot,
    };
  }

  async loadNextPuzzle() {
    if (!this.lesson) {
      throw new Error("Start a lesson before loading a puzzle");
    }
    if (this.state.completed) {
      throw new Error("The lesson is already completed");
    }
    if (this.currentPuzzle) {
      throw new Error("Complete the active puzzle before loading another");
    }

    const selected = await this.select({
      lesson: this.lesson,
      targetRating: this.targetRating,
      seenPuzzleIds: this.seenPuzzleIds,
      unavailablePuzzleIds: this.unavailablePuzzleIds,
    });

    try {
      const puzzle = await this.retrieve(selected);

      this.seenPuzzleIds.add(selected.id);
      this.currentPuzzle = {
        ...puzzle,
        theme: selected.theme,
      };
      this.currentPuzzleHadIncorrectMove = false;
      this.ratingEligible = true;

      return this.currentPuzzle;
    } catch (error) {
      this.unavailablePuzzleIds.add(selected.id);
      throw error;
    }
  }

  markCurrentPuzzleRatingIneligible() {
    if (!this.currentPuzzle) {
      return false;
    }

    this.ratingEligible = false;
    return true;
  }

  recordCorrectPuzzle() {
    if (!this.currentPuzzle) {
      throw new Error("There is no active puzzle");
    }

    this.completedCount += 1;
    this.targetRating = Math.min(
      this.lesson.ratingMax,
      this.targetRating + LESSON_CONFIG.ratingAdjustment.correct
    );
    this.currentPuzzle = null;
    this.currentPuzzleHadIncorrectMove = false;
    this.ratingEligible = true;
    this.clearActivePuzzle();

    return this.state;
  }

  recordSolvedPuzzleWithMistake() {
    if (!this.currentPuzzle) {
      throw new Error("There is no active puzzle");
    }

    if (!this.currentPuzzleHadIncorrectMove) {
      throw new Error("The active puzzle has no recorded incorrect moves");
    }

    this.currentPuzzle = null;
    this.currentPuzzleHadIncorrectMove = false;
    this.ratingEligible = true;
    this.clearActivePuzzle();

    return this.state;
  }

  abandonCurrentPuzzle() {
    if (!this.currentPuzzle) {
      throw new Error("There is no active puzzle");
    }

    this.currentPuzzle = null;
    this.currentPuzzleHadIncorrectMove = false;
    this.ratingEligible = true;
    this.clearActivePuzzle();

    return this.state;
  }

  recordIncorrectMove() {
    if (!this.currentPuzzle) {
      throw new Error("There is no active puzzle");
    }

    this.currentPuzzleHadIncorrectMove = true;
    this.targetRating = Math.max(
      this.lesson.ratingMin,
      this.targetRating + LESSON_CONFIG.ratingAdjustment.incorrect
    );

    return this.state;
  }
}
