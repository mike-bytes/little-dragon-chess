<template>
  <div
    class="app"
    :class="{ 'app--christmas': isChristmasTheme }"
  >
    <!-- Landscape overlay: shown when mobile device is not in portrait mode -->
    <div
      v-if="isMobile && isLandscape"
      class="landscape-overlay"
    >
      <div class="landscape-overlay__content">
        <span class="landscape-overlay__icon">↻</span>
        <p class="landscape-overlay__text">
          Please rotate your device to portrait mode
        </p>
      </div>
    </div>

    <AppHeader
      v-if="currentScreen !== 'dragon-introduction'"
      ref="appHeaderRef"
      :current-screen="currentScreen"
      :profile="dragonProfileState"
      :music-enabled="musicEnabled"
      :music-tracks="musicTracks"
      :current-track-index="currentTrackIndex"
      :lesson-title="currentLessonTheme"
      :christmas-mode="isChristmasTheme"
      :shuffle="musicShuffle"
      :repeat-mode="musicRepeatMode"
      @toggle-music="toggleMusic"
      @next-track="nextMusicTrack"
      @previous-track="previousMusicTrack"
      @select-track="selectMusicTrack"
      @select-station="handleStationSelect"
      @toggle-shuffle="toggleMusicShuffle"
      @cycle-repeat="cycleMusicRepeat"
      @back="handleBack"
      @open-profile="openDragonProfile"
      @music-modal-changed="handleMusicModalChanged"
    />

    <main
      class="main-content"
      :class="{
        'main-content--fullscreen': currentScreen === 'dragon-introduction',
      }"
    >
      <DragonIntroduction
        v-if="currentScreen === 'dragon-introduction'"
        @continue="handleDragonIntroductionComplete"
      />

      <DragonlandScreen
        v-if="currentScreen === 'dragonland'"
        :lessons="lessonNavigationItems"
        :current-lesson-id="nextAvailableLessonId"
        :is-christmas-map="isChristmasTheme"
        @christmas-theme-change="handleChristmasThemeChange"
        @select-lesson="handleLessonSelection"
      />

      <LessonScreen
        v-if="currentScreen === 'lesson' && selectedLesson"
        :lesson="selectedLesson"
        :example="selectedLessonExample"
        :progress="selectedLessonProgress"
        @start="startSelectedLesson"
      />

      <ProfessorLesson
        v-if="currentScreen === 'professor' && puzzle"
        ref="puzzleScreenRef"
        :puzzle="puzzle"
        :primary-theme="currentLessonTheme"
        :lesson-introduction="currentLessonIntroduction"
        :opening-animation-enabled="!isPuzzleOpeningPlayed"
        @exit="returnToPuzzle"
        @start-puzzles="returnToPuzzle"
        @solution-viewed="handleProfessorSolutionViewed"
        @opening-complete="handlePuzzleOpeningComplete"
      />

      <ProfileScreen
        v-if="currentScreen === 'dragon-profile'"
        :profile="dragonProfileState"
        :overall-rating="puzzleRatingState?.overall"
        :theme-ratings="
          puzzleRatingState
            ? Object.entries(puzzleRatingState.themes).map(
              ([theme, rating]) => ({
                theme,
                rating: rating.rating,
                highestRating: rating.highestRating,
                highestPuzzleRatingSolved: rating.highestPuzzleRatingSolved,
                puzzlesPlayed: rating.puzzlesPlayed,
              })
            )
            : []
        "
        @back="handleDragonProfileBack"
        @rename="handleDragonRename"
        @select-stage="handleDragonStageSelection"
      />

      <PuzzleScreen
        v-if="currentLesson"
        v-show="currentScreen === 'puzzle'"
        ref="puzzleScreenRef"
        :lesson="currentLesson"
        :lesson-progress="currentLessonProgress"
        :dragon-profile="dragonProfileState"
        :companion-state="companionState"
        :completed-count="completedCount"
        :puzzles-to-complete="puzzlesToComplete"
        :target-rating="targetRating"
        :loading="loading"
        :error="error"
        :puzzle="puzzle"
        :puzzle-completed="engine?.state.completed ?? false"
        :board-fen="boardFen"
        :pre-move-fen="puzzle?.preMoveFen ?? null"
        :initial-move="puzzle?.initialMove ?? null"
        :orientation="orientation"
        :move-feedback="moveFeedback"
        :turn-instruction="turnInstruction"
        :opening-animation-enabled="!isPuzzleOpeningPlayed"
        @retry="fetchPuzzle"
        @fen-changed="onFenChanged"
        @move-made="handleMoveMade"
        @opponent-move-failed="handleOpponentMoveFailed"
        @opponent-move-complete="handleOpponentMoveComplete"
        @next-puzzle="fetchPuzzle"
        @back="currentScreen = 'dragonland'"
        @open-dragon-profile="openDragonProfile"
        @return-to-tutorial="returnToTutorial"
        @open-professor="openProfessorMode"
        @opening-complete="handlePuzzleOpeningComplete"
      />
    </main>

    <UpdateNotification
      :state="updateState"
      @update="handleUpdateRequested"
      @dismiss="handleUpdateDismissed"
    />

    <!-- Browser-only landing spot for Back at the root screen when there
         is no earlier app history entry to return to. -->
    <div
      v-if="showExitScreen"
      class="exit-screen"
      role="presentation"
    >
      <div class="exit-screen__content">
        <p class="exit-screen__text">
          You have left Little Dragon Chess.
        </p>
        <button
          type="button"
          class="exit-screen__button"
          @click="handleReturnFromExitScreen"
        >
          Return to Little Dragon Chess
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import { markRaw } from "vue";

