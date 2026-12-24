<template>
  <div
    v-if="isOpen"
    class="music-modal"
    @click.self="$emit('close')"
  >
    <div
      ref="dialog"
      class="music-modal-container"
      role="dialog"
      aria-modal="true"
      aria-labelledby="music-modal-title"
      tabindex="-1"
      @click.stop
      @keydown="handleKeydown"
    >
      <div class="music-modal-header">
        <div class="music-modal-heading">
          <h2 id="music-modal-title">
            {{ stationDetails.title }}
          </h2>

          <div class="station-row">
            <div
              class="station-toggle"
              role="group"
              aria-label="Choose radio station"
            >
              <button
                v-for="station in stations"
                :key="station.id"
                type="button"
                class="station-toggle-button"
                :class="[
                  `station-toggle-button--${station.id}`,
                  { 'is-selected': station.id === currentStation },
                ]"
                :aria-pressed="station.id === currentStation"
                :title="`Switch to the ${station.label} station`"
                @click="selectStation(station.id)"
              >
                <span
                  class="station-toggle-icon"
                  aria-hidden="true"
                >
                  {{ station.icon }}
                </span>
                <span>{{ station.label }}</span>
              </button>
            </div>

            <button
              ref="offlineDownloadButton"
              type="button"
              class="offline-download-button"
              :class="[
                `offline-download-button--${offlineStatus}`,
                { 'is-downloaded': isStationDownloaded },
              ]"
              :aria-label="offlineButtonLabel"
              :title="offlineButtonLabel"
              aria-haspopup="dialog"
              :aria-expanded="isOfflinePanelOpen"
              @click="toggleOfflinePanel"
            >
              <span
                v-if="isStationDownloading"
                class="offline-spinner"
                aria-hidden="true"
              />

              <svg
                v-else-if="isStationError"
                class="offline-download-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 1 0 3-6.7" />
                <path d="M3 4v5h5" />
              </svg>

              <svg
                v-else
                class="offline-download-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M4 20h16" />
              </svg>

              <span
                v-if="isStationDownloaded"
                class="offline-download-check"
                aria-hidden="true"
              >
                ✓
              </span>
            </button>
          </div>
        </div>

        <button
          ref="closeButton"
          class="music-modal-close-button"
          type="button"
          aria-label="Close music"
          @click="$emit('close')"
        >
          ×
        </button>
      </div>

      <div
        v-if="isOfflinePanelOpen"
        class="offline-panel-backdrop"
        @click.self="closeOfflinePanel"
      >
        <section
          ref="offlinePanel"
          class="offline-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="offline-panel-title"
          tabindex="-1"
        >
          <header class="offline-panel-header">
            <div class="offline-panel-heading">
              <span
                class="offline-panel-icon"
                aria-hidden="true"
              >
                {{ stationDetails.icon }}
              </span>
              <div>
                <h3 id="offline-panel-title">
                  Offline music
                </h3>
                <p>{{ stationDetails.label }} station</p>
              </div>
            </div>

            <button
              ref="offlinePanelClose"
              class="offline-panel-close"
              type="button"
              aria-label="Close offline music management"
              @click="closeOfflinePanel"
            >
              ×
            </button>
          </header>

          <div
            v-if="offlineLoading"
            class="offline-panel-message"
          >
            Checking downloaded music…
          </div>

          <div
            v-else-if="offlineLoadError"
            class="offline-panel-error"
            role="alert"
          >
            <span>{{ offlineLoadError }}</span>
            <button
              type="button"
              class="offline-text-button"
              @click="loadOfflineContent"
            >
              Try again
            </button>
          </div>

          <template v-else>
            <div class="offline-status-row">
              <span
                class="offline-status-badge"
                :class="`offline-status-badge--${offlineStatus}`"
              >
                {{ offlineStatusLabel }}
              </span>

              <span
                v-if="!online"
                class="offline-panel-note"
              >
                You are offline
              </span>
            </div>

            <dl class="offline-size-list">
              <div>
                <dt>Download size</dt>
                <dd>~{{ formatBytes(offlineTotalBytes) }}</dd>
              </div>
              <div>
                <dt>Stored on this device</dt>
                <dd>{{ formatBytes(offlineStoredBytes) }}</dd>
              </div>
            </dl>

            <template v-if="isStationDownloading">
              <div
                class="offline-progress-track"
                role="progressbar"
                :aria-valuenow="offlinePercent"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="`${stationDetails.label} music download progress`"
              >
                <div
                  class="offline-progress-fill"
                  :style="{ width: `${offlinePercent}%` }"
                />
              </div>
              <p class="offline-progress-label">
                {{ formatBytes(offlineDownloadedBytes) }} of
                {{ formatBytes(offlineTotalBytes) }} · {{ offlinePercent }}%
              </p>
            </template>

            <p
              v-if="offlineCollection?.error"
              class="offline-panel-error"
              role="alert"
            >
              {{ offlineCollection.error }}
            </p>

            <div
              v-if="storageInfo"
              class="offline-storage-summary"
            >
              <span>Browser storage</span>
              <strong v-if="storageInfo.usage != null">
                {{ formatBytes(storageInfo.usage) }} used
              </strong>
              <small v-if="storageInfo.available != null">
                {{ formatBytes(storageInfo.available) }} available
                <template v-if="storageInfo.quota != null">
                  of {{ formatBytes(storageInfo.quota) }}
                </template>
              </small>
              <small v-else>Storage estimate unavailable</small>
            </div>

            <p
              v-if="offlineStoredTotal > 0"
              class="offline-panel-note"
            >
              Offline music stored: {{ formatBytes(offlineStoredTotal) }}
            </p>

            <div class="offline-panel-actions">
              <button
                v-if="isStationDownloading"
                type="button"
                class="offline-action offline-action--secondary"
                @click="cancelOfflineDownload"
              >
                Cancel
              </button>

              <button
                v-else-if="isStationDownloaded"
                type="button"
                class="offline-action offline-action--secondary"
                @click="removeOfflineDownload"
              >
                Remove Download
              </button>

              <button
                v-else
                type="button"
                class="offline-action offline-action--primary"
                :disabled="!online"
                @click="downloadOffline"
              >
                {{ isStationError ? "Retry" : "Download" }}
              </button>
            </div>
          </template>
        </section>
      </div>

      <div class="music-modal-body">
        <div class="radio-animation-container">
          <img
            class="music-modal-radio"
            :class="{ 'radio-playing': musicEnabled }"
            :src="stationDetails.radioImage"
            :alt="stationDetails.radioAlt"
          >

          <div
            v-if="musicEnabled"
            class="music-notes"
            aria-hidden="true"
          >
            <span class="music-note note-one">❤︎</span>
            <span class="music-note note-two">♪</span>
            <span class="music-note note-three">♫</span>
            <span class="music-note note-four">♬</span>
            <span class="music-note note-five">♪</span>
          </div>
        </div>

        <p class="current-track">
          <span class="current-track-title">
            {{ currentTrack?.title || "No track selected" }}
          </span>
        </p>

        <div class="music-controls">
          <button
            class="music-control-button mode-button"
            :class="{ 'is-active': shuffle }"
            type="button"
            :aria-label="shuffle ? 'Turn shuffle off' : 'Turn shuffle on'"
            :aria-pressed="shuffle"
            :title="shuffle ? 'Shuffle: on' : 'Shuffle: off'"
            @click="$emit('toggle-shuffle')"
          >
            <svg
              class="music-control-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M16 3h5v5" />
              <path d="M4 20 21 3" />
              <path d="M21 16v5h-5" />
              <path d="m15 15 6 6" />
              <path d="m4 4 5 5" />
            </svg>
          </button>

          <button
            class="music-control-button skip-button"
            type="button"
            aria-label="Previous song"
            title="Previous song"
            @click="$emit('previous-track')"
          >
            <svg
              class="music-control-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M19 20 9 12l10-8v16z" />
              <path d="M5 19V5" />
            </svg>
          </button>

          <button
            class="music-control-button play-button"
            type="button"
            :aria-label="musicEnabled ? 'Pause music' : 'Play music'"
            :title="musicEnabled ? 'Pause music' : 'Play music'"
            @click="$emit('toggle-play')"
          >
            <svg
              v-if="musicEnabled"
              class="play-button-icon"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect
                x="6"
                y="4"
                width="4"
                height="16"
                rx="1"
              />
              <rect
                x="14"
                y="4"
                width="4"
                height="16"
                rx="1"
              />
            </svg>
            <svg
              v-else
              class="play-button-icon play-button-icon-play"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z" />
            </svg>
          </button>

          <button
            class="music-control-button skip-button"
            type="button"
            aria-label="Next song"
            title="Next song"
            @click="$emit('next-track')"
          >
            <svg
              class="music-control-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 4l10 8-10 8V4z" />
              <path d="M19 5v14" />
            </svg>
          </button>

          <button
            class="music-control-button mode-button"
            :class="{ 'is-active': repeatMode !== 'off' }"
            type="button"
            :aria-label="repeatLabel"
            :aria-pressed="repeatMode !== 'off'"
            :title="repeatLabel"
            @click="$emit('cycle-repeat')"
          >
            <svg
              class="music-control-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m17 2 4 4-4 4" />
              <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
              <path d="m7 22-4-4 4-4" />
              <path d="M21 13v1a4 4 0 0 1-4 4H3" />
            </svg>

            <span
              v-if="repeatMode === 'one'"
              class="repeat-one-indicator"
              aria-hidden="true"
            >
              1
            </span>
          </button>
        </div>

        <ul
          ref="trackList"
          class="music-track-list"
        >
          <li
            v-for="(track, index) in tracks"
            :key="track.file"
            class="music-track-item"
            :class="{
              'music-track-item-selected': currentTrackIndex === index,
            }"
          >
            <button
              type="button"
              class="music-track-button"
              :aria-pressed="currentTrackIndex === index"
              @click="$emit('select-track', index)"
            >
              <span>{{ track.title }}</span>

              <span v-if="currentTrackIndex === index">
                {{ musicEnabled ? "♫" : PAUSE_ICON }}
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script>
import { markRaw, nextTick } from "vue";
import {
  getMusicStation,
  MUSIC_STATION,
  MUSIC_STATION_DETAILS,
  MUSIC_STATION_ORDER,
} from "../constants/music.js";
import {
  OFFLINE_COLLECTION_ID,
  OFFLINE_STATUS,
} from "../constants/offlineContent.js";
import {
  formatBytes,
  OfflineContentService,
} from "../services/offlineContentService.js";
import { getTrackListScrollTarget } from "../services/trackListScroll.js";

