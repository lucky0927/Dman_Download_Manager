export type DownloadStatus =
  | 'waiting'
  | 'queued'
  | 'active'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'removed';

export type MediaCategory =
  | 'videos'
  | 'audio'
  | 'images'
  | 'documents'
  | 'software'
  | 'games'
  | 'archives'
  | 'other';

export interface SystemInfo {
  platform: 'linux' | 'win32' | 'darwin';
  arch: string;
  version: string;
  hostname: string;
}

export interface StorageInfo {
  downloadDir: string;
  freeSpaceBytes: number;
  totalSpaceBytes: number;
}

export type BrowserSearchEngine = 'duckduckgo' | 'brave' | 'google';

export interface AppSettings {
  theme: 'dark' | 'light' | 'system';
  language: 'en' | 'si';
  downloadDir: string;
  maxConcurrentDownloads: number;
  maxDownloadSpeedKbps: number;
  maxUploadSpeedKbps?: number;
  activeBandwidthProfileId?: string;
  autoStartDownloads: boolean;
  notifyOnComplete: boolean;
  notifyOnFail: boolean;
  minimizeToTray: boolean;
  closeToTrayConfirmed?: boolean;
  aria2BinaryPath?: string;
  browserHomePage?: string;
  browserSearchEngine?: BrowserSearchEngine;
}

export interface EngineStatus {
  connected: boolean;
  version: string;
  downloadSpeedBytes: number;
  uploadSpeedBytes: number;
  activeDownloads: number;
  queuedDownloads: number;
  stoppedDownloads: number;
  ftpSupported?: boolean;
  lastError?: string | null;
}

export interface CategoryRecord {
  id: MediaCategory;
  name: string;
  icon: string;
  extensions: string[];
  createdAt: string;
}

export type DownloadSourceType = 'http' | 'magnet' | 'torrent';

export interface TorrentFileItem {
  index: number;
  path: string;
  length: number;
  completedLength?: number;
  selected?: boolean;
}

export interface TorrentPeerInfo {
  peerId: string;
  ip: string;
  port: number;
  bitfield?: string;
  amChoking: boolean;
  peerChoking: boolean;
  downloadSpeed: number;
  uploadSpeed: number;
  seeder: boolean;
}

export interface TorrentPreviewMetadata {
  sourceType: 'magnet' | 'torrent';
  torrentToken?: string;
  magnetUri?: string;
  name: string;
  infoHash: string;
  totalSizeBytes: number;
  files: TorrentFileItem[];
  trackers: string[];
  isPrivate?: boolean;
}

export interface CreateTorrentInput {
  sourceType: 'magnet' | 'torrent';
  magnetUri?: string;
  torrentToken?: string;
  destination?: string;
  maxSpeedLimitKbps?: number;
  maxUploadLimitKbps?: number;
  seedRatio?: number;
  seedTimeMinutes?: number;
  selectedFileIndices?: number[];
  startImmediately?: boolean;
  priority?: number;
}

export interface UpdateTorrentOptionsInput {
  maxSpeedLimitKbps?: number;
  maxUploadLimitKbps?: number;
  seedRatio?: number;
  seedTimeMinutes?: number;
}

export interface TorrentDetails {
  downloadId: string;
  files: TorrentFileItem[];
  peers: TorrentPeerInfo[];
  serversCount: number;
}

export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BrowserTabState {
  id: string;
  title: string;
  url: string;
  favicon: string | null;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
  crashed: boolean;
}

export interface BrowserStateSnapshot {
  tabs: BrowserTabState[];
  activeTabId: string | null;
  visible: boolean;
}

