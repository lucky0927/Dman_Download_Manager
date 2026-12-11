import { create } from 'zustand';
import type {
  BulkActionResult,
  CreateDownloadInput,
  CreateTorrentInput,
  DownloadRecord,
  DownloadStats,
  DownloadUpdatePayload,
  EngineStatus,
  QueueState,
  TorrentDetails,
  TorrentPreviewMetadata,
  UpdateTorrentOptionsInput,
} from '../../electron/types/ipc';
import { useAppStatusStore } from './useAppStatusStore';

function deduplicateDownloads(records: DownloadRecord[]): DownloadRecord[] {
  const seen = new Map<string, DownloadRecord>();
  for (const rec of records) {
    if (rec && rec.id) {
      seen.set(rec.id, rec);
    }
  }
  return Array.from(seen.values());
}

function partitionDownloads(downloads: DownloadRecord[]) {
  const activeDownloads: DownloadRecord[] = [];
  const queuedDownloads: DownloadRecord[] = [];
  const completedDownloads: DownloadRecord[] = [];
  const failedDownloads: DownloadRecord[] = [];
  const torrentDownloads: DownloadRecord[] = [];

  for (const item of downloads) {
    if (item.sourceType === 'magnet' || item.sourceType === 'torrent') {
      torrentDownloads.push(item);
    }
    if (item.status === 'active' || item.status === 'waiting') {
      activeDownloads.push(item);
    } else if (item.status === 'queued') {
      queuedDownloads.push(item);
    } else if (item.status === 'completed') {
      completedDownloads.push(item);
    } else if (item.status === 'failed') {
      failedDownloads.push(item);
    }
  }

  return {
    activeDownloads,
    queuedDownloads,
    completedDownloads,
    failedDownloads,
    torrentDownloads,
  };
}

interface DownloadsState {
  downloads: DownloadRecord[];
  activeDownloads: DownloadRecord[];
  queuedDownloads: DownloadRecord[];
  completedDownloads: DownloadRecord[];
  failedDownloads: DownloadRecord[];
  torrentDownloads: DownloadRecord[];
  globalDownloadSpeed: number;
  globalUploadSpeed: number;
  engineStatus: EngineStatus;
  queueState: QueueState;
  initialized: boolean;
  isLoading: boolean;
  error: string | null;

  initializeDownloads: () => Promise<void>;
  fetchDownloads: () => Promise<void>;
  addDownload: (input: CreateDownloadInput) => Promise<DownloadRecord | null>;
  createDownload: (input: CreateDownloadInput) => Promise<DownloadRecord | null>;
  pauseDownload: (id: string) => Promise<void>;
  resumeDownload: (id: string) => Promise<void>;
  cancelDownload: (id: string) => Promise<void>;
  retryDownload: (id: string) => Promise<void>;
  pauseAll: () => Promise<void>;
  resumeAll: () => Promise<void>;
  pauseQueue: () => Promise<void>;
  resumeQueue: () => Promise<void>;
  reorderQueue: (orderedIds: string[]) => Promise<void>;
  setQueuePriority: (id: string, priority: number) => Promise<void>;
  deleteDownload: (id: string, deleteFile?: boolean) => Promise<void>;
  removeDownloadRecord: (id: string, deleteFile?: boolean) => Promise<void>;
  bulkDeleteDownloads: (ids: string[]) => Promise<BulkActionResult>;
  bulkCancelDownloads: (ids: string[]) => Promise<BulkActionResult>;
  clearCompletedDownloads: () => Promise<BulkActionResult>;
  clearFailedDownloads: () => Promise<BulkActionResult>;
  clearHistory: () => Promise<number>;
  openFile: (id: string) => Promise<boolean>;
  revealInFolder: (id: string) => Promise<boolean>;
  previewMagnetUri: (magnetUri: string) => Promise<TorrentPreviewMetadata>;
  openTorrentFileDialog: () => Promise<TorrentPreviewMetadata | null>;
  addTorrentDownload: (input: CreateTorrentInput) => Promise<DownloadRecord | null>;
  getTorrentDetails: (id: string) => Promise<TorrentDetails>;
  updateTorrentOptions: (
    id: string,
    options: UpdateTorrentOptionsInput
  ) => Promise<DownloadRecord | null>;
  handleDownloadUpdate: (payload: DownloadUpdatePayload | DownloadRecord) => void;
  subscribeToEngineEvents: () => () => void;
}

const initialEngineStatus: EngineStatus = {
  connected: false,
  version: 'aria2 (Initializing...)',
  downloadSpeedBytes: 0,
  uploadSpeedBytes: 0,
  activeDownloads: 0,
  queuedDownloads: 0,
  stoppedDownloads: 0,
};

const initialQueueState: QueueState = {
  paused: false,
  maxConcurrentDownloads: 3,
  items: [],
};