const PAUSE_ICON = "||";

export default {
  name: "MusicModal",

  props: {
    isOpen: {
      type: Boolean,
      required: true,
    },
    tracks: {
      type: Array,
      required: true,
    },
    currentTrackIndex: {
      type: Number,
      required: true,
    },
    musicEnabled: {
      type: Boolean,
      required: true,
    },
    christmasMode: {
      type: Boolean,
      default: false,
    },
    shuffle: {
      type: Boolean,
      default: false,
    },
    repeatMode: {
      type: String,
      default: "off",
    },
  },

  emits: [
    "close",
    "toggle-play",
    "next-track",
    "previous-track",
    "select-track",
    "select-station",
    "toggle-shuffle",
    "cycle-repeat",
  ],

  data() {
    return {
      previouslyFocusedElement: null,
      trackListScrollRequestId: 0,
      PAUSE_ICON,
      offlineCollections: [],
      offlineStoredTotal: 0,
      storageInfo: null,
      offlineLoading: false,
      offlineLoadError: null,
      isOfflinePanelOpen: false,
      online:
        typeof navigator === "undefined" ? true : navigator.onLine !== false,
    };
  },

  computed: {
    currentStation() {
      return getMusicStation(this.christmasMode);
    },

    stationDetails() {
      return MUSIC_STATION_DETAILS[this.currentStation];
    },

    stations() {
      return MUSIC_STATION_ORDER.map((station) => ({
        id: station,
        ...MUSIC_STATION_DETAILS[station],
      }));
    },

    offlineCollectionId() {
      return this.currentStation === MUSIC_STATION.CHRISTMAS
        ? OFFLINE_COLLECTION_ID.MUSIC_CHRISTMAS
        : OFFLINE_COLLECTION_ID.MUSIC_CLASSIC;
    },

    offlineCollection() {
      return (
        this.offlineCollections.find(
          (collection) => collection.id === this.offlineCollectionId
        ) ?? null
      );
    },

    offlineStatus() {
      return this.offlineCollection?.status ?? OFFLINE_STATUS.NOT_DOWNLOADED;
    },

    isStationDownloading() {
      return this.offlineStatus === OFFLINE_STATUS.DOWNLOADING;
    },

    isStationDownloaded() {
      return this.offlineStatus === OFFLINE_STATUS.DOWNLOADED;
    },

    isStationError() {
      return this.offlineStatus === OFFLINE_STATUS.ERROR;
    },

    offlineTotalBytes() {
      return this.offlineCollection?.totalBytes ?? 0;
    },

    offlineDownloadedBytes() {
      return this.offlineCollection?.downloadedBytes ?? 0;
    },

    offlineStoredBytes() {
      return this.offlineCollection?.storedBytes ?? 0;
    },

    offlinePercent() {
      if (!this.offlineTotalBytes) return 0;

      return Math.min(
        100,
        Math.round(
          (this.offlineDownloadedBytes / this.offlineTotalBytes) * 100
        )
      );
    },

    offlineStatusLabel() {
      if (this.isStationDownloading) {
        return `Downloading · ${this.offlinePercent}%`;
      }

      if (this.isStationDownloaded) return "Downloaded";
      if (this.isStationError) return "Download failed";

      return this.online ? "Not downloaded" : "Not downloaded · offline";
    },

    offlineButtonLabel() {
      const station = this.stationDetails.label;

      if (this.isStationDownloading) {
        return `${station} music is downloading (${this.offlinePercent}%). Manage offline music`;
      }

      if (this.isStationDownloaded) {
        return `${station} music is available offline. Manage offline music`;
      }

      if (this.isStationError) {
        return `${station} music download failed. Manage offline music to retry`;
      }

      return `Download ${station} music for offline listening`;
    },

    currentTrack() {
      return this.tracks[this.currentTrackIndex] ?? null;
    },

    currentTrackKey() {
      return `${this.currentTrackIndex}:${this.currentTrack?.file ?? ""}`;
    },

    repeatLabel() {
      if (this.repeatMode === "one") return "Repeat: one song";
      if (this.repeatMode === "all") return "Repeat: all songs";

      return "Repeat: off";
    },
  },

  watch: {
    isOpen(isOpen) {
      if (isOpen) {
        this.openModal();
        this.loadOfflineContent();
      } else {
        this.isOfflinePanelOpen = false;
        this.restoreFocus();
      }
    },

    currentTrackKey() {
      this.scrollActiveTrackIntoView();
    },
  },

  created() {
    this.offlineService = markRaw(
      new OfflineContentService({
        baseUrl: import.meta.env.BASE_URL,
      })
    );
  },

  mounted() {
    window.addEventListener("online", this.handleConnectionChange);
    window.addEventListener("offline", this.handleConnectionChange);

    if (this.isOpen) {
      this.openModal();
      this.loadOfflineContent();
    }
  },

  beforeUnmount() {
    window.removeEventListener("online", this.handleConnectionChange);
    window.removeEventListener("offline", this.handleConnectionChange);
    this.offlineService.destroy();
    this.restoreFocus();
  },

  methods: {
    selectStation(station) {
      if (station === this.currentStation) return;

      this.$emit("select-station", station);
    },

    formatBytes,

    handleConnectionChange() {
      this.online = navigator.onLine !== false;
    },

    syncOfflineState() {
      this.offlineCollections = this.offlineService.getCollections();
      this.offlineStoredTotal = this.offlineService.getTotalStoredBytes();
    },

    async refreshOfflineStorage() {
      this.storageInfo = await this.offlineService.getStorageInfo();
    },

    async loadOfflineContent() {
      // Always re-fetch the manifest and reconcile the cache: collections
      // loaded earlier may predate tracks being added/removed/changed.
      if (this.offlineLoading) return;

      this.offlineLoading = true;
      this.offlineLoadError = null;

      try {
        await this.offlineService.load();
        this.syncOfflineState();
        await this.refreshOfflineStorage();
      } catch (error) {
        this.offlineLoadError =
          error.message || "Offline music could not be loaded.";
      } finally {
        this.offlineLoading = false;
      }
    },

    toggleOfflinePanel() {
      if (this.isOfflinePanelOpen) {
        this.closeOfflinePanel();
        return;
      }

      this.isOfflinePanelOpen = true;

      this.$nextTick(() => this.$refs.offlinePanelClose?.focus());

      this.loadOfflineContent();
    },

    closeOfflinePanel() {
      this.isOfflinePanelOpen = false;
      this.$nextTick(() => this.$refs.offlineDownloadButton?.focus());
    },

    closeTopOverlay() {
      if (this.isOfflinePanelOpen) {
        this.closeOfflinePanel();
        return true;
      }

      if (this.isOpen) {
        this.$emit("close");
        return true;
      }

      return false;
    },

    async downloadOffline() {
      if (this.isStationDownloading || !this.online) return;

      await this.offlineService.download(this.offlineCollectionId, {
        onProgress: () => this.syncOfflineState(),
      });

      this.syncOfflineState();
      await this.refreshOfflineStorage();
    },

    async cancelOfflineDownload() {
      await this.offlineService.cancel(this.offlineCollectionId);
      this.syncOfflineState();
      await this.refreshOfflineStorage();
    },

    async removeOfflineDownload() {
      await this.offlineService.remove(this.offlineCollectionId);
      this.syncOfflineState();
      await this.refreshOfflineStorage();
    },

    async openModal() {
      this.previouslyFocusedElement = document.activeElement;

      await nextTick();

      this.$refs.closeButton?.focus();
      this.scrollActiveTrackIntoView({ smooth: false });
    },

    prefersReducedMotion() {
      return (
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      );
    },

    async scrollActiveTrackIntoView({ smooth = true } = {}) {
      const requestId = ++this.trackListScrollRequestId;

      if (!this.isOpen) {
        return;
      }

      await nextTick();

      if (requestId !== this.trackListScrollRequestId || !this.isOpen) {
        return;
      }

      const list = this.$refs.trackList;
      const item = list?.querySelector(".music-track-item-selected");

      if (!list || !item) {
        return;
      }

      const listRect = list.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      const target = getTrackListScrollTarget({
        listHeight: list.clientHeight,
        itemTop: itemRect.top - listRect.top + list.scrollTop,
        itemHeight: itemRect.height,
        scrollTop: list.scrollTop,
        scrollHeight: list.scrollHeight,
      });

      if (target === null) {
        return;
      }

      list.scrollTo({
        top: target,
        behavior: smooth && !this.prefersReducedMotion() ? "smooth" : "auto",
      });
    },

    restoreFocus() {
      const element = this.previouslyFocusedElement;

      if (element?.isConnected) {
        element.focus();
      }

      this.previouslyFocusedElement = null;
    },

    handleKeydown(event) {
      if (event.key === "Escape") {
        event.preventDefault();

        if (this.isOfflinePanelOpen) {
          this.closeOfflinePanel();
          return;
        }

        this.$emit("close");
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusRoot = this.isOfflinePanelOpen
        ? this.$refs.offlinePanel
        : this.$refs.dialog;

      const focusableElements = focusRoot?.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );

      if (!focusableElements?.length) {
        event.preventDefault();
        focusRoot?.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    },
  },
};
</script>

<style scoped>
.music-modal {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  box-sizing: border-box;
}

.music-modal-container {
  position: relative;
  width: 90%;
  max-width: 500px;
  height: 95%;
  max-height: 95%;
  box-sizing: border-box;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 16px;
  background: white;
  border-radius: 16px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.music-modal-header {
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid #eee;
}

.music-modal-heading {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.music-modal-header h2 {
  margin: 0;
  padding-right: 24px;
  font-size: 1.25rem;
  line-height: 1.2;
}

.station-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.station-toggle {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border: 1px solid #e2d9eb;
  border-radius: 999px;
  background: #f3eef8;
}

.station-toggle-button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #8275a9;
  font-family: inherit;
  font-size: 0.75rem;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
}

.station-toggle-button:hover:not(.is-selected) {
  background: rgb(130 117 169 / 12%);
}

.station-toggle-button.is-selected {
  background: #8275a9;
  color: #fff;
  box-shadow: 0 2px 5px rgb(65 46 85 / 22%);
}

.station-toggle-button--christmas.is-selected {
  background: #3f6b52;
  box-shadow: 0 2px 5px rgb(34 69 51 / 28%);
}

.station-toggle-icon {
  font-size: 0.85rem;
  line-height: 1;
}

.offline-download-button {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid #e2d9eb;
  border-radius: 50%;
  background: #f3eef8;
  color: #8275a9;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.offline-download-button:hover {
  border-color: #cdbfdf;
  background: #ebe3f4;
}

.offline-download-button--downloading {
  border-color: #cdbfdf;
  background: #ebe3f4;
}

.offline-download-button--downloaded {
  color: #4f7a58;
}

.offline-download-button--error {
  border-color: #e7c2c2;
  background: #fff0f0;
  color: #8f2d2d;
}

.offline-download-icon {
  width: 17px;
  height: 17px;
}

.offline-download-check {
  position: absolute;
  right: -3px;
  bottom: -3px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border: 2px solid white;
  border-radius: 50%;
  background: #4f8a5b;
  color: white;
  font-size: 0.5rem;
  font-weight: 900;
  line-height: 1;
}

.offline-spinner {
  width: 15px;
  height: 15px;
  border: 2px solid rgb(130 117 169 / 30%);
  border-top-color: #8275a9;
  border-radius: 50%;
  animation: offline-spin 0.8s linear infinite;
}

@keyframes offline-spin {
  to {
    transform: rotate(360deg);
  }
}

.music-modal-close-button {
  position: absolute;
  top: -4px;
  right: 0;
  padding: 0;
  border: none;
  background: none;
  color: #666;
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
}

.offline-panel-backdrop {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgb(45 34 60 / 38%);
}

.offline-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 340px;
  max-height: 100%;
  box-sizing: border-box;
  overflow-y: auto;
  padding: 16px;
  border: 1px solid #eee7f3;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 12px 32px rgb(45 34 60 / 26%);
  color: #494256;
  font-size: 0.85rem;
}

.offline-panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.offline-panel-heading {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.offline-panel-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #f3eef8;
  font-size: 1rem;
}

.offline-panel-heading h3 {
  margin: 0 0 2px;
  color: #604b7e;
  font-size: 0.95rem;
}

.offline-panel-heading p {
  margin: 0;
  color: #81788b;
  font-size: 0.72rem;
  font-weight: 700;
}

.offline-panel-close {
  flex-shrink: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: #81788b;
  font-size: 1.25rem;
  line-height: 1;
  cursor: pointer;
}

.offline-panel-message {
  padding: 14px 0;
  color: #81788b;
  font-size: 0.8rem;
  text-align: center;
}

.offline-panel-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 9px 11px;
  border-radius: 9px;
  background: #ffe8e8;
  color: #8f2d2d;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.4;
}

