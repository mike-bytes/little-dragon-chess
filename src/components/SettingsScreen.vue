<template>
  <section
    class="settings-screen"
    :class="{ 'settings-screen--christmas': christmasMode }"
  >
    <header class="settings-intro">
      <h2>Settings</h2>
      <p>Choose what Little Dragon Chess keeps available offline.</p>
    </header>

    <section class="settings-section offline-section">
      <div class="section-heading">
        <div>
          <h3>Offline Content</h3>
          <p>
            Download music and puzzles so they keep working without an internet
            connection.
          </p>
        </div>

        <div class="storage-summary">
          <span class="storage-summary-label">Offline content</span>
          <strong>{{ formatBytes(totalStoredBytes) }}</strong>
          <small v-if="storageInfo?.available != null">
            {{ formatBytes(storageInfo.available) }} available
          </small>
          <small v-else>Storage estimate unavailable</small>
        </div>
      </div>

      <p
        v-if="!online"
        class="offline-notice"
        role="status"
      >
        You are offline. Only downloaded content can be used right now.
      </p>

      <p
        v-if="loadError"
        class="load-error"
        role="alert"
      >
        {{ loadError }}
        <button
          type="button"
          class="text-button"
          @click="loadContent"
        >
          Try again
        </button>
      </p>

      <div
        v-else-if="loading"
        class="loading-row"
      >
        Checking downloaded content…
      </div>

      <template v-else>
        <h4 class="collection-group-title">
          Music
        </h4>

        <article
          v-for="collection in musicCollections"
          :key="collection.id"
          class="collection-card"
        >
          <div class="collection-main">
            <span class="collection-icon">{{ stationIcon(collection) }}</span>
            <div class="collection-copy">
              <h5>{{ collection.label }}</h5>
              <p>{{ collection.description }}</p>
            </div>
          </div>

          <div class="collection-meta">
            <span
              class="status-badge"
              :class="`status-badge--${collection.status}`"
            >
              {{ statusLabel(collection) }}
            </span>
            <span class="collection-size">
              {{ sizeLabel(collection) }}
            </span>
          </div>

          <div
            v-if="collection.status === 'downloading'"
            class="progress-track"
            role="progressbar"
            :aria-valuenow="progressPercent(collection)"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="`${collection.label} download progress`"
          >
            <div
              class="progress-fill"
              :style="{ width: `${progressPercent(collection)}%` }"
            />
          </div>

          <p
            v-if="collection.error"
            class="collection-error"
            role="alert"
          >
            {{ collection.error }}
          </p>

          <div class="collection-actions">
            <button
              v-if="collection.status === 'downloading'"
              type="button"
              class="button button-secondary"
              @click="cancelDownload(collection.id)"
            >
              Cancel
            </button>

            <button
              v-else-if="collection.status === 'downloaded'"
              type="button"
              class="button button-secondary"
              @click="removeCollection(collection.id)"
            >
              Remove
            </button>

            <button
              v-else
              type="button"
              class="button button-primary"
              :disabled="!online"
              @click="downloadCollection(collection.id)"
            >
              {{
                collection.downloadedBytes > 0
                  ? "Resume download"
                  : collection.status === "error"
                    ? "Retry"
                    : "Download"
              }}
            </button>
          </div>
        </article>

        <h4 class="collection-group-title">
          Puzzles
        </h4>

        <article
          v-for="collection in puzzleCollections"
          :key="collection.id"
          class="collection-card"
        >
          <div class="collection-main">
            <span class="collection-icon">🧩</span>
            <div class="collection-copy">
              <h5>{{ collection.label }}</h5>
              <p>
                {{ collection.description }} This includes Checkmate in 1,
                Hanging Pieces, Forks and every other puzzle category.
              </p>
            </div>
          </div>

          <div class="collection-meta">
            <span
              class="status-badge"
              :class="`status-badge--${collection.status}`"
            >
              {{ statusLabel(collection) }}
            </span>
            <span class="collection-size">
              {{ sizeLabel(collection) }}
            </span>
          </div>

          <div
            v-if="collection.status === 'downloading'"
            class="progress-track"
            role="progressbar"
            :aria-valuenow="progressPercent(collection)"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="`${collection.label} download progress`"
          >
            <div
              class="progress-fill"
              :style="{ width: `${progressPercent(collection)}%` }"
            />
          </div>

          <p
            v-if="collection.error"
            class="collection-error"
            role="alert"
          >
            {{ collection.error }}
          </p>

          <div class="collection-actions">
            <button
              v-if="collection.status === 'downloading'"
              type="button"
              class="button button-secondary"
              @click="cancelDownload(collection.id)"
            >
              Cancel
            </button>

            <button
              v-else-if="collection.status === 'downloaded'"
              type="button"
              class="button button-secondary"
              @click="removeCollection(collection.id)"
            >
              Remove
            </button>

            <button
              v-else
              type="button"
              class="button button-primary"
              :disabled="!online"
              @click="downloadCollection(collection.id)"
            >
              {{
                collection.downloadedBytes > 0
                  ? "Resume download"
                  : collection.status === "error"
                    ? "Retry"
                    : "Download"
              }}
            </button>
          </div>
        </article>
      </template>
    </section>
  </section>
