import { create } from 'zustand';
import type { DownloadStats, EngineStatus, LocalProfile, StorageInfo, SystemInfo } from '../../electron/types/ipc';

export interface SpeedSample {
  dl: number;
  ul: number;
  timestamp: number;
}

const MAX_SPEED_SAMPLES = 30;

interface AppStatusState {
  engineStatus: EngineStatus;
  storageInfo: StorageInfo;
  systemInfo: SystemInfo | null;
  profile: LocalProfile | null;
  maxConcurrentDownloads: number;
  activeDownloadsCount: number;
  completedDownloadsCount: number;
  queuedDownloadsCount: number;
  failedDownloadsCount: number;
  totalDownloadedBytes: number;
  currentDownloadSpeedBytes: number;
  currentUploadSpeedBytes: number;
  speedHistory: SpeedSample[];
  appVersion: string;
  updateEngineStatus: (status: Partial<EngineStatus>) => void;
  applyDownloadStats: (stats: DownloadStats) => void;
  setStorageInfo: (info: StorageInfo) => void;
  setSystemInfo: (info: SystemInfo) => void;
  setProfile: (profile: LocalProfile | null) => void;
  fetchInitialData: () => Promise<void>;
}

function appendSpeedSample(
  history: SpeedSample[],
  dl: number,
  ul: number
): SpeedSample[] {
  const safeDl = Number.isFinite(dl) && dl >= 0 ? dl : 0;
  const safeUl = Number.isFinite(ul) && ul >= 0 ? ul : 0;
  const next = [...history, { dl: safeDl, ul: safeUl, timestamp: Date.now() }];
  return next.length > MAX_SPEED_SAMPLES ? next.slice(next.length - MAX_SPEED_SAMPLES) : next;
}

export const useAppStatusStore = create<AppStatusState>((set) => ({
  engineStatus: {
    connected: false,
    version: 'aria2 (Initializing...)',
    downloadSpeedBytes: 0,
    uploadSpeedBytes: 0,
    activeDownloads: 0,
    queuedDownloads: 0,
    stoppedDownloads: 0,
  },
  storageInfo: {
    downloadDir: '~/Downloads',
    freeSpaceBytes: 0,
    totalSpaceBytes: 0,
  },
  systemInfo: null,
  profile: null,
  maxConcurrentDownloads: 3,
  activeDownloadsCount: 0,
  completedDownloadsCount: 0,
  queuedDownloadsCount: 0,
  failedDownloadsCount: 0,
  totalDownloadedBytes: 0,
  currentDownloadSpeedBytes: 0,
  currentUploadSpeedBytes: 0,
  speedHistory: [],
  appVersion: '1.0.0',

  updateEngineStatus: (status) =>
    set((state) => {
      const nextDl = status.downloadSpeedBytes ?? state.currentDownloadSpeedBytes;
      const nextUl = status.uploadSpeedBytes ?? state.currentUploadSpeedBytes;
      const shouldRecord =
        status.downloadSpeedBytes !== undefined || status.uploadSpeedBytes !== undefined;
      return {
        engineStatus: { ...state.engineStatus, ...status },
        currentDownloadSpeedBytes: nextDl,
        currentUploadSpeedBytes: nextUl,
        activeDownloadsCount: status.activeDownloads ?? state.activeDownloadsCount,
        queuedDownloadsCount: status.queuedDownloads ?? state.queuedDownloadsCount,
        speedHistory: shouldRecord
          ? appendSpeedSample(state.speedHistory, nextDl, nextUl)
          : state.speedHistory,
      };
    }),

  applyDownloadStats: (stats) =>
    set((state) => ({
      activeDownloadsCount: stats.activeCount + (stats.waitingCount ?? 0),
      queuedDownloadsCount: stats.queuedCount,
      completedDownloadsCount: stats.completedCount,
      failedDownloadsCount: stats.failedCount,
      totalDownloadedBytes: stats.totalDownloadedBytes,
      currentDownloadSpeedBytes: stats.downloadSpeedBytes,
      currentUploadSpeedBytes: stats.uploadSpeedBytes,
      speedHistory: appendSpeedSample(
        state.speedHistory,
        stats.downloadSpeedBytes,
        stats.uploadSpeedBytes
      ),
    })),

  setStorageInfo: (storageInfo) => set({ storageInfo }),
  setSystemInfo: (systemInfo) => set({ systemInfo }),
  setProfile: (profile) => set({ profile }),

  fetchInitialData: async () => {
    if (window.electronAPI) {
      try {
        const [sysInfo, storage, engine, settings, stats, profile] = await Promise.all([
          window.electronAPI.getSystemInfo(),
          window.electronAPI.getStorageInfo(),
          window.electronAPI.getEngineStatus(),
          window.electronAPI.getSettings(),
          window.electronAPI.getDownloadStats(),
          window.electronAPI.getProfile ? window.electronAPI.getProfile() : Promise.resolve(null),
        ]);
        set((state) => ({
          systemInfo: sysInfo,
          storageInfo: storage,
          engineStatus: engine,
          profile: profile ?? state.profile,
          maxConcurrentDownloads: settings.maxConcurrentDownloads ?? 3,
          activeDownloadsCount: stats.activeCount + (stats.waitingCount ?? 0),
          queuedDownloadsCount: stats.queuedCount,
          completedDownloadsCount: stats.completedCount,
          failedDownloadsCount: stats.failedCount,
          totalDownloadedBytes: stats.totalDownloadedBytes,
          currentDownloadSpeedBytes: stats.downloadSpeedBytes,
          currentUploadSpeedBytes: stats.uploadSpeedBytes,
          speedHistory: appendSpeedSample(
            state.speedHistory,
            stats.downloadSpeedBytes,
            stats.uploadSpeedBytes
          ),
        }));
      } catch (err) {
        console.warn('Could not fetch electron initial data:', err);
      }
    }
  },
}));