.offline-text-button {
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.offline-status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.offline-status-badge {
  padding: 3px 8px;
  border-radius: 12px;
  background: #eee6f7;
  color: #70538f;
  font-size: 0.65rem;
  font-weight: 800;
}

.offline-status-badge--downloaded {
  background: #edf5e9;
  color: #66845c;
}

.offline-status-badge--downloading {
  background: #e0eaf8;
  color: #2c507f;
}

.offline-status-badge--error {
  background: #ffe0e0;
  color: #8f2d2d;
}

.offline-panel-note {
  margin: 0;
  color: #81788b;
  font-size: 0.72rem;
  font-weight: 700;
}

.offline-size-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 0;
}

.offline-size-list div {
  padding: 8px 10px;
  border-radius: 9px;
  background: #f5f0fa;
}

.offline-size-list dt {
  color: #81788b;
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.offline-size-list dd {
  margin: 3px 0 0;
  color: #604b7e;
  font-size: 0.8rem;
  font-weight: 800;
}

.offline-progress-track {
  width: 100%;
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: #eee7f3;
}

.offline-progress-fill {
  height: 100%;
  border-radius: inherit;
  background: #9383b5;
  transition: width 0.2s ease;
}

.offline-progress-label {
  margin: -6px 0 0;
  color: #81788b;
  font-size: 0.7rem;
  font-weight: 700;
  text-align: center;
}

.offline-storage-summary {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 11px;
  border-radius: 9px;
  background: #f5f0fa;
}

.offline-storage-summary span {
  color: #81788b;
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.offline-storage-summary strong {
  color: #604b7e;
  font-size: 0.8rem;
}

.offline-storage-summary small {
  color: #81788b;
  font-size: 0.7rem;
}

.offline-panel-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 2px;
}

.offline-action {
  padding: 7px 14px;
  border: 1px solid transparent;
  border-radius: 20px;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 800;
  cursor: pointer;
}

.offline-action:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.offline-action--primary {
  background: #9383b5;
  color: #fff;
}

.offline-action--secondary {
  border-color: #eee7f3;
  background: #fff;
  color: #604b7e;
}

.music-modal-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: visible;
}