import AppHeader from "./components/AppHeader.vue";
import DragonIntroduction from "./components/DragonIntroduction.vue";
import ProfileScreen from "./components/ProfileScreen.vue";
import LessonScreen from "./components/lessons/LessonScreen.vue";
import PuzzleScreen from "./components/PuzzleScreen.vue";
import DragonlandScreen from "./components/DragonlandScreen.vue";
import ProfessorLesson from "./components/professor/ProfessorLesson.vue";
import UpdateNotification from "./components/UpdateNotification.vue";

import { PuzzleEngine } from "./services/puzzleEngine";
import { PuzzleSessionService } from "./services/puzzleSessionService";
import { LessonProgressService } from "./services/lessonProgressService";
import { DragonProfileService } from "./services/dragonProfileService";
import { PuzzleRatingService } from "./services/puzzleRatingService";
import { PuzzleCompletionService } from "./services/puzzleCompletionService";
import { SoundService } from "./services/soundService";
import { MusicService } from "./services/musicService";
import { AppNavigationService } from "./services/appNavigationService";
import {
  createBackNavigationController,
  initialBackStack,
  isStandaloneMode,
} from "./services/backNavigationService";
import { DragonCompanionService } from "./services/dragonCompanionService";
import {
  getUpdateBlocker,
  getUpdateTabId,
  ServiceWorkerUpdateManager,
  UPDATE_CHANNEL_NAME,
} from "./pwa/updateManager";

import { LESSONS, LESSON_CONFIG } from "./lessons/lessonMetadata";
import { LESSON_EXAMPLES } from "./lessons/lessonExamples";
import {
  MUSIC_STATION,
  MUSIC_TRACKS,
  isChristmasStation,
} from "@/constants/music";
import {
  loadStation,
  saveStation,
} from "@/services/stationPreferenceService";

