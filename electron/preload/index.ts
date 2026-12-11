import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  BandwidthStateSnapshot,
  BrowserBounds,
  BrowserDownloadNotice,
  BrowserStateSnapshot,
  CreateBandwidthProfileInput,
  CreateDownloadInput,
  CreateScheduleInput,
  CreateTorrentInput,
  DownloadLifecycleEvent,
  DownloadRecord,
  DownloadStats,
  DownloadUpdatePayload,
  ElectronAPI,
  EngineStatus,
  LocalProfile,
  ScheduledDownloadRecord,
  UpdateBandwidthProfileInput,
  UpdateDownloadLimitsInput,
  UpdateScheduleInput,
  UpdateTorrentOptionsInput,
} from '../types/ipc';

const api: ElectronAPI = {
  platform: process.platform as 'linux' | 'win32' | 'darwin',
  versions: {
    node: process.versions.node,
    chrome: process.versions.chrome,
    electron: process.versions.electron,
    app: '1.0.0',
  },
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  openExternal: (url: string) => {
    if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
      return ipcRenderer.invoke('shell:openExternal', url);
    }
    return Promise.reject(new Error('Invalid URL protocol'));
  },
  getSystemInfo: () => ipcRenderer.invoke('system:getInfo'),
  getStorageInfo: () => ipcRenderer.invoke('system:getStorageInfo'),
  selectDirectory: () => ipcRenderer.invoke('system:selectDirectory'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: Partial<AppSettings>) => ipcRenderer.invoke('settings:save', settings),
  getEngineStatus: () => ipcRenderer.invoke('engine:getStatus'),
  onEngineStatusChange: (callback: (status: EngineStatus) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: EngineStatus) => {
      callback(status);
    };
    ipcRenderer.on('engine:statusChanged', handler);
    return () => {
      ipcRenderer.removeListener('engine:statusChanged', handler);
    };
  },

  // Canonical Phase 02 IPC methods
  getDownloads: () => ipcRenderer.invoke('downloads:get'),
  addDownload: (options: CreateDownloadInput) => ipcRenderer.invoke('downloads:add', options),
  pauseDownload: (id: string) => ipcRenderer.invoke('downloads:pause', id),
  resumeDownload: (id: string) => ipcRenderer.invoke('downloads:resume', id),
  cancelDownload: (id: string) => ipcRenderer.invoke('downloads:cancel', id),
  retryDownload: (id: string) => ipcRenderer.invoke('downloads:retry', id),
  pauseAllDownloads: () => ipcRenderer.invoke('downloads:pauseAll'),
  resumeAllDownloads: () => ipcRenderer.invoke('downloads:resumeAll'),
  getDownloadStats: () => ipcRenderer.invoke('downloads:stats'),
  subscribeToDownloadUpdates: (callback: (payload: DownloadUpdatePayload) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: DownloadUpdatePayload) => {
      callback(payload);
    };
    ipcRenderer.on('downloads:state', handler);
    return () => {
      ipcRenderer.removeListener('downloads:state', handler);
    };
  },

  // Compatibility & additional helpers
  createDownload: (input: CreateDownloadInput) => ipcRenderer.invoke('downloads:add', input),
  listDownloads: () => ipcRenderer.invoke('downloads:get'),
  deleteDownload: (id: string, deleteFile = false) =>
    ipcRenderer.invoke('downloads:delete', id, deleteFile),
  removeDownloadRecord: (id: string, deleteFile = false) =>
    ipcRenderer.invoke('downloads:delete', id, deleteFile),
  bulkDeleteDownloads: (ids: string[]) => ipcRenderer.invoke('downloads:bulkDelete', ids),
  bulkCancelDownloads: (ids: string[]) => ipcRenderer.invoke('downloads:bulkCancel', ids),
  clearCompletedDownloads: () => ipcRenderer.invoke('downloads:clearCompleted'),
  clearFailedDownloads: () => ipcRenderer.invoke('downloads:clearFailed'),
  clearDownloadHistory: () => ipcRenderer.invoke('downloads:clearHistory'),
  openDownloadedFile: (id: string) => ipcRenderer.invoke('downloads:openFile', id),
  revealInFolder: (id: string) => ipcRenderer.invoke('downloads:revealInFolder', id),

  getQueueState: () => ipcRenderer.invoke('queue:getState'),
  pauseQueue: () => ipcRenderer.invoke('queue:pause'),
  resumeQueue: () => ipcRenderer.invoke('queue:resume'),
  reorderQueue: (orderedIds: string[]) => ipcRenderer.invoke('queue:reorder', orderedIds),
  setQueuePriority: (id: string, priority: number) =>
    ipcRenderer.invoke('queue:setPriority', id, priority),

  getProfile: () => ipcRenderer.invoke('profile:get'),
  saveProfile: (profile: Partial<Pick<LocalProfile, 'displayName' | 'avatarSeed' | 'avatar'>>) =>
    ipcRenderer.invoke('profile:save', profile),

  previewMagnetUri: (magnetUri: string) => ipcRenderer.invoke('torrent:previewMagnet', magnetUri),
  openTorrentFileDialog: () => ipcRenderer.invoke('torrent:openFileDialog'),
  addTorrentDownload: (input: CreateTorrentInput) => ipcRenderer.invoke('torrent:add', input),
  getTorrentDetails: (id: string) => ipcRenderer.invoke('torrent:getDetails', id),
  updateTorrentOptions: (id: string, options: UpdateTorrentOptionsInput) =>
    ipcRenderer.invoke('torrent:updateOptions', id, options),

  onDownloadsUpdated: (
    callback: (downloads: DownloadRecord[], stats: DownloadStats) => void
  ) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      downloads: DownloadRecord[],
      stats: DownloadStats
    ) => {
      callback(downloads, stats);
    };
    ipcRenderer.on('downloads:updated', handler);
    return () => {
      ipcRenderer.removeListener('downloads:updated', handler);
    };
  },
  onDownloadEvent: (callback: (event: DownloadLifecycleEvent) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: DownloadLifecycleEvent) => {
      callback(payload);
    };
    ipcRenderer.on('downloads:event', handler);
    return () => {
      ipcRenderer.removeListener('downloads:event', handler);
    };
  },

  // Embedded Browser API (Phase 03C)
  getBrowserState: () => ipcRenderer.invoke('browser:getState'),
  createBrowserTab: (initialUrl?: string) => ipcRenderer.invoke('browser:createTab', initialUrl),
  switchBrowserTab: (tabId: string) => ipcRenderer.invoke('browser:switchTab', tabId),
  closeBrowserTab: (tabId: string) => ipcRenderer.invoke('browser:closeTab', tabId),
  navigateBrowser: (tabId: string, urlOrQuery: string) =>
    ipcRenderer.invoke('browser:navigate', tabId, urlOrQuery),
  browserGoBack: (tabId: string) => ipcRenderer.invoke('browser:goBack', tabId),
  browserGoForward: (tabId: string) => ipcRenderer.invoke('browser:goForward', tabId),
  browserReload: (tabId: string) => ipcRenderer.invoke('browser:reload', tabId),
  browserStop: (tabId: string) => ipcRenderer.invoke('browser:stop', tabId),
  setBrowserBounds: (bounds: BrowserBounds) => ipcRenderer.invoke('browser:setBounds', bounds),
  setBrowserVisible: (visible: boolean) => ipcRenderer.invoke('browser:setVisible', visible),
  listBrowserBookmarks: () => ipcRenderer.invoke('browser:bookmarks:list'),
  addBrowserBookmark: (input: { url: string; title: string; favicon?: string | null }) =>
    ipcRenderer.invoke('browser:bookmarks:add', input),
  removeBrowserBookmark: (idOrUrl: string) =>
    ipcRenderer.invoke('browser:bookmarks:remove', idOrUrl),
  listBrowserHistory: (limit?: number) => ipcRenderer.invoke('browser:history:list', limit),
  clearBrowserHistory: () => ipcRenderer.invoke('browser:history:clear'),

  onBrowserStateUpdated: (callback: (snapshot: BrowserStateSnapshot) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: BrowserStateSnapshot) => {
      callback(snapshot);
    };
    ipcRenderer.on('browser:stateUpdated', handler);
    return () => {
      ipcRenderer.removeListener('browser:stateUpdated', handler);
    };
  },

  onBrowserDownloadIntercepted: (callback: (notice: BrowserDownloadNotice) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, notice: BrowserDownloadNotice) => {
      callback(notice);
    };
    ipcRenderer.on('browser:downloadIntercepted', handler);
    return () => {
      ipcRenderer.removeListener('browser:downloadIntercepted', handler);
    };
  },

  // Phase 03D Scheduler, Bandwidth & Tray API
  updateDownloadLimits: (id: string, limits: UpdateDownloadLimitsInput) =>
    ipcRenderer.invoke('downloads:updateLimits', id, limits),
  listSchedules: () => ipcRenderer.invoke('scheduler:list'),
  createSchedule: (input: CreateScheduleInput) => ipcRenderer.invoke('scheduler:create', input),
  updateSchedule: (id: string, input: UpdateScheduleInput) =>
    ipcRenderer.invoke('scheduler:update', id, input),
  cancelSchedule: (id: string) => ipcRenderer.invoke('scheduler:cancel', id),
  listBandwidthProfiles: () => ipcRenderer.invoke('bandwidth:list'),
  createBandwidthProfile: (input: CreateBandwidthProfileInput) =>
    ipcRenderer.invoke('bandwidth:create', input),
  updateBandwidthProfile: (id: string, input: UpdateBandwidthProfileInput) =>
    ipcRenderer.invoke('bandwidth:update', id, input),
  deleteBandwidthProfile: (id: string) => ipcRenderer.invoke('bandwidth:delete', id),
  activateBandwidthProfile: (id: string) => ipcRenderer.invoke('bandwidth:activate', id),
  getTrayStatus: () => ipcRenderer.invoke('tray:getStatus'),
  onSchedulesUpdated: (callback: (schedules: ScheduledDownloadRecord[]) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, schedules: ScheduledDownloadRecord[]) => {
      callback(schedules);
    };
    ipcRenderer.on('scheduler:updated', handler);
    return () => {
      ipcRenderer.removeListener('scheduler:updated', handler);
    };
  },
  onBandwidthUpdated: (callback: (snapshot: BandwidthStateSnapshot) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: BandwidthStateSnapshot) => {
      callback(snapshot);
    };
    ipcRenderer.on('bandwidth:updated', handler);
    return () => {
      ipcRenderer.removeListener('bandwidth:updated', handler);
    };
  },
  onNavigateSection: (callback: (section: string) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, section: string) => {
      callback(section);
    };
    ipcRenderer.on('app:navigate', handler);
    return () => {
      ipcRenderer.removeListener('app:navigate', handler);
    };
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);