.radio-animation-container {
  position: relative;
  width: 100%;
  max-width: 400px;
  margin: 0 auto;
  overflow: visible;
  flex-shrink: 0;
}

.music-modal-radio {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 3 / 2;
  object-fit: contain;
  border-radius: 12px;
  transform-origin: center bottom;
}

.music-modal-radio.radio-playing {
  animation: radio-bounce 1.2s ease-in-out infinite;
}

@keyframes radio-bounce {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }

  25% {
    transform: translateY(-4px) rotate(-0.8deg);
  }

  50% {
    transform: translateY(0) rotate(0deg);
  }

  75% {
    transform: translateY(-3px) rotate(0.8deg);
  }
}

.music-notes {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}

.music-note {
  position: absolute;
  left: 50%;
  top: 50%;
  color: #9383b5;
  font-size: 2.5rem;
  font-weight: 700;
  opacity: 0;
  animation: float-note 2.8s ease-out infinite;
  text-shadow: 0 2px 4px rgba(130, 117, 169, 0.2);
}

.note-one {
  --note-x: -65px;
  --note-y: -100px;
  --note-rotation: -12deg;
  color: #e8a8b8;
  animation-delay: 0s;
}

.note-two {
  --note-x: 55px;
  --note-y: -115px;
  --note-rotation: 16deg;
  color: #d9ad5b;
  animation-delay: 0.7s;
}