export interface BrowserBookmark {
  id: string;
  title: string;
  url: string;
  favicon: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BrowserHistoryEntry {
  id: string;
  title: string;
  url: string;
  favicon: string | null;
  visitCount: number;
  visitedAt: string;
}

export interface BrowserDownloadNotice {
  status: 'started' | 'saved' | 'duplicate' | 'unsupported' | 'error';
  fileName: string;
  url: string;
  message: string;
}

export interface DownloadRecord {
  id: string;
  gid: string | null;
  url: string;
  name: string;
  fileName: string;
  destination: string;
  filePath: string | null;
  category: MediaCategory;
  categoryId: MediaCategory;
  status: DownloadStatus;
  totalSizeBytes: number;
  totalLength: number;
  downloadedSizeBytes: number;
  completedLength: number;
  speedBytesPerSec: number;
  downloadSpeed: number;
  uploadSpeed: number;
  etaSeconds: number;
  progressPercent: number;
  maxConnections: number;
  maxSpeedLimitKbps: number;
  maxRetries: number;
  sourceType?: DownloadSourceType;
  infoHash?: string | null;
  torrentData?: string | null;
  selectedFiles?: number[] | null;
  peersCount?: number;
  seedersCount?: number;
  isSeeding?: boolean;
  maxUploadLimitKbps?: number;
  seedRatio?: number;
  seedTimeMinutes?: number;
  errorCode?: string | null;
  errorMessage?: string | null;
  queuePosition?: number | null;
  priority?: number;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  updatedAt: string;
}

export interface CreateDownloadInput {
  url: string;
  destination?: string;
  filename?: string;
  category?: MediaCategory;
  maxConnections?: number;
  maxSpeedLimitKbps?: number;
  maxRetries?: number;
  priority?: number;
  startImmediately?: boolean;
}

export interface DownloadStats {
  activeCount: number;
  waitingCount: number;
  queuedCount: number;
  pausedCount: number;
  completedCount: number;
  failedCount: number;
  removedCount: number;
  totalDownloadedBytes: number;
  downloadSpeedBytes: number;
  uploadSpeedBytes: number;
}

export interface QueueState {
  paused: boolean;
  maxConcurrentDownloads: number;
  items: DownloadRecord[];
}

export interface BulkActionResult {
  success: boolean;
  affectedCount: number;
  error?: string;
}

export interface LocalProfile {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  avatarSeed: string;
  joinedDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface DownloadLifecycleEvent {
  type: 'completed' | 'failed';
  download: DownloadRecord;
}

export interface UpdateDownloadLimitsInput {
  maxSpeedLimitKbps?: number;
  maxUploadLimitKbps?: number;
  maxConnections?: number;
}

export type ScheduledDownloadStatus =
  | 'scheduled'
  | 'starting'
  | 'downloading'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ScheduleSourceType = 'http' | 'magnet';

export interface ScheduledDownloadRecord {
  id: string;
  name: string;
  sourceType: ScheduleSourceType;
  url: string;
  filename?: string | null;
  destination: string;
  categoryId?: MediaCategory | null;
  maxConnections: number;
  maxSpeedLimitKbps: number;
  maxUploadLimitKbps: number;
  maxRetries: number;
  scheduledAt: string;
  status: ScheduledDownloadStatus;
  downloadId?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleInput {
  url: string;
  name?: string;
  filename?: string;
  destination?: string;
  category?: MediaCategory;
  maxConnections?: number;
  maxSpeedLimitKbps?: number;
  maxUploadLimitKbps?: number;
  maxRetries?: number;
  scheduledAt: string;
}

export interface UpdateScheduleInput {
  name?: string;
  filename?: string;
  destination?: string;
  maxConnections?: number;
  maxSpeedLimitKbps?: number;
  maxUploadLimitKbps?: number;
  scheduledAt?: string;
}

export interface BandwidthProfile {
  id: string;
  name: string;
  isBuiltin: boolean;
  maxDownloadKbps: number;
  maxUploadKbps: number;
  maxConnections: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBandwidthProfileInput {
  name: string;
  maxDownloadKbps: number;
  maxUploadKbps: number;
  maxConnections?: number;
}

export interface UpdateBandwidthProfileInput {
  name?: string;
  maxDownloadKbps?: number;
  maxUploadKbps?: number;
  maxConnections?: number;
}

export interface BandwidthStateSnapshot {
  profiles: BandwidthProfile[];
  activeProfileId: string;
  maxDownloadSpeedKbps: number;
  maxUploadSpeedKbps: number;
}

export interface TrayStatusInfo {
  supported: boolean;
  active: boolean;
  minimizeToTray: boolean;
  closeToTrayConfirmed: boolean;
  error?: string | null;
}

export interface DownloadUpdatePayload {
  downloads: DownloadRecord[];
  stats: DownloadStats;
  queue: QueueState;
  engineStatus: EngineStatus;
}

export interface ElectronAPI {
  platform: 'linux' | 'win32' | 'darwin';
  versions: {
    node: string;
    chrome: string;
    electron: string;
    app: string;
  };
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  openExternal: (url: string) => Promise<void>;
  getSystemInfo: () => Promise<SystemInfo>;
  getStorageInfo: () => Promise<StorageInfo>;
  selectDirectory: () => Promise<string | null>;
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: Partial<AppSettings>) => Promise<boolean>;
  getEngineStatus: () => Promise<EngineStatus>;
  onEngineStatusChange: (callback: (status: EngineStatus) => void) => () => void;

  // Canonical Phase 02 IPC methods
  getDownloads: () => Promise<DownloadRecord[]>;
  addDownload: (options: CreateDownloadInput) => Promise<DownloadRecord>;
  pauseDownload: (id: string) => Promise<DownloadRecord | null>;
  resumeDownload: (id: string) => Promise<DownloadRecord | null>;
  cancelDownload: (id: string) => Promise<DownloadRecord | null>;
  retryDownload: (id: string) => Promise<DownloadRecord | null>;
  pauseAllDownloads: () => Promise<DownloadRecord[]>;
  resumeAllDownloads: () => Promise<DownloadRecord[]>;
  getDownloadStats: () => Promise<DownloadStats>;
  subscribeToDownloadUpdates: (
    callback: (payload: DownloadUpdatePayload) => void
  ) => () => void;