</template>

<script>
import { markRaw } from "vue";

import {
  formatBytes,
  OfflineContentService,
} from "../services/offlineContentService.js";
import {
  MUSIC_STATION,
  MUSIC_STATION_DETAILS,
} from "../constants/music.js";
import { OFFLINE_COLLECTION_TYPE } from "../constants/offlineContent.js";

export default {
  name: "SettingsScreen",

  props: {
    christmasMode: {
      type: Boolean,
      default: false,
    },
  },

  data() {
    return {
      collections: [],
      totalStoredBytes: 0,
      storageInfo: null,
      loading: true,
      loadError: null,
      online:
        typeof navigator === "undefined" ? true : navigator.onLine !== false,
    };
  },

  computed: {
    musicCollections() {
      return this.collections.filter(
        (collection) => collection.type === OFFLINE_COLLECTION_TYPE.MUSIC
      );
    },

    puzzleCollections() {
      return this.collections.filter(
        (collection) => collection.type === OFFLINE_COLLECTION_TYPE.PUZZLES
      );
    },
  },

  created() {
    this.service = markRaw(
      new OfflineContentService({
        baseUrl: import.meta.env.BASE_URL,
      })
    );
  },

  mounted() {
    window.addEventListener("online", this.handleConnectionChange);
    window.addEventListener("offline", this.handleConnectionChange);
    this.loadContent();
  },

  beforeUnmount() {
    window.removeEventListener("online", this.handleConnectionChange);
    window.removeEventListener("offline", this.handleConnectionChange);
    this.service.destroy();
  },

  methods: {
    formatBytes,

    handleConnectionChange() {
      this.online = navigator.onLine !== false;
    },

    syncState() {
      this.collections = this.service.getCollections();
      this.totalStoredBytes = this.service.getTotalStoredBytes();
    },

    async refreshStorage() {
      this.storageInfo = await this.service.getStorageInfo();
    },

    async loadContent() {
      this.loading = true;
      this.loadError = null;

      try {
        await this.service.load();
        this.syncState();
        await this.refreshStorage();
      } catch (error) {
        this.loadError =
          error.message || "Offline content could not be loaded.";
      } finally {
        this.loading = false;
      }
    },

    async downloadCollection(id) {
      await this.service.download(id, {
        onProgress: () => this.syncState(),
      });

      this.syncState();
      await this.refreshStorage();
    },

    async cancelDownload(id) {
      await this.service.cancel(id);
      this.syncState();
      await this.refreshStorage();
    },

    async removeCollection(id) {
      await this.service.remove(id);
      this.syncState();
      await this.refreshStorage();
    },

    stationIcon(collection) {
      return (
        MUSIC_STATION_DETAILS[collection.station]?.icon ??
        (collection.station === MUSIC_STATION.CHRISTMAS ? "🎄" : "♫")
      );
    },

    statusLabel(collection) {
      if (collection.status === "downloaded") return "Downloaded";
      if (collection.status === "downloading") return "Downloading";
      if (collection.status === "error") return "Download failed";

      return this.online ? "Not downloaded" : "Not downloaded · unavailable offline";
    },

    sizeLabel(collection) {
      if (collection.status === "downloaded") {
        return `${formatBytes(collection.storedBytes)} stored`;
      }

      if (collection.status === "downloading") {
        return `${formatBytes(collection.downloadedBytes)} of ${formatBytes(
          collection.totalBytes
        )}`;
      }

      if (collection.downloadedBytes > 0) {
        return `${formatBytes(
          collection.downloadedBytes
        )} saved · ~${formatBytes(collection.totalBytes)} total`;
      }

      return `~${formatBytes(collection.totalBytes)} download`;
    },

    progressPercent(collection) {
      if (!collection.totalBytes) return 0;

      return Math.min(
        100,
        Math.round(
          (collection.downloadedBytes / collection.totalBytes) * 100
        )
      );
    },
  },
};
</script>