.note-three {
  --note-x: -95px;
  --note-y: -65px;
  --note-rotation: -24deg;
  color: #e5b86b;
  animation-delay: 1.3s;
}

.note-four {
  --note-x: 90px;
  --note-y: -75px;
  --note-rotation: 10deg;
  color: #91b9b1;
  animation-delay: 1.9s;
}

.note-five {
  --note-x: 110px;
  --note-y: -35px;
  --note-rotation: 25deg;
  color: #a995c7;
  animation-delay: 2.5s;
}

@keyframes float-note {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.6) rotate(0deg);
  }

  15% {
    opacity: 1;
  }

  75% {
    opacity: 0.8;
  }

  100% {
    opacity: 0;
    transform: translate(calc(-50% + var(--note-x)), calc(-50% + var(--note-y)))
      scale(1.15) rotate(var(--note-rotation));
  }
}

.current-track {
  margin: 6px 0;
  overflow: hidden;
  color: #8275a9;
  font-weight: 700;
  text-align: center;
}

.current-track-title {
  display: inline-block;
  max-width: 100%;
}

.music-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin: 0 0 8px;
}

.music-control-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: 1px solid #ddd;
  border-radius: 50%;
  background: white;
  cursor: pointer;
  font-size: 1.25rem;
}

.skip-button {
  border: none;
  background: transparent;
  color: #a89ec4;
  padding: 0;
  transition: color 0.15s ease, transform 0.15s ease;
}