function applyStateSnapshot(
  set: (partial: Partial<DownloadsState>) => void,
  downloads: DownloadRecord[],
  stats?: DownloadStats,
  engineStatus?: EngineStatus,
  queue?: QueueState
) {
  const unique = deduplicateDownloads(downloads);
  const partitions = partitionDownloads(unique);

  const patch: Partial<DownloadsState> = {
    downloads: unique,
    ...partitions,
    initialized: true,
  };

  if (stats) {
    patch.globalDownloadSpeed = stats.downloadSpeedBytes;
    patch.globalUploadSpeed = stats.uploadSpeedBytes;
    useAppStatusStore.getState().applyDownloadStats(stats);
  }

  if (engineStatus) {
    patch.engineStatus = engineStatus;
    useAppStatusStore.getState().updateEngineStatus(engineStatus);
  }

  if (queue) {
    patch.queueState = queue;
  }

  set(patch);
}

async function syncStoreFromMain(
  set: (partial: Partial<DownloadsState>) => void
): Promise<void> {
  if (!window.electronAPI) return;
  const [downloads, stats, engineStatus, queue] = await Promise.all([
    window.electronAPI.getDownloads(),
    window.electronAPI.getDownloadStats(),
    window.electronAPI.getEngineStatus(),
    window.electronAPI.getQueueState ? window.electronAPI.getQueueState() : Promise.resolve(initialQueueState),
  ]);
  applyStateSnapshot(set, downloads, stats, engineStatus, queue);
}

