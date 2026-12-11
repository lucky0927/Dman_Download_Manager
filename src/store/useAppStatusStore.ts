import { create } from 'zustand';
import type { DownloadStats, EngineStatus, StorageInfo, SystemInfo } from '../../electron/types/ipc';

interface AppStatusState {
  engineStatus: EngineStatus;
  storageInfo: StorageInfo;
  systemInfo: SystemInfo | null;
  maxConcurrentDownloads: number;
  activeDownloadsCount: number;
  completedDownloadsCount: number;
  queuedDownloadsCount: number;
  failedDownloadsCount: number;
  totalDownloadedBytes: number;
  currentDownloadSpeedBytes: number;
  currentUploadSpeedBytes: number;
  appVersion: string;
  updateEngineStatus: (status: Partial<EngineStatus>) => void;
  applyDownloadStats: (stats: DownloadStats) => void;
  setStorageInfo: (info: StorageInfo) => void;
  setSystemInfo: (info: SystemInfo) => void;
  fetchInitialData: () => Promise<void>;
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
  maxConcurrentDownloads: 3,
  activeDownloadsCount: 0,
  completedDownloadsCount: 0,
  queuedDownloadsCount: 0,
  failedDownloadsCount: 0,
  totalDownloadedBytes: 0,
  currentDownloadSpeedBytes: 0,
  currentUploadSpeedBytes: 0,
  appVersion: '1.0.0',

  updateEngineStatus: (status) =>
    set((state) => ({
      engineStatus: { ...state.engineStatus, ...status },
      currentDownloadSpeedBytes: status.downloadSpeedBytes ?? state.currentDownloadSpeedBytes,
      currentUploadSpeedBytes: status.uploadSpeedBytes ?? state.currentUploadSpeedBytes,
      activeDownloadsCount: status.activeDownloads ?? state.activeDownloadsCount,
      queuedDownloadsCount: status.queuedDownloads ?? state.queuedDownloadsCount,
    })),

  applyDownloadStats: (stats) =>
    set({
      activeDownloadsCount: stats.activeCount + (stats.waitingCount ?? 0),
      queuedDownloadsCount: stats.queuedCount,
      completedDownloadsCount: stats.completedCount,
      failedDownloadsCount: stats.failedCount,
      totalDownloadedBytes: stats.totalDownloadedBytes,
      currentDownloadSpeedBytes: stats.downloadSpeedBytes,
      currentUploadSpeedBytes: stats.uploadSpeedBytes,
    }),

  setStorageInfo: (storageInfo) => set({ storageInfo }),
  setSystemInfo: (systemInfo) => set({ systemInfo }),

  fetchInitialData: async () => {
    if (window.electronAPI) {
      try {
        const [sysInfo, storage, engine, settings, stats] = await Promise.all([
          window.electronAPI.getSystemInfo(),
          window.electronAPI.getStorageInfo(),
          window.electronAPI.getEngineStatus(),
          window.electronAPI.getSettings(),
          window.electronAPI.getDownloadStats(),
        ]);
        set({
          systemInfo: sysInfo,
          storageInfo: storage,
          engineStatus: engine,
          maxConcurrentDownloads: settings.maxConcurrentDownloads ?? 3,
          activeDownloadsCount: stats.activeCount + (stats.waitingCount ?? 0),
          queuedDownloadsCount: stats.queuedCount,
          completedDownloadsCount: stats.completedCount,
          failedDownloadsCount: stats.failedCount,
          totalDownloadedBytes: stats.totalDownloadedBytes,
          currentDownloadSpeedBytes: stats.downloadSpeedBytes,
          currentUploadSpeedBytes: stats.uploadSpeedBytes,
        });
      } catch (err) {
        console.warn('Could not fetch electron initial data:', err);
      }
    }
  },
}));