.skip-button:hover {
  color: #5c4d83;
}

.skip-button:active {
  color: #8275a9;
  transform: scale(0.92);
}

.skip-button .music-control-icon {
  width: 22px;
  height: 22px;
}

.play-button {
  width: 48px;
  height: 48px;
  background: #8275a9;
  border-color: #8275a9;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  transition: background-color 0.15s ease, transform 0.15s ease;
}

.play-button:hover {
  background: #6f5f9c;
  border-color: #6f5f9c;
}

.play-button:active {
  transform: scale(0.95);
}

.play-button-icon {
  width: 22px;
  height: 22px;
}

.play-button-icon-play {
  margin-left: 2px;
}

.mode-button {
  position: relative;
  color: #8275a9;
}

.mode-button.is-active {
  border-color: #8275a9;
  background: #ede8f5;
  color: #5c4d83;
}

.music-control-icon {
  width: 20px;
  height: 20px;
}

.repeat-one-indicator {
  position: absolute;
  right: -2px;
  bottom: -2px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #8275a9;
  color: white;
  font-size: 0.6rem;
  font-weight: 700;
  line-height: 1;
}

.music-track-list {
  flex: 1;
  min-height: 0;
  max-height: 300px;
  overflow-y: auto;
  padding: 6px;
  margin: 0;
  border: 1px solid #e2d9eb;
  border-radius: 12px;
  background: #faf8fc;
  box-shadow: inset 0 1px 3px rgba(87, 73, 108, 0.06);
}

.music-track-item {
  margin: 4px 0;
  border-radius: 8px;
  transition: background 0.2s ease;
}

.music-track-item-selected {
  background: #9383b5;
  color: white;
}

.music-track-button {
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 7px 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.music-track-item:not(.music-track-item-selected):hover {
  background: #f5f5f5;
}

.music-control-button:focus-visible,
.music-track-button:focus-visible,
.station-toggle-button:focus-visible,
.offline-download-button:focus-visible,
.offline-panel-close:focus-visible,
.offline-text-button:focus-visible,
.offline-action:focus-visible,
.music-modal-close-button:focus-visible {
  outline: 2px solid #9383b5;
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .music-note {
    animation: none;
    opacity: 1;
  }

  .music-modal-radio.radio-playing {
    animation: none;
  }

  .offline-spinner {
    animation: none;
    border-color: #8275a9;
  }

  .offline-progress-fill {
    transition: none;
  }
}

@media (max-width: 480px) {
  .music-modal-container {
    width: 100%;
    padding: 14px;
  }

  .radio-animation-container {
    max-width: 300px;
  }
}
</style>