export default {
  components: {
    AppHeader,
    DragonIntroduction,
    ProfileScreen,
    LessonScreen,
    PuzzleScreen,
    DragonlandScreen,
    ProfessorLesson,
    UpdateNotification,
  },

  data() {
    return {
      currentScreen: "dragonland",
      profileReturnScreen: "puzzle",
      tutorialReturnScreen: "dragonland",
      selectedLesson: null,
      puzzle: null,
      loading: false,
      error: null,
      boardFen: null,
      currentFen: null,
      engine: null,
      moveFeedback: null,
      puzzleSolvingSide: null,
      currentLesson: null,
      completedCount: 0,
      puzzlesToComplete: LESSON_CONFIG.puzzlesToComplete,
      targetRating: null,
      lessonNavigationItems: [],
      progressVersion: 0,
      puzzleRatingState: null,
      companionState: "curious",
      musicEnabled: false,
      musicShuffle: false,
      musicRepeatMode: "off",
      isChristmasTheme: isChristmasStation(loadStation()),
      showExitScreen: false,
      dragonProfileState: {
        name: null,
        hatched: false,
        snacks: 0,
        level: "Curious",
        levelIndex: 0,
        nextLevel: "Learning",
        progressPercent: 0,
        snacksToNextLevel: 75,
        selectedStageIndex: 0,
      },
      currentTrackIndex: 0,
      updateState: {
        available: false,
        applying: false,
        deferred: false,
        deferredReason: null,
        error: null,
      },

      // Tracks the opening animation for the current puzzle.
      puzzleOpeningPlayedSignature: null,

      // True when the device is held in landscape orientation.
      isLandscape: false,

      // True when running on a mobile device (touch-capable or small screen).
      isMobile: false,
    };
  },

  computed: {
    selectedLessonProgress() {
      this.progressVersion;

      if (!this.selectedLesson) return null;

      return this.lessonProgress.getLessonProgress(this.selectedLesson.id);
    },

    selectedLessonExample() {
      if (!this.selectedLesson) return null;

      return LESSON_EXAMPLES[this.selectedLesson.id] ?? null;
    },

    currentLessonProgress() {
      this.progressVersion;

      if (!this.currentLesson) return null;

      return this.lessonProgress.getLessonProgress(this.currentLesson.id);
    },

    currentLessonMetadata() {
      return (
        LESSONS.find((lesson) => lesson.id === this.currentLesson?.id) ?? null
      );
    },

    currentLessonTheme() {
      return this.currentLessonMetadata?.title ?? "Chess tactics";
    },

    currentLessonIntroduction() {
      return (
        this.currentLessonMetadata?.professorIntroduction ??
        "Let's explore this chess position together. Look carefully for checks, captures, and threats!"
      );
    },

    nextAvailableLessonId() {
      const nextLesson = this.lessonNavigationItems.find(
        (lesson) => lesson.unlocked && !lesson.completed
      );

      return nextLesson?.id ?? this.currentLesson?.id ?? null;
    },

    orientation() {
      if (!this.puzzle) return "white";

      const sideToMove = this.puzzle.fen.split(" ")[1];
      return sideToMove === "w" ? "white" : "black";
    },

    turnInstruction() {
      if (!this.puzzleSolvingSide || this.engine?.state.completed) {
        return "";
      }

      return this.puzzleSolvingSide === "w" ? "White to play" : "Black to play";
    },

    musicTracks() {
      return MUSIC_TRACKS[this.isChristmasTheme ? "christmas" : "default"];
    },

    isPuzzleOpeningPlayed() {
      return (
        this.puzzleOpeningPlayedSignature === this.getPuzzleOpeningSignature()
      );
    },
  },

  watch: {
    currentScreen(newScreen) {
      this.saveNavigationState();
      this.updateManager?.maybeApplyPendingUpdate();
      this.backNavigation?.notifyScreenChanged(newScreen, {
        fromBack: this.suppressNextBackNotify,
      });
      this.suppressNextBackNotify = false;
    },

    updateState() {
      const canDismiss =
        this.updateState?.available &&
        !(this.updateState?.applying && !this.updateState?.deferred);
      this.backNavigation?.setOverlayOpen(
        "update-notification",
        Boolean(canDismiss)
      );
    },

    musicEnabled() {
      this.updateManager?.maybeApplyPendingUpdate();
    },

    selectedLesson() {
      this.saveNavigationState();
    },

    profileReturnScreen() {
      this.saveNavigationState();
    },

    tutorialReturnScreen() {
      this.saveNavigationState();
    },
  },

  created() {
    this.music = markRaw(
      new MusicService(
        import.meta.env.BASE_URL,
        () => {
          this.musicEnabled = false;
        },
        (trackIndex) => {
          this.currentTrackIndex = trackIndex;
        },
        (isPlaying) => {
          this.musicEnabled = isPlaying;
        }
      )
    );

    this.music.setTheme(this.isChristmasTheme, false);

    this.session = markRaw(new PuzzleSessionService());
    this.lessonProgress = markRaw(new LessonProgressService());
    this.dragonProfile = markRaw(new DragonProfileService());
    this.puzzleRatings = markRaw(new PuzzleRatingService());

    this.puzzleCompletion = markRaw(
      new PuzzleCompletionService({
        session: this.session,
        lessonProgress: this.lessonProgress,
        puzzleRatings: this.puzzleRatings,
        dragonProfile: this.dragonProfile,
      })
    );

    this.navigation = new AppNavigationService(LESSONS, [
      "dragon-introduction",
      "dragonland",
      "lesson",
      "puzzle",
      "professor",
      "dragon-profile",
    ]);

    this.suppressNextBackNotify = false;
    this.backNavigation = createBackNavigationController({
      historyAdapter: {
        get state() {
          return window.history.state;
        },
        pushState: (state) =>
          window.history.pushState(state, "", window.location.href),
        replaceState: (state) =>
          window.history.replaceState(state, "", window.location.href),
        back: () => window.history.back(),
        forward: () => window.history.forward(),
      },
      isStandalone: isStandaloneMode(),
      onNavigate: (screen) => this.resolveBackNavigationScreen(screen),
      onExitScreenChange: (open) => {
        this.showExitScreen = open;
      },
      dismissTopOverlay: () => this.dismissTopBackOverlay(),
    });

    this.companion = markRaw(new DragonCompanionService());

    this.updateManager = new ServiceWorkerUpdateManager({
      getBlocker: () =>
        getUpdateBlocker({
          currentScreen: this.currentScreen,
          musicEnabled: this.musicEnabled,
        }),
      onStateChange: (state) => {
        this.updateState = state;
      },
      storage: window.localStorage,
      tabId: getUpdateTabId(window.sessionStorage),
      broadcast:
        typeof BroadcastChannel !== "undefined"
          ? new BroadcastChannel(UPDATE_CHANNEL_NAME)
          : null,
    });
    this.updateManager.start();

    this.dragonProfile.load();
    this.puzzleRatings.load();

    this.syncDragonProfile();
    this.syncPuzzleRatings();

    this.initializeLesson();

    const hasSavedNavigation = this.restoreNavigationState();

    if (!hasSavedNavigation) {
      if (!this.dragonProfile.state.name || !this.dragonProfile.state.hatched) {
        this.currentScreen = "dragon-introduction";
      }
    }

    if (this.currentScreen === "puzzle" && !this.puzzle) {
      this.currentScreen = "dragonland";
    }

    if (this.currentScreen === "professor" && !this.puzzle) {
      this.currentScreen = this.currentLesson ? "puzzle" : "dragonland";
    }

    if (this.currentScreen === "lesson" && !this.selectedLesson) {
      this.currentScreen = "dragonland";
    }
  },

  mounted() {
    window.addEventListener("popstate", this.handlePopState);
    window.addEventListener("orientationchange", this.handleOrientationChange);
    window.addEventListener("resize", this.handleResize);

    this.detectMobile();
    this.checkOrientation();

    // Only lock portrait on mobile devices; desktop keeps wide views.
    if (this.isMobile) {
      this.lockPortrait();
    }

    this.backNavigation.start(
      this.currentScreen,
      initialBackStack(this.currentScreen, {
        tutorialReturnScreen: this.tutorialReturnScreen,
        profileReturnScreen: this.profileReturnScreen,
        hasSelectedLesson: Boolean(this.selectedLesson),
      })
    );

    const canDismissUpdate =
      this.updateState?.available &&
      !(this.updateState?.applying && !this.updateState?.deferred);
    this.backNavigation.setOverlayOpen(
      "update-notification",
      Boolean(canDismissUpdate)
    );
  },

  beforeUnmount() {
    window.removeEventListener("popstate", this.handlePopState);
    window.removeEventListener(
      "orientationchange",
      this.handleOrientationChange
    );
    window.removeEventListener("resize", this.handleResize);
    this.companion.destroy();
    this.music?.destroy();
    this.updateManager?.destroy();
  },

  methods: {
    getPuzzleOpeningSignature() {
      if (
        !this.puzzle?.preMoveFen ||
        !this.puzzle?.initialMove ||
        !this.puzzle?.fen
      ) {
        return null;
      }

      return `${this.puzzle.preMoveFen}|${this.puzzle.initialMove}|${this.puzzle.fen}`;
    },

    handlePopState(event) {
      this.backNavigation?.handlePopState(event?.state);
    },

    resolveBackNavigationScreen(screen) {
      let resolved = screen;

      if (resolved === "lesson" && !this.selectedLesson) {
        resolved = "dragonland";
      } else if (resolved === "professor" && !this.puzzle) {
        resolved = this.currentLesson ? "puzzle" : "dragonland";
      } else if (resolved === "puzzle" && !this.puzzle) {
        resolved = "dragonland";
      }

      if (resolved !== this.currentScreen) {
        this.suppressNextBackNotify = true;
        this.currentScreen = resolved;
      }

      return resolved;
    },

    dismissTopBackOverlay() {
      // Topmost first: the music modal (including its offline panel),
      // then the promotion dialog, then the update notification.
      if (this.$refs.appHeaderRef?.closeTopOverlay?.()) {
        this.backNavigation?.setOverlayOpen("music", false);
        return true;
      }

      if (this.$refs.puzzleScreenRef?.cancelPendingPromotion?.()) {
        return true;
      }

      const canDismissUpdate =
        this.updateState?.available &&
        !(this.updateState?.applying && !this.updateState?.deferred);

      if (canDismissUpdate) {
        this.backNavigation?.setOverlayOpen("update-notification", false);
        this.handleUpdateDismissed();
        return true;
      }

      return false;
    },

    handleMusicModalChanged(isOpen) {
      this.backNavigation?.setOverlayOpen("music", Boolean(isOpen));
    },

    handleReturnFromExitScreen() {
      this.backNavigation?.returnFromExitScreen();
    },

    detectMobile() {
      this.isMobile =
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
          navigator.userAgent
        ) || window.innerWidth <= 768;
    },

    lockPortrait() {
      // Only enforce portrait lock on mobile devices.
      if (!this.isMobile) return;

      if (screen.orientation && typeof screen.orientation.lock === "function") {
        screen.orientation.lock("portrait").catch(() => {
          // Orientation lock not supported or denied; rely on CSS overlay instead.
        });
      }
    },

    unlockPortrait() {
      if (
        screen.orientation &&
        typeof screen.orientation.unlock === "function"
      ) {
        screen.orientation.unlock();
      }
    },

    checkOrientation() {
      this.isLandscape = window.innerWidth > window.innerHeight;
    },

    handleOrientationChange() {
      this.checkOrientation();
      this.lockPortrait();
    },

    handleResize() {
      this.checkOrientation();
    },

    handleUpdateRequested() {
      this.updateManager?.requestUpdate();
    },

    handleUpdateDismissed() {
      this.updateManager?.dismiss();
    },

    toggleMusic() {
      if (this.musicEnabled) {
        this.music.pause();
        return;
      }

      this.music.play();
    },

    selectMusicTrack(index) {
      this.music.selectTrack(index);
    },

    nextMusicTrack() {
      this.music.nextTrack();
    },

    previousMusicTrack() {
      this.music.previousTrack();
    },

    toggleMusicShuffle() {
      this.musicShuffle = this.music.toggleShuffle();
    },

    cycleMusicRepeat() {
      this.musicRepeatMode = this.music.cycleRepeatMode();
    },

    handleStationSelect(station) {
      this.handleChristmasThemeChange(isChristmasStation(station));
    },

    handleChristmasThemeChange(isChristmas) {
      const nextIsChristmas = Boolean(isChristmas);

      if (nextIsChristmas === this.isChristmasTheme) return;

      this.isChristmasTheme = nextIsChristmas;

      saveStation(
        nextIsChristmas ? MUSIC_STATION.CHRISTMAS : MUSIC_STATION.CLASSIC
      );

      this.music.setTheme(nextIsChristmas, this.musicEnabled);
    },

    saveNavigationState() {
      this.navigation.save({
        currentScreen: this.currentScreen,
        selectedLesson: this.selectedLesson,
        profileReturnScreen: this.profileReturnScreen,
        tutorialReturnScreen: this.tutorialReturnScreen,
      });
    },

    restoreNavigationState() {
      const savedState = this.navigation.restore();

      if (!savedState) return false;

      this.selectedLesson = savedState.selectedLesson;
      this.currentScreen = savedState.currentScreen;
      this.profileReturnScreen = savedState.profileReturnScreen;
      this.tutorialReturnScreen = savedState.tutorialReturnScreen;

      return true;
    },

    setCompanionState(state, resetAfter = 0) {
      this.companionState = this.companion.setState(
        state,
        resetAfter,
        (resetState) => {
          this.companionState = resetState;
        }
      );
    },

    syncDragonProfile() {
      this.dragonProfileState = this.dragonProfile.state;
    },

    syncPuzzleRatings() {
      this.puzzleRatingState = this.puzzleRatings.state;
    },

    syncLessonProgress() {
      const progress = this.lessonProgress.state;

      this.lessonNavigationItems = LESSONS.map((lesson) => ({
        ...lesson,
        ...progress.lessons[lesson.id],
      }));

      this.progressVersion += 1;
    },

    syncSessionState() {
      const state = this.session.state;

      this.currentLesson = state.lesson;
      this.completedCount = state.completedCount;
      this.puzzlesToComplete = state.puzzlesToComplete;
      this.targetRating = state.targetRating;
    },

    syncLessonRating() {
      if (!this.currentLesson) return;

      this.lessonProgress.updateCurrentRating(
        this.currentLesson.id,
        this.session.state.targetRating
      );

      this.syncLessonProgress();
    },

    openDragonProfile() {
      this.profileReturnScreen = this.currentScreen;
      this.currentScreen = "dragon-profile";
    },

    handleDragonProfileBack() {
      const destination = this.profileReturnScreen;

      const isValidDestination =
        this.navigation.validScreens.includes(destination) &&
        destination !== "dragon-profile" &&
        destination !== "dragon-introduction";

      if (!isValidDestination) {
        this.currentScreen = "dragonland";
        return;
      }

      if (destination === "lesson" && !this.selectedLesson) {
        this.currentScreen = "dragonland";
        return;
      }

      if (
        (destination === "puzzle" || destination === "professor") &&
        (!this.puzzle || !this.engine)
      ) {
        this.currentScreen = "dragonland";
        return;
      }

      this.currentScreen = destination;
    },

    handleDragonRename(name) {
      this.dragonProfile.setName(name);
      this.syncDragonProfile();
    },

    handleDragonStageSelection(index) {
      try {
        this.dragonProfile.setSelectedStage(index);
        this.syncDragonProfile();
      } catch (error) {
        console.error("Failed to change dragon appearance:", error);
      }
    },

    saveActivePuzzle() {
      if (!this.engine) return;

      const state = this.engine.state;

      this.session.saveActivePuzzle({
        fen: state.fen,
        solutionIndex: state.solutionIndex,
        playerMovesCount: state.progress.current,
      });
    },

    // Called when the opening animation finishes.
    handlePuzzleOpeningComplete() {
      const signature = this.getPuzzleOpeningSignature();

      if (signature) {
        this.puzzleOpeningPlayedSignature = signature;
      }
    },

    async fetchPuzzle() {
      if (this.loading || this.session.state.completed) return;

      this.setCompanionState("thinking");
      this.loading = true;
      this.error = null;
      this.moveFeedback = null;

      try {
        const nextPuzzle = await this.session.loadNextPuzzle();

        this.puzzle = nextPuzzle;
        this.puzzleOpeningPlayedSignature = null;

        this.boardFen = nextPuzzle.fen;
        this.currentFen = nextPuzzle.fen;
        this.puzzleSolvingSide = nextPuzzle.fen.split(" ")[1];
        this.engine = new PuzzleEngine(nextPuzzle.fen, nextPuzzle.solution);

        this.saveActivePuzzle();

        this.syncSessionState();
        this.setCompanionState("curious");
      } catch (err) {
        this.error = err.message || "Failed to load puzzle. Please try again.";
        this.setCompanionState("confused", 1800);
      } finally {
        this.loading = false;
      }
    },

    handleLessonSelection(lessonId) {
      const progress = this.lessonProgress.getLessonProgress(lessonId);

      if (!progress.unlocked) return;

      this.selectedLesson = LESSONS.find((lesson) => lesson.id === lessonId);
      this.tutorialReturnScreen = "dragonland";
      this.currentScreen = "lesson";
      this.setCompanionState("curious");
    },

    async startSelectedLesson() {
      if (!this.selectedLesson || this.loading) return;

      if (
        this.currentLesson?.id === this.selectedLesson.id &&
        this.puzzle &&
        this.engine &&
        !this.engine.state.completed &&
        !this.session.state.completed
      ) {
        this.currentScreen = "puzzle";
        this.setCompanionState("curious");
        return;
      }

      const progress = this.lessonProgress.getLessonProgress(
        this.selectedLesson.id
      );

      this.lessonProgress.setCurrentLesson(this.selectedLesson.id);

      this.session.startLesson(
        this.selectedLesson.id,
        progress.currentRating,
        progress.completed ? 0 : progress.completedCount
      );

      this.puzzle = null;
      this.puzzleOpeningPlayedSignature = null;
      this.boardFen = null;
      this.currentFen = null;
      this.engine = null;
      this.puzzleSolvingSide = null;
      this.moveFeedback = null;
      this.error = null;

      this.syncSessionState();
      this.syncLessonProgress();

      this.currentScreen = "puzzle";

      await this.fetchPuzzle();
    },

    openProfessorMode() {
      if (!this.puzzle || this.loading) return;

      this.currentScreen = "professor";
      this.setCompanionState("curious");
    },

    handleProfessorSolutionViewed() {
      const changed = this.session.markCurrentPuzzleRatingIneligible();

      if (changed) {
        this.saveActivePuzzle();
      }
    },

    returnToPuzzle() {
      if (!this.puzzle) {
        this.currentScreen = this.selectedLesson ? "lesson" : "dragonland";
        return;
      }

      this.currentScreen = "puzzle";
      this.setCompanionState("curious");
    },

    completeCurrentPuzzle() {
      if (!this.engine?.state.completed) return;
      if (!this.session.state.currentPuzzle) return;

      const result = this.puzzleCompletion.completePuzzle();

      this.syncDragonProfile();

      if (result.selectedTheme) {
        this.syncPuzzleRatings();
      }

      this.syncSessionState();
      this.syncLessonProgress();

      if (result.lessonCompleted) {
        SoundService.lessonCompleted();
      } else {
        SoundService.puzzleCompleted();
      }

      this.moveFeedback = {
        type: "correct",
        message: result.lessonCompleted
          ? "Lesson completed! +10 Dragon Snacks!"
          : "Puzzle solved! +10 Dragon Snacks!",
      };

      this.setCompanionState(result.levelChanged ? "level-up" : "celebrating");
    },

    handleOpponentMoveComplete() {
      if (this.engine?.state.completed) {
        this.completeCurrentPuzzle();
      } else {
        this.setCompanionState("happy", 1800);
      }
    },

    handleMoveMade(moveData) {
      if (!this.engine) return;

      const result = this.engine.applyPlayerMove(moveData.uci);

      if (result.accepted) {
        SoundService.playerMove();
        SoundService.correctMove();

        this.moveFeedback = {
          type: "correct",
          message: "Correct move! Keep going!",
        };

        this.setCompanionState("thinking");

        this.currentFen = this.engine.state.fen;

        const opponent = this.engine.applyOpponentMove();

        if (opponent.accepted) {
          SoundService.opponentMove();

          const keepLocked = this.engine.state.completed;

          this.$refs.puzzleScreenRef?.playOpponentMove(
            opponent.uci,
            !keepLocked
          );
        } else {
          this.$refs.puzzleScreenRef?.lockInput();
          this.completeCurrentPuzzle();
        }

        this.currentFen = this.engine.state.fen;
        this.saveActivePuzzle();
      } else {
        SoundService.incorrectMove();

        this.moveFeedback = {
          type: "incorrect",
          message:
            result.reason === "Illegal move"
              ? "Illegal move."
              : "Incorrect move.",
        };

        if (result.reason !== "Illegal move") {
          const isFirstIncorrectMove =
            !this.session.state.currentPuzzleHadIncorrectMove;

          this.session.recordIncorrectMove();

          if (isFirstIncorrectMove) {
            const ratingResult = this.puzzleCompletion.recordIncorrectMove();

            if (ratingResult.selectedTheme) {
              this.puzzleRatingState = ratingResult.puzzleRatings;
            }
          }

          this.syncSessionState();
          this.syncLessonRating();
          this.saveActivePuzzle();
        }

        this.setCompanionState("confused", 1800);

        this.currentFen = this.engine.state.fen;
        this.$refs.puzzleScreenRef?.rejectIncorrectMove();
      }
    },

    onFenChanged(fen) {
      this.currentFen = fen;
    },

    handleOpponentMoveFailed() {
      if (this.session.state.currentPuzzle) {
        this.session.abandonCurrentPuzzle();
      }

      this.moveFeedback = {
        type: "incorrect",
        message:
          "Opponent move could not be played. Please try another puzzle.",
      };

      this.setCompanionState("confused", 1800);

      if (this.engine) {
        this.boardFen = this.engine.state.fen;
        this.currentFen = this.engine.state.fen;
      }

      this.engine = null;
      this.puzzle = null;
    },

    handleBack() {
      if (this.currentScreen === "dragon-profile") {
        this.handleDragonProfileBack();
        return;
      }

      if (this.currentScreen === "professor") {
        this.returnToPuzzle();
        return;
      }

      if (this.currentScreen === "lesson") {
        this.currentScreen = this.tutorialReturnScreen || "dragonland";
        this.setCompanionState("curious");
        return;
      }

      this.setCompanionState("curious");
      this.currentScreen = "dragonland";
    },

    handleDragonIntroductionComplete() {
      this.syncDragonProfile();
      this.setCompanionState("curious");
      this.currentScreen = "dragonland";
    },

    initializeLesson() {
      this.lessonProgress.load();

      const savedState = this.lessonProgress.state;
      const savedLessonId = savedState.currentLessonId;
      const savedLesson = savedState.lessons[savedLessonId];

      const lessonId = savedLesson?.unlocked ? savedLessonId : "mate-in-1";
      const progress = savedState.lessons[lessonId];

      this.lessonProgress.setCurrentLesson(lessonId);

      this.session.startLesson(
        lessonId,
        progress.currentRating,
        progress.completed ? 0 : progress.completedCount,
        { preserveActivePuzzle: true }
      );

      const restored = this.session.restoreActivePuzzle(lessonId);

      if (restored) {
        this.puzzle = restored.puzzle;
        this.puzzleOpeningPlayedSignature = null;

        this.engine = new PuzzleEngine(
          restored.puzzle.fen,
          restored.puzzle.solution
        );

        try {
          this.engine.restore(restored.engineSnapshot);

          this.boardFen = restored.engineSnapshot.fen;
          this.currentFen = restored.engineSnapshot.fen;
          this.puzzleSolvingSide = restored.puzzle.fen.split(" ")[1];

          this.currentScreen = "puzzle";
        } catch {
          this.session.abandonCurrentPuzzle();
          this.puzzle = null;
          this.engine = null;
        }
      }

      this.syncSessionState();
      this.syncLessonProgress();
    },

    returnToTutorial() {
      if (!this.currentLesson) return;

      this.selectedLesson = this.currentLesson;
      this.tutorialReturnScreen = "puzzle";
      this.currentScreen = "lesson";
      this.setCompanionState("curious");
    },
  },
};
</script>

