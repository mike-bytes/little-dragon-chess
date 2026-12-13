export class PuzzleCompletionService {
  constructor({ session, lessonProgress, puzzleRatings, dragonProfile }) {
    this.session = session;
    this.lessonProgress = lessonProgress;
    this.puzzleRatings = puzzleRatings;
    this.dragonProfile = dragonProfile;
  }

  getSelectedTheme(currentPuzzle) {
    return (
      currentPuzzle.theme ??
      (Array.isArray(this.session.state.lesson.theme)
        ? currentPuzzle.themes?.find((theme) =>
            this.session.state.lesson.theme.includes(theme)
          )
        : this.session.state.lesson.theme)
    );
  }

  recordIncorrectMove() {
    const currentPuzzle = this.session.state.currentPuzzle;

    if (!currentPuzzle) {
      throw new Error("There is no active puzzle");
    }

    const selectedTheme = this.getSelectedTheme(currentPuzzle);

    if (this.session.state.ratingEligible && selectedTheme) {
      this.puzzleRatings.recordPuzzleResult({
        theme: selectedTheme,
        puzzleRating: currentPuzzle.rating,
        solvedWithoutMistakes: false,
      });

      this.puzzleRatings.save();
    }

    return {
      selectedTheme,
      ratingRecorded:
        this.session.state.ratingEligible && Boolean(selectedTheme),
      puzzleRatings: this.puzzleRatings.state,
    };
  }

  completePuzzle() {
    if (!this.session.state.currentPuzzle) {
      throw new Error("There is no active puzzle");
    }

    const currentPuzzle = this.session.state.currentPuzzle;
    const previousLevel = this.dragonProfile.state.level;
    const hadIncorrectMove = this.session.state.currentPuzzleHadIncorrectMove;
    const ratingEligible = this.session.state.ratingEligible;

    const selectedTheme = this.getSelectedTheme(currentPuzzle);

    // Incorrect results were already recorded on the first mistake.
    // Clean results are recorded here only when the puzzle is rating-eligible.
    if (!hadIncorrectMove && ratingEligible && selectedTheme) {
      this.puzzleRatings.recordPuzzleResult({
        theme: selectedTheme,
        puzzleRating: currentPuzzle.rating,
        solvedWithoutMistakes: true,
      });

      this.puzzleRatings.save();
    }

    if (hadIncorrectMove) {
      this.session.recordSolvedPuzzleWithMistake();
    } else {
      this.session.recordCorrectPuzzle();

      this.lessonProgress.recordPuzzleCompleted(
        this.session.state.lesson.id,
        this.session.state.targetRating
      );
    }

    this.dragonProfile.addSnacks(10);

    return {
      hadIncorrectMove,
      ratingRecorded:
        !hadIncorrectMove && ratingEligible && Boolean(selectedTheme),
      lessonCompleted: !hadIncorrectMove && this.session.state.completed,
      levelChanged: previousLevel !== this.dragonProfile.state.level,
      puzzleRating: currentPuzzle.rating,
      selectedTheme,
      dragonProfile: this.dragonProfile.state,
      puzzleRatings: this.puzzleRatings.state,
      session: this.session.state,
      lessonProgress: this.lessonProgress.state,
    };
  }
}
