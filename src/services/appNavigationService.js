const NAVIGATION_STORAGE_KEY = "chess-puzzle-trainer-navigation";

export class AppNavigationService {
  constructor(lessons, validScreens, getStorage = () => localStorage) {
    this.lessons = lessons;
    this.validScreens = validScreens;
    this.getStorage = getStorage;
  }

  save(state) {
    const navigationState = {
      version: 1,
      currentScreen: state.currentScreen,
      selectedLessonId: state.selectedLesson?.id ?? null,
      profileReturnScreen: state.profileReturnScreen,
      tutorialReturnScreen: state.tutorialReturnScreen,
    };

    try {
      this.getStorage().setItem(
        NAVIGATION_STORAGE_KEY,
        JSON.stringify(navigationState)
      );
    } catch {
      // Navigation persistence is optional if browser storage is unavailable.
    }
  }

  restore() {
    let savedState;

    try {
      const saved = this.getStorage().getItem(NAVIGATION_STORAGE_KEY);

      if (!saved) return null;

      savedState = JSON.parse(saved);
    } catch {
      return null;
    }

    if (
      savedState?.version !== 1 ||
      !this.validScreens.includes(savedState.currentScreen)
    ) {
      return null;
    }

    const selectedLesson = savedState.selectedLessonId
      ? this.lessons.find((lesson) => lesson.id === savedState.selectedLessonId)
      : null;

    if (savedState.currentScreen === "overview" && !selectedLesson) {
      return null;
    }

    return {
      currentScreen: savedState.currentScreen,
      selectedLesson,
      profileReturnScreen: this.validScreens.includes(
        savedState.profileReturnScreen
      )
        ? savedState.profileReturnScreen
        : "dragonland",
      tutorialReturnScreen: this.validScreens.includes(
        savedState.tutorialReturnScreen
      )
        ? savedState.tutorialReturnScreen
        : "dragonland",
    };
  }
}