<style>
.app {
  --app-bg: #faf7fc;
  --app-text: #494256;
  --app-header-bg: #8275a9;

  display: flex;
  flex-direction: column;
  width: 100%;
  height: calc(var(--vh, 1vh) * 100);
  overflow: hidden;
  background: var(--app-bg);
  color: var(--app-text);
  font-family: "Nunito", "Arial Rounded MT Bold", Arial, sans-serif;
  transition: background-color 0.3s ease, color 0.3s ease;
}

.app--christmas {
  --app-bg: #fff7f2;
  --app-text: #4d3034;
  --app-header-bg: #3f6b52;
}

.main-content {
  --main-pad-y: 16px;
  --main-pad-x: 16px;
  --main-pad-bottom: 24px;

  flex: 1;
  min-height: 0;
  width: 100%;
  max-width: 1400px;
  box-sizing: border-box;
  margin: 0 auto;
  padding:
    var(--main-pad-y)
    max(var(--main-pad-x), env(safe-area-inset-right, 0px))
    calc(var(--main-pad-bottom) + env(safe-area-inset-bottom, 0px))
    max(var(--main-pad-x), env(safe-area-inset-left, 0px));
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;

  /* Top-align by default; centre only when the browser supports safe centring. */
  justify-content: flex-start;
}