export const useDownloadsStore = create<DownloadsState>((set, get) => ({
  downloads: [],
  activeDownloads: [],
  queuedDownloads: [],
  completedDownloads: [],
  failedDownloads: [],
  torrentDownloads: [],
  globalDownloadSpeed: 0,
  globalUploadSpeed: 0,
  engineStatus: initialEngineStatus,
  queueState: initialQueueState,
  initialized: false,
  isLoading: false,
  error: null,

  initializeDownloads: async () => {
    if (!window.electronAPI) return;
    set({ isLoading: true, error: null });
    try {
      await syncStoreFromMain(set);
      set({ isLoading: false, initialized: true });
    } catch (err) {
      set({ isLoading: false, error: (err as Error).message });
    }
  },

  fetchDownloads: async () => {
    return get().initializeDownloads();
  },

  addDownload: async (input) => {
    if (!window.electronAPI) {
      set({ error: 'Desktop engine bridge is not available in browser preview mode.' });
      return null;
    }
    set({ error: null });
    try {
      const created = await window.electronAPI.addDownload(input);
      await syncStoreFromMain(set);
      return created;
    } catch (err) {
      set({ error: (err as Error).message });
      throw err;
    }
  },

  createDownload: async (input) => {
    return get().addDownload(input);
  },

  pauseDownload: async (id) => {
    if (!window.electronAPI) return;
    await window.electronAPI.pauseDownload(id);
    await syncStoreFromMain(set);
  },

  resumeDownload: async (id) => {
    if (!window.electronAPI) return;
    await window.electronAPI.resumeDownload(id);
    await syncStoreFromMain(set);
  },

  cancelDownload: async (id) => {
    if (!window.electronAPI) return;
    await window.electronAPI.cancelDownload(id);
    await syncStoreFromMain(set);
  },

  retryDownload: async (id) => {
    if (!window.electronAPI) return;
    await window.electronAPI.retryDownload(id);
    await syncStoreFromMain(set);
  },

  pauseAll: async () => {
    if (!window.electronAPI) return;
    await window.electronAPI.pauseAllDownloads();
    await syncStoreFromMain(set);
  },

  resumeAll: async () => {
    if (!window.electronAPI) return;
    await window.electronAPI.resumeAllDownloads();
    await syncStoreFromMain(set);
  },

  pauseQueue: async () => {
    if (!window.electronAPI?.pauseQueue) return;
    const queueState = await window.electronAPI.pauseQueue();
    set({ queueState });
    await syncStoreFromMain(set);
  },

  resumeQueue: async () => {
    if (!window.electronAPI?.resumeQueue) return;
    const queueState = await window.electronAPI.resumeQueue();
    set({ queueState });
    await syncStoreFromMain(set);
  },

  reorderQueue: async (orderedIds) => {
    if (!window.electronAPI?.reorderQueue) return;
    const queueState = await window.electronAPI.reorderQueue(orderedIds);
    set({ queueState });
    await syncStoreFromMain(set);
  },

  setQueuePriority: async (id, priority) => {
    if (!window.electronAPI?.setQueuePriority) return;
    const queueState = await window.electronAPI.setQueuePriority(id, priority);
    set({ queueState });
    await syncStoreFromMain(set);
  },

  deleteDownload: async (id, deleteFile = false) => {
    if (!window.electronAPI) return;
    await window.electronAPI.deleteDownload(id, deleteFile);
    await syncStoreFromMain(set);
  },

  removeDownloadRecord: async (id, deleteFile = false) => {
    return get().deleteDownload(id, deleteFile);
  },

  bulkDeleteDownloads: async (ids) => {
    if (!window.electronAPI?.bulkDeleteDownloads) {
      return { success: false, affectedCount: 0, error: 'Desktop engine bridge is not available.' };
    }
    set({ error: null });
    try {
      const result = await window.electronAPI.bulkDeleteDownloads(ids);
      await syncStoreFromMain(set);
      return result;
    } catch (err) {
      const message = (err as Error).message || 'Failed to delete selected records.';
      set({ error: message });
      return { success: false, affectedCount: 0, error: message };
    }
  },

  bulkCancelDownloads: async (ids) => {
    if (!window.electronAPI?.bulkCancelDownloads) {
      return { success: false, affectedCount: 0, error: 'Desktop engine bridge is not available.' };
    }
    set({ error: null });
    try {
      const result = await window.electronAPI.bulkCancelDownloads(ids);
      await syncStoreFromMain(set);
      return result;
    } catch (err) {
      const message = (err as Error).message || 'Failed to cancel selected downloads.';
      set({ error: message });
      return { success: false, affectedCount: 0, error: message };
    }
  },

  clearCompletedDownloads: async () => {
    if (!window.electronAPI?.clearCompletedDownloads) {
      return { success: false, affectedCount: 0, error: 'Desktop engine bridge is not available.' };
    }
    set({ error: null });
    try {
      const result = await window.electronAPI.clearCompletedDownloads();
      await syncStoreFromMain(set);
      return result;
    } catch (err) {
      const message = (err as Error).message || 'Failed to clear completed downloads.';
      set({ error: message });
      return { success: false, affectedCount: 0, error: message };
    }
  },

  clearFailedDownloads: async () => {
    if (!window.electronAPI?.clearFailedDownloads) {
      return { success: false, affectedCount: 0, error: 'Desktop engine bridge is not available.' };
    }
    set({ error: null });
    try {
      const result = await window.electronAPI.clearFailedDownloads();
      await syncStoreFromMain(set);
      return result;
    } catch (err) {
      const message = (err as Error).message || 'Failed to clear failed downloads.';
      set({ error: message });
      return { success: false, affectedCount: 0, error: message };
    }
  },

  clearHistory: async () => {
    if (!window.electronAPI) return 0;
    const removed = await window.electronAPI.clearDownloadHistory();
    await syncStoreFromMain(set);
    return removed;
  },

  openFile: async (id) => {
    if (!window.electronAPI) return false;
    return window.electronAPI.openDownloadedFile(id);
  },

  revealInFolder: async (id) => {
    if (!window.electronAPI) return false;
    return window.electronAPI.revealInFolder(id);
  },

  previewMagnetUri: async (magnetUri) => {
    if (!window.electronAPI?.previewMagnetUri) {
      throw new Error('Desktop engine bridge is not available.');
    }
    return window.electronAPI.previewMagnetUri(magnetUri);
  },

  openTorrentFileDialog: async () => {
    if (!window.electronAPI?.openTorrentFileDialog) {
      throw new Error('Desktop engine bridge is not available.');
    }
    return window.electronAPI.openTorrentFileDialog();
  },

  addTorrentDownload: async (input) => {
    if (!window.electronAPI?.addTorrentDownload) {
      set({ error: 'Desktop engine bridge is not available.' });
      return null;
    }
    set({ error: null });
    try {
      const created = await window.electronAPI.addTorrentDownload(input);
      await syncStoreFromMain(set);
      return created;
    } catch (err) {
      const message = (err as Error).message || 'Failed to add torrent download.';
      set({ error: message });
      throw err;
    }
  },

  getTorrentDetails: async (id) => {
    if (!window.electronAPI?.getTorrentDetails) {
      return { downloadId: id, files: [], peers: [], serversCount: 0 };
    }
    return window.electronAPI.getTorrentDetails(id);
  },

  updateTorrentOptions: async (id, options) => {
    if (!window.electronAPI?.updateTorrentOptions) return null;
    const updated = await window.electronAPI.updateTorrentOptions(id, options);
    await syncStoreFromMain(set);
    return updated;
  },

  handleDownloadUpdate: (payload) => {
    if ('downloads' in payload && Array.isArray(payload.downloads)) {
      applyStateSnapshot(
        set,
        payload.downloads,
        payload.stats,
        payload.engineStatus,
        payload.queue
      );
      return;
    }

    // Single record upsert without duplicating
    const record = payload as DownloadRecord;
    if (!record || !record.id) return;
    const current = get().downloads;
    const idx = current.findIndex((d) => d.id === record.id);
    const next =
      idx >= 0
        ? current.map((d, i) => (i === idx ? record : d))
        : [record, ...current];
    applyStateSnapshot(set, next);
  },

  subscribeToEngineEvents: () => {
    if (!window.electronAPI) return () => {};

    const unsubState = window.electronAPI.subscribeToDownloadUpdates
      ? window.electronAPI.subscribeToDownloadUpdates((payload) => {
          get().handleDownloadUpdate(payload);
        })
      : () => {};

    const unsubEngine = window.electronAPI.onEngineStatusChange((status) => {
      set({ engineStatus: status });
      useAppStatusStore.getState().updateEngineStatus(status);
    });

    const unsubDownloads = window.electronAPI.onDownloadsUpdated((downloads, stats) => {
      applyStateSnapshot(set, downloads, stats);
    });

    return () => {
      unsubState();
      unsubEngine();
      unsubDownloads();
    };
  },
}));