  // Additional lifecycle, queue, file & profile helpers
  createDownload: (input: CreateDownloadInput) => Promise<DownloadRecord>;
  listDownloads: () => Promise<DownloadRecord[]>;
  deleteDownload: (id: string, deleteFile?: boolean) => Promise<boolean>;
  removeDownloadRecord: (id: string, deleteFile?: boolean) => Promise<boolean>;
  bulkDeleteDownloads: (ids: string[]) => Promise<BulkActionResult>;
  bulkCancelDownloads: (ids: string[]) => Promise<BulkActionResult>;
  clearCompletedDownloads: () => Promise<BulkActionResult>;
  clearFailedDownloads: () => Promise<BulkActionResult>;
  clearDownloadHistory: () => Promise<number>;
  openDownloadedFile: (id: string) => Promise<boolean>;
  revealInFolder: (id: string) => Promise<boolean>;
  getQueueState: () => Promise<QueueState>;
  pauseQueue: () => Promise<QueueState>;
  resumeQueue: () => Promise<QueueState>;
  reorderQueue: (orderedIds: string[]) => Promise<QueueState>;
  setQueuePriority: (id: string, priority: number) => Promise<QueueState>;
  getProfile: () => Promise<LocalProfile>;
  saveProfile: (profile: Partial<Pick<LocalProfile, 'displayName' | 'avatarSeed' | 'avatar'>>) => Promise<LocalProfile>;

  // Phase 03B Torrent IPC methods
  previewMagnetUri: (magnetUri: string) => Promise<TorrentPreviewMetadata>;
  openTorrentFileDialog: () => Promise<TorrentPreviewMetadata | null>;
  addTorrentDownload: (input: CreateTorrentInput) => Promise<DownloadRecord>;
  getTorrentDetails: (id: string) => Promise<TorrentDetails>;
  updateTorrentOptions: (id: string, options: UpdateTorrentOptionsInput) => Promise<DownloadRecord | null>;

  // Phase 03C Embedded Browser IPC methods
  getBrowserState: () => Promise<BrowserStateSnapshot>;
  createBrowserTab: (initialUrl?: string) => Promise<BrowserStateSnapshot>;
  switchBrowserTab: (tabId: string) => Promise<BrowserStateSnapshot>;
  closeBrowserTab: (tabId: string) => Promise<BrowserStateSnapshot>;
  navigateBrowser: (tabId: string, input: string) => Promise<BrowserStateSnapshot>;
  browserGoBack: (tabId: string) => Promise<BrowserStateSnapshot>;
  browserGoForward: (tabId: string) => Promise<BrowserStateSnapshot>;
  browserReload: (tabId: string) => Promise<BrowserStateSnapshot>;
  browserStop: (tabId: string) => Promise<BrowserStateSnapshot>;
  setBrowserBounds: (bounds: BrowserBounds) => Promise<void>;
  setBrowserVisible: (visible: boolean) => Promise<void>;
  listBrowserBookmarks: () => Promise<BrowserBookmark[]>;
  addBrowserBookmark: (input: {
    title: string;
    url: string;
    favicon?: string | null;
  }) => Promise<BrowserBookmark>;
  removeBrowserBookmark: (idOrUrl: string) => Promise<boolean>;
  listBrowserHistory: (limit?: number) => Promise<BrowserHistoryEntry[]>;
  clearBrowserHistory: () => Promise<number>;
  onBrowserStateUpdated: (callback: (state: BrowserStateSnapshot) => void) => () => void;
  onBrowserDownloadIntercepted: (
    callback: (notice: BrowserDownloadNotice) => void
  ) => () => void;

  onDownloadsUpdated: (callback: (downloads: DownloadRecord[], stats: DownloadStats) => void) => () => void;
  onDownloadEvent: (callback: (event: DownloadLifecycleEvent) => void) => () => void;

  // Phase 03D Scheduler, Bandwidth & Tray IPC methods
  updateDownloadLimits: (id: string, limits: UpdateDownloadLimitsInput) => Promise<DownloadRecord | null>;
  listSchedules: () => Promise<ScheduledDownloadRecord[]>;
  createSchedule: (input: CreateScheduleInput) => Promise<ScheduledDownloadRecord>;
  updateSchedule: (id: string, input: UpdateScheduleInput) => Promise<ScheduledDownloadRecord | null>;
  cancelSchedule: (id: string) => Promise<ScheduledDownloadRecord | null>;
  listBandwidthProfiles: () => Promise<BandwidthStateSnapshot>;
  createBandwidthProfile: (input: CreateBandwidthProfileInput) => Promise<BandwidthStateSnapshot>;
  updateBandwidthProfile: (id: string, input: UpdateBandwidthProfileInput) => Promise<BandwidthStateSnapshot>;
  deleteBandwidthProfile: (id: string) => Promise<BandwidthStateSnapshot>;
  activateBandwidthProfile: (id: string) => Promise<BandwidthStateSnapshot>;
  getTrayStatus: () => Promise<TrayStatusInfo>;
  onSchedulesUpdated: (callback: (schedules: ScheduledDownloadRecord[]) => void) => () => void;
  onBandwidthUpdated: (callback: (snapshot: BandwidthStateSnapshot) => void) => () => void;
  onNavigateSection: (callback: (section: string) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
