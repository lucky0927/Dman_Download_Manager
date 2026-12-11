export type {
  DownloadStatus,
  DownloadSourceType,
  MediaCategory,
  DownloadRecord,
  DownloadRecord as DownloadItem,
  CreateDownloadInput,
  CreateTorrentInput,
  TorrentPreviewMetadata,
  TorrentFileItem,
  TorrentPeerInfo,
  TorrentDetails,
  UpdateTorrentOptionsInput,
  DownloadStats,
  LocalProfile,
  BrowserSearchEngine,
  BrowserBounds,
  BrowserTabState,
  BrowserStateSnapshot,
  BrowserBookmark,
  BrowserHistoryEntry,
  BrowserDownloadNotice,
  UpdateDownloadLimitsInput,
  ScheduledDownloadStatus,
  ScheduleSourceType,
  ScheduledDownloadRecord,
  CreateScheduleInput,
  UpdateScheduleInput,
  BandwidthProfile,
  CreateBandwidthProfileInput,
  UpdateBandwidthProfileInput,
  BandwidthStateSnapshot,
  TrayStatusInfo,
} from '../../electron/types/ipc';

export type NavSection =
  | 'dashboard'
  | 'new-download'
  | 'library'
  | 'scheduler'
  | 'browser'
  | 'search'
  | 'torrents'
  | 'games'
  | 'software'
  | 'help'
  | 'account'
  | 'supported-sites'
  | 'settings';

export interface LocalUserProfile {
  username: string;
  displayName: string;
  avatarSeed: string;
  joinedDate: string;
  totalDownloadedBytes: number;
  completedCount: number;
}