@supports (justify-content: safe center) {
  .main-content {
    /* `safe` keeps overflowing content top-aligned and scrollable. */
    justify-content: safe center;
  }
}

/* The dragon introduction has no header, so it owns the top safe-area inset. */
.main-content--fullscreen {
  padding-top: calc(var(--main-pad-y) + env(safe-area-inset-top, 0px));
}

@media (max-width: 650px) {
  .main-content {
    --main-pad-y: 8px;
    --main-pad-x: 12px;
    --main-pad-bottom: 12px;

    gap: 8px;
  }
}

@media (max-width: 380px) {
  .main-content {
    --main-pad-y: 5px;
    --main-pad-x: 10px;
    --main-pad-bottom: 8px;

    gap: 6px;
  }
}

/* Landscape overlay — shown when device is rotated to landscape */
.landscape-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--app-bg, #faf7fc);
  color: var(--app-text, #494256);
  font-family: "Nunito", "Arial Rounded MT Bold", Arial, sans-serif;
}

.landscape-overlay__content {
  text-align: center;
  padding: 24px;
}

.landscape-overlay__icon {
  display: block;
  font-size: 48px;
  margin-bottom: 16px;
  line-height: 1;
}

.landscape-overlay__text {
  font-size: 20px;
  font-weight: 700;
  margin: 0;
  line-height: 1.4;
}

/* Hide overlay when in portrait */
@media screen and (orientation: portrait) {
  .landscape-overlay {
    display: none !important;
  }
}

/* Browser exit screen — Back at Dragonland with no earlier app entry. */
.exit-screen {
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
  background: var(--app-bg, #faf7fc);
  color: var(--app-text, #494256);
  font-family: "Nunito", "Arial Rounded MT Bold", Arial, sans-serif;
}

.exit-screen__content {
  text-align: center;
}

.exit-screen__text {
  margin: 0 0 20px;
  font-size: 17px;
  font-weight: 700;
}

.exit-screen__button {
  min-height: 44px;
  padding: 10px 18px;
  border: none;
  border-radius: 14px;
  background: #8b6ab1;
  color: #fff;
  font: inherit;
  font-size: 15px;
  font-weight: 800;
  cursor: pointer;
}

.exit-screen__button:hover {
  transform: translateY(-1px);
}

.exit-screen__button:focus-visible {
  outline: 3px solid #9b7bc4;
  outline-offset: 2px;
}
</style>