<style scoped>
.settings-screen {
  --settings-card: #fff;
  --settings-border: #eee7f3;
  --settings-muted: #81788b;
  --settings-accent: #9383b5;
  --settings-accent-strong: #604b7e;
  --settings-soft: #f5f0fa;

  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  color: #494256;
  font-size: 0.9rem;
  line-height: 1.4;
}

/*
 * Only decorative colours change with the Christmas theme. Text colours keep
 * the Dragon Profile palette (headings #604b7e, muted copy #81788b, body
 * #494256) so they stay consistent across themes.
 */
.settings-screen--christmas {
  --settings-card: #fffdfb;
  --settings-border: #f0dcd2;
  --settings-accent: #3f6b52;
  --settings-soft: #fff1ea;
}

.settings-intro h2 {
  margin: 0 0 6px;
  color: var(--settings-accent-strong);
  font-size: 1.5rem;
  overflow-wrap: anywhere;
}

.settings-intro p {
  margin: 0;
  color: var(--settings-muted);
  font-size: 0.8rem;
  line-height: 1.4;
}

.offline-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border: 1px solid var(--settings-border);
  border-radius: 14px;
  background: var(--settings-card);
  box-shadow: 0 3px 12px rgb(91 72 117 / 6%);
}

.section-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.section-heading h3 {
  margin: 0 0 4px;
  color: var(--settings-accent-strong);
  font-size: 0.95rem;
}

.section-heading p {
  max-width: 430px;
  margin: 0;
  color: var(--settings-muted);
  font-size: 0.8rem;
  line-height: 1.4;
}

.storage-summary {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--settings-soft);
  text-align: right;
}

.storage-summary-label {
  color: var(--settings-muted);
  font-size: 0.72rem;
  font-weight: 800;
  line-height: 1.3;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.storage-summary strong {
  color: var(--settings-accent-strong);
  font-size: 1rem;
}

.storage-summary small {
  color: var(--settings-muted);
  font-size: 0.72rem;
  line-height: 1.3;
}

.offline-notice,
.load-error {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 0.8rem;
  font-weight: 700;
  line-height: 1.4;
}

.offline-notice {
  background: #fff5d6;
  color: #6b5620;
}

.load-error {
  background: #ffe8e8;
  color: #8f2d2d;
}

.loading-row {
  padding: 18px 0;
  color: var(--settings-muted);
  font-size: 0.85rem;
  text-align: center;
}

.collection-group-title {
  margin: 6px 0 0;
  color: var(--settings-accent-strong);
  font-size: 0.95rem;
}

.collection-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--settings-border);
  border-radius: 12px;
  background: var(--settings-soft);
}

.collection-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.collection-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--settings-card);
  font-size: 1.1rem;
}

.collection-copy h5 {
  margin: 0 0 4px;
  color: var(--settings-accent-strong);
  font-size: 0.9rem;
}

.collection-copy p {
  margin: 0;
  color: var(--settings-muted);
  font-size: 0.75rem;
  line-height: 1.4;
}

.collection-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.status-badge {
  padding: 3px 8px;
  border-radius: 12px;
  background: #eee6f7;
  color: #70538f;
  font-size: 0.65rem;
  font-weight: 800;
}

.status-badge--downloaded {
  background: #edf5e9;
  color: #66845c;
}

.status-badge--downloading {
  background: #e0eaf8;
  color: #2c507f;
}

.status-badge--error {
  background: #ffe0e0;
  color: #8f2d2d;
}

.collection-size {
  color: var(--settings-muted);
  font-size: 0.72rem;
  font-weight: 700;
}

.progress-track {
  width: 100%;
  height: 9px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--settings-border);
}

.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--settings-accent);
  transition: width 0.2s ease;
}

.collection-error {
  margin: 0;
  color: #8f2d2d;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.4;
}

.collection-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.button {
  padding: 8px 14px;
  border: 1px solid transparent;
  border-radius: 20px;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 800;
  cursor: pointer;
}

.button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.button-primary {
  background: var(--settings-accent);
  color: #fff;
}

.button-secondary {
  border-color: var(--settings-border);
  background: var(--settings-card);
  color: var(--settings-accent-strong);
}

.text-button {
  padding: 0;
  border: none;
  background: transparent;
  color: var(--settings-muted);
  font: inherit;
  font-size: 0.85rem;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

@media (max-width: 520px) {
  .offline-section {
    padding: 13px;
  }

  .storage-summary {
    align-items: flex-start;
    text-align: left;
  }
}
</style>
