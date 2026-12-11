export type {
  AppSettings,
  BulkActionResult,
  CategoryRecord,
  CreateDownloadInput,
  CreateTorrentInput,
  DownloadLifecycleEvent,
  DownloadRecord,
  DownloadSourceType,
  DownloadStats,
  DownloadStatus,
  DownloadUpdatePayload,
  EngineStatus,
  MediaCategory,
  QueueState,
  TorrentDetails,
  TorrentFileItem,
  TorrentPeerInfo,
  TorrentPreviewMetadata,
  UpdateDownloadLimitsInput,
  UpdateTorrentOptionsInput,
} from '../../types/ipc';

export interface Aria2FileInfo {
  index: string;
  path: string;
  length: string;
  completedLength: string;
  selected: string;
  uris?: { uri: string; status: string }[];
}

export interface Aria2BitTorrentInfo {
  announceList?: string[][];
  comment?: string;
  creationDate?: number;
  mode?: 'single' | 'multi';
  info?: {
    name?: string;
  };
}

export interface Aria2TaskStatus {
  gid: string;
  status: 'active' | 'waiting' | 'paused' | 'error' | 'complete' | 'removed';
  totalLength: string;
  completedLength: string;
  uploadLength: string;
  downloadSpeed: string;
  uploadSpeed: string;
  dir: string;
  files?: Aria2FileInfo[];
  followedBy?: string[];
  following?: string;
  belongsTo?: string;
  infoHash?: string;
  numSeeders?: string;
  seeder?: string;
  connections?: string;
  bittorrent?: Aria2BitTorrentInfo;
  errorCode?: string;
  errorMessage?: string;
}

export interface Aria2PeerInfo {
  peerId: string;
  ip: string;
  port: string;
  bitfield?: string;
  amChoking?: string;
  peerChoking?: string;
  downloadSpeed?: string;
  uploadSpeed?: string;
  seeder?: string;
}

export interface Aria2ServerGroup {
  index: string;
  servers: { uri: string; currentUri: string; downloadSpeed: string }[];
}

export interface Aria2GlobalStat {
  downloadSpeed: string;
  uploadSpeed: string;
  numActive: string;
  numWaiting: string;
  numStopped: string;
  numStoppedTotal: string;
}

export interface Aria2VersionInfo {
  version: string;
  enabledFeatures: string[];
}

export interface Aria2ManagerOptions {
  binaryPath?: string;
  port?: number;
  secret?: string;
  downloadDir: string;
  maxConcurrentDownloads?: number;
  maxOverallDownloadLimitKbps?: number;
  maxOverallUploadLimitKbps?: number;
  autoRestartOnCrash?: boolean;
  startupTimeoutMs?: number;
}

export interface BinaryResolutionResult {
  found: boolean;
  binaryPath: string | null;
  source: 'configured' | 'bundled' | 'system' | 'path' | 'missing';
  diagnosticMessage: string;
}

export interface Aria2RpcClientInterface {
  getVersion(): Promise<Aria2VersionInfo>;
  getGlobalStat(): Promise<Aria2GlobalStat>;
  addUri(uris: string[], options?: Record<string, string>): Promise<string>;
  addTorrent(
    torrentBase64: string,
    uris?: string[],
    options?: Record<string, string>
  ): Promise<string>;
  pause(gid: string): Promise<string>;
  forcePause(gid: string): Promise<string>;
  pauseAll(): Promise<string>;
  forcePauseAll(): Promise<string>;
  unpause(gid: string): Promise<string>;
  unpauseAll(): Promise<string>;
  remove(gid: string): Promise<string>;
  forceRemove(gid: string): Promise<string>;
  removeDownloadResult(gid: string): Promise<string>;
  tellStatus(gid: string, keys?: string[]): Promise<Aria2TaskStatus>;
  tellActive(keys?: string[]): Promise<Aria2TaskStatus[]>;
  tellWaiting(offset?: number, num?: number, keys?: string[]): Promise<Aria2TaskStatus[]>;
  tellStopped(offset?: number, num?: number, keys?: string[]): Promise<Aria2TaskStatus[]>;
  getFiles(gid: string): Promise<Aria2FileInfo[]>;
  getPeers(gid: string): Promise<Aria2PeerInfo[]>;
  getServers(gid: string): Promise<Aria2ServerGroup[]>;
  changeOption(gid: string, options: Record<string, string>): Promise<string>;
  changeGlobalOption(options: Record<string, string>): Promise<string>;
  getOption(gid: string): Promise<Record<string, string>>;
  shutdown(): Promise<string>;
  forceShutdown(): Promise<string>;
}
