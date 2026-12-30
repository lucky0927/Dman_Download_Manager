import path from 'node:path';
import { DatabaseService, inferCategoryFromFilename } from '../database';
import type { Aria2Manager } from './aria2-manager';
import type {
  Aria2TaskStatus,
  DownloadLifecycleEvent,
  DownloadRecord,
  DownloadStatus,
} from './download-types';

const ARIA2_ERROR_MESSAGES: Record<string, string> = {
  '1': 'Unknown error occurred during download.',
  '2': 'Connection timed out while contacting remote server.',
  '3': 'Resource was not found on remote server (404).',
  '4': 'Maximum number of resource-not-found responses reached.',
  '5': 'Download aborted because speed fell below minimum threshold.',
  '6': 'Network problem interrupted the transfer.',
  '7': 'Unfinished downloads remained at exit.',
  '8': 'Remote server does not support resume when required.',
  '9': 'Not enough disk space available for destination file.',
  '10': 'Piece length mismatch against control file.',
  '11': 'aria2 was already downloading the same file.',
  '13': 'Destination file already exists.',
  '14': 'Failed to rename temporary download file.',
  '15': 'Could not open existing file.',
  '16': 'Could not create new file or truncate existing file (check permissions).',
  '17': 'File I/O error occurred while writing to disk.',
  '18': 'Could not create destination directory (check permissions).',
  '19': 'DNS name resolution failed.',
  '22': 'HTTP response header was malformed or server returned an error status.',
  '23': 'Too many HTTP redirects.',
  '24': 'HTTP authorization failed (401/403).',
  '28': 'Option processing error.',
  '29': 'Remote server could not handle the request (503/busy).',
};

export function mapAria2Status(status: Aria2TaskStatus['status']): DownloadStatus {
  switch (status) {
    case 'active':
      return 'active';
    case 'waiting':
      return 'waiting';
    case 'paused':
      return 'paused';
    case 'complete':
      return 'completed';
    case 'error':
      return 'failed';
    case 'removed':
      return 'removed';
    default:
      return 'paused';
  }
}

export function formatAria2Error(errorCode?: string, rawMessage?: string): string {
  const code = errorCode?.trim();
  const mapped = code ? ARIA2_ERROR_MESSAGES[code] : undefined;
  if (rawMessage && rawMessage.trim().length > 0) {
    return mapped ? `${mapped} (${rawMessage.trim()})` : rawMessage.trim();
  }
  return mapped || `Download failed (aria2 error code ${code || 'unknown'})`;
}

export interface TorrentDiagnosticLogEntry {
  timestamp: string;
  downloadId: string;
  gid: string;
  infoHash: string | null;
  aria2Status: string;
  isMetadataPhase: boolean;
  peersCount: number;
  seedersCount: number;
  downloadSpeed: number;
  metadataTotalBytes: number;
  metadataCompletedBytes: number;
  totalLength: number;
  completedLength: number;
  followedBy?: string[];
  errorCode: string | null;
  errorMessage: string | null;
  event: string;
}

const MAX_DIAGNOSTIC_ENTRIES = 100;

function stripMetadataPrefix(name: string): string {
  return name.replace(/^\[METADATA\]/, '').trim() || 'Magnet Torrent';
}

function isAria2MetadataTask(status: Aria2TaskStatus, item: DownloadRecord): boolean {
  const primaryPath =
    Array.isArray(status.files) && status.files[0]?.path ? status.files[0].path.trim() : '';
  const hasBtInfo = Boolean(status.bittorrent?.info?.name);
  if (primaryPath.startsWith('[METADATA]')) return true;
  if (Array.isArray(status.followedBy) && status.followedBy.length > 0) return true;
  return (
    item.sourceType === 'magnet' &&
    !hasBtInfo &&
    (!primaryPath || !path.isAbsolute(primaryPath)) &&
    status.status !== 'error' &&
    status.status !== 'removed'
  );
}

export interface DownloadMonitorCallbacks {
  onFileObserved?: (id: string, filePath: string) => void;
  onStateChanged: () => void;
  onDownloadEvent: (event: DownloadLifecycleEvent) => void;
  onTaskTerminated: () => Promise<void>;
}

export class DownloadMonitor {
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private isPolling = false;
  private stopped = true;
  private readonly pendingSyncs = new Set<Promise<boolean>>();
  private globalDownloadSpeed = 0;
  private globalUploadSpeed = 0;
  private lastPersistAt = new Map<string, number>();
  private lastDiagAt = new Map<string, number>();
  private lastDiagSignature = new Map<string, string>();
  private diagnostics: TorrentDiagnosticLogEntry[] = [];

  constructor(
    private readonly db: DatabaseService,
    private readonly aria2: Aria2Manager,
    private readonly callbacks: DownloadMonitorCallbacks
  ) {}

  getTorrentDiagnostics(): TorrentDiagnosticLogEntry[] {
    return [...this.diagnostics];
  }

  private recordTorrentDiagnostic(
    entry: TorrentDiagnosticLogEntry,
    force = false
  ): void {
    const signature = `${entry.gid}|${entry.aria2Status}|${entry.isMetadataPhase}|${entry.peersCount}|${entry.seedersCount}|${entry.totalLength}|${entry.metadataTotalBytes}|${entry.metadataCompletedBytes}|${entry.errorCode ?? ''}|${entry.event}`;
    const prevSig = this.lastDiagSignature.get(entry.downloadId);
    const prevAt = this.lastDiagAt.get(entry.downloadId) ?? 0;
    const nowMs = Date.now();

    if (!force && prevSig === signature && nowMs - prevAt < 15000) {
      return;
    }

    this.lastDiagSignature.set(entry.downloadId, signature);
    this.lastDiagAt.set(entry.downloadId, nowMs);
    this.diagnostics.push(entry);
    if (this.diagnostics.length > MAX_DIAGNOSTIC_ENTRIES) {
      this.diagnostics.shift();
    }

    if (!process.env.VITEST) {
      console.info('[TorrentDiag]', JSON.stringify(entry));
    }
  }

  getGlobalDownloadSpeed(): number {
    return this.globalDownloadSpeed;
  }

  getGlobalUploadSpeed(): number {
    return this.globalUploadSpeed;
  }

  start(initialDelayMs = 800): void {
    this.stopped = false;
    this.scheduleNextPoll(initialDelayMs);
  }

  stop(): void {
    this.stopped = true;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.lastPersistAt.clear();
  }

  scheduleNextPoll(delayMs: number): void {
    if (this.stopped) return;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
    }
    this.pollTimer = setTimeout(() => {
      void this.pollTick();
    }, delayMs);
    this.pollTimer.unref?.();
  }

  private async pollTick(): Promise<void> {
    if (this.stopped || this.isPolling) return;
    this.isPolling = true;

    let hasRunningTasks = false;
    try {
      if (!this.aria2.isConnected()) {
        if (this.globalDownloadSpeed !== 0 || this.globalUploadSpeed !== 0) {
          this.globalDownloadSpeed = 0;
          this.globalUploadSpeed = 0;
          this.callbacks.onStateChanged();
        }
      } else {
        const changed = await this.syncOnce();
        const running = this.db.listDownloadsByStatus(['active', 'waiting']);
        hasRunningTasks = running.length > 0;
        if (changed) {
          this.callbacks.onStateChanged();
        }
      }
    } catch {
      // Keep monitor loop resilient against transient errors
    } finally {
      this.isPolling = false;
      this.scheduleNextPoll(hasRunningTasks ? 450 : 2500);
    }
  }

  syncOnce(): Promise<boolean> {
    const operation = this.performSync();
    this.pendingSyncs.add(operation);
    void operation.then(() => this.pendingSyncs.delete(operation), () => this.pendingSyncs.delete(operation));
    return operation;
  }

  async drain(): Promise<void> {
    await Promise.all([...this.pendingSyncs]);
  }

  private async performSync(): Promise<boolean> {
    if (!this.aria2.isConnected()) return false;

    const rpc = this.aria2.getRpcClient();
    let changed = false;

    try {
      const [globalStat, activeTasks, waitingTasks, stoppedTasks] = await Promise.all([
        rpc.getGlobalStat(),
        rpc.tellActive(),
        rpc.tellWaiting(0, 100),
        rpc.tellStopped(0, 100),
      ]);

      const dlSpeed = Number(globalStat.downloadSpeed || 0);
      const ulSpeed = Number(globalStat.uploadSpeed || 0);
      if (
        Number.isFinite(dlSpeed) &&
        Number.isFinite(ulSpeed) &&
        (dlSpeed !== this.globalDownloadSpeed || ulSpeed !== this.globalUploadSpeed)
      ) {
        this.globalDownloadSpeed = dlSpeed;
        this.globalUploadSpeed = ulSpeed;
        changed = true;
      }

      const byGid = new Map<string, Aria2TaskStatus>();
      for (const list of [activeTasks, waitingTasks, stoppedTasks]) {
        if (!Array.isArray(list)) continue;
        for (const t of list) {
          if (t && typeof t.gid === 'string') {
            byGid.set(t.gid, t);
          }
        }
      }

      const tracked = this.db.listDownloadsByStatus(['active', 'waiting']);
      const batchUpdates: Array<{
        id: string;
        patch: Partial<Omit<DownloadRecord, 'id' | 'createdAt'>>;
      }> = [];
      const emittedEvents: DownloadLifecycleEvent[] = [];
      const cleanupGids: string[] = [];
      let terminatedCount = 0;

      for (const item of tracked) {
        if (!item.gid) continue;

        let status = byGid.get(item.gid);
        if (!status) {
          try {
            status = await rpc.tellStatus(item.gid);
          } catch {
            continue;
          }
        }
        if (!status || typeof status.status !== 'string') continue;

        const isMetadataPhase = isAria2MetadataTask(status, item);
        const isTorrentTask =
          item.sourceType === 'magnet' ||
          item.sourceType === 'torrent' ||
          Boolean(status.infoHash || status.bittorrent?.info?.name);

        // Locate child BitTorrent GID when magnet metadata completes (via followedBy or matching infoHash/following)
        let followUpGid: string | null =
          Array.isArray(status.followedBy) && status.followedBy.length > 0
            ? status.followedBy[0]
            : null;
        if (!followUpGid && status.status === 'complete' && isMetadataPhase) {
          const sibling = [...byGid.values()].find(
            (candidate) =>
              candidate.gid !== item.gid &&
              (candidate.following === item.gid ||
                (Boolean(item.infoHash) &&
                  candidate.infoHash?.toLowerCase() === item.infoHash?.toLowerCase() &&
                  Boolean(candidate.bittorrent)))
          );
          if (sibling) {
            followUpGid = sibling.gid;
          }
        }

        // Handle magnet metadata -> actual BitTorrent task handoff (followedBy)
        if (status.status === 'complete' && followUpGid) {
          cleanupGids.push(item.gid);
          let nextStatus = byGid.get(followUpGid);
          if (!nextStatus) {
            try {
              nextStatus = await rpc.tellStatus(followUpGid);
            } catch {
              nextStatus = undefined;
            }
          }

          const cleanFallbackName = stripMetadataPrefix(item.fileName);
          const nextBtName = nextStatus?.bittorrent?.info?.name?.trim();
          const nextFiles = Array.isArray(nextStatus?.files) ? nextStatus.files : [];
          const nextPrimary = nextFiles[0];
          const nextTitle =
            nextBtName ||
            (nextPrimary?.path && !nextPrimary.path.startsWith('[METADATA]')
              ? path.basename(nextPrimary.path)
              : cleanFallbackName);
          const nextPath =
            nextFiles.length > 1 && nextBtName
              ? path.join(item.destination, nextBtName)
              : nextPrimary?.path &&
                nextPrimary.path.trim().length > 0 &&
                !nextPrimary.path.startsWith('[METADATA]')
              ? nextPrimary.path
              : path.join(item.destination, nextTitle);
          const nextHash = nextStatus?.infoHash || item.infoHash || null;
          const nextTotal =
            nextStatus && !isAria2MetadataTask(nextStatus, item)
              ? Math.max(0, Number(nextStatus.totalLength || 0) || 0)
              : 0;
          const nextCompleted =
            nextStatus && !isAria2MetadataTask(nextStatus, item)
              ? Math.max(0, Number(nextStatus.completedLength || 0) || 0)
              : 0;
          const nextSpeed = Math.max(0, Number(nextStatus?.downloadSpeed || 0) || 0);
          const nextUpload = Math.max(0, Number(nextStatus?.uploadSpeed || 0) || 0);
          const nextPeers = Math.max(0, Number(nextStatus?.connections || 0) || 0);
          const nextSeeders = Math.max(0, Number(nextStatus?.numSeeders || 0) || 0);
          const nextProgress =
            nextTotal > 0
              ? Math.min(100, Math.max(0, Number(((nextCompleted / nextTotal) * 100).toFixed(2))))
              : 0;
          const nextCategory =
            item.categoryId === 'other' && nextTitle !== cleanFallbackName
              ? inferCategoryFromFilename(nextTitle)
              : item.categoryId;

          this.recordTorrentDiagnostic(
            {
              timestamp: new Date().toISOString(),
              downloadId: item.id,
              gid: followUpGid,
              infoHash: nextHash,
              aria2Status: nextStatus?.status || 'active',
              isMetadataPhase: false,
              peersCount: nextPeers,
              seedersCount: nextSeeders,
              downloadSpeed: nextSpeed,
              metadataTotalBytes: Number(status.totalLength || 0) || 0,
              metadataCompletedBytes: Number(status.completedLength || 0) || 0,
              totalLength: nextTotal,
              completedLength: nextCompleted,
              followedBy: [followUpGid],
              errorCode: null,
              errorMessage: null,
              event: 'metadata_handoff',
            },
            true
          );

          batchUpdates.push({
            id: item.id,
            patch: {
              gid: followUpGid,
              name: nextTitle,
              fileName: nextTitle,
              filePath: nextPath,
              category: nextCategory,
              categoryId: nextCategory,
              infoHash: nextHash,
              totalLength: nextTotal,
              totalSizeBytes: nextTotal,
              completedLength: nextCompleted,
              downloadedSizeBytes: nextCompleted,
              downloadSpeed: nextSpeed,
              speedBytesPerSec: nextSpeed,
              uploadSpeed: nextUpload,
              peersCount: nextPeers,
              seedersCount: nextSeeders,
              progressPercent: nextProgress,
              status: nextStatus ? mapAria2Status(nextStatus.status) : 'active',
            },
          });
          changed = true;
          continue;
        }

        // Guard against marking an unresolved [METADATA] pseudo-task as completed before followedBy spawns
        if (status.status === 'complete' && isMetadataPhase) {
          this.recordTorrentDiagnostic({
            timestamp: new Date().toISOString(),
            downloadId: item.id,
            gid: item.gid,
            infoHash: status.infoHash || item.infoHash || null,
            aria2Status: status.status,
            isMetadataPhase: true,
            peersCount: Math.max(0, Number(status.connections || 0) || 0),
            seedersCount: Math.max(0, Number(status.numSeeders || 0) || 0),
            downloadSpeed: Math.max(0, Number(status.downloadSpeed || 0) || 0),
            metadataTotalBytes: Math.max(0, Number(status.totalLength || 0) || 0),
            metadataCompletedBytes: Math.max(0, Number(status.completedLength || 0) || 0),
            totalLength: 0,
            completedLength: 0,
            errorCode: null,
            errorMessage: null,
            event: 'metadata_complete_awaiting_followup',
          });
          continue;
        }

        const rawTotalLength = Math.max(0, Number(status.totalLength || 0) || 0);
        const rawCompletedLength = Math.max(0, Number(status.completedLength || 0) || 0);
        const totalLength = isMetadataPhase ? 0 : rawTotalLength;
        const completedLength = isMetadataPhase ? 0 : rawCompletedLength;
        const downloadSpeed = Math.max(0, Number(status.downloadSpeed || 0) || 0);
        const uploadSpeed = Math.max(0, Number(status.uploadSpeed || 0) || 0);
        const peersCount = Math.max(0, Number(status.connections || 0) || 0);
        const seedersCount = Math.max(0, Number(status.numSeeders || 0) || 0);
        const isSeeding =
          !isMetadataPhase &&
          status.status === 'active' &&
          isTorrentTask &&
          (status.seeder === 'true' || (totalLength > 0 && completedLength >= totalLength));

        const remaining = totalLength > completedLength ? totalLength - completedLength : 0;
        const etaSeconds =
          downloadSpeed > 0 && totalLength > 0 ? Math.ceil(remaining / downloadSpeed) : 0;
        const progressPercent =
          totalLength > 0
            ? Math.min(100, Math.max(0, Number(((completedLength / totalLength) * 100).toFixed(2))))
            : 0;

        const files = Array.isArray(status.files) ? status.files : [];
        const primaryFile = files.length > 0 ? files[0] : undefined;
        const btName = status.bittorrent?.info?.name?.trim();
        const detectedInfoHash = status.infoHash || item.infoHash || null;
        const cleanExistingName = stripMetadataPrefix(item.fileName);
        const detectedPath = isMetadataPhase
          ? path.join(item.destination, cleanExistingName)
          : isTorrentTask && files.length > 1 && btName
          ? path.join(item.destination, btName)
          : primaryFile?.path &&
            primaryFile.path.trim().length > 0 &&
            !primaryFile.path.trim().startsWith('[METADATA]')
          ? primaryFile.path
          : item.filePath;
        if (!isTorrentTask && primaryFile?.path && detectedPath) {
          this.callbacks.onFileObserved?.(item.id, detectedPath);
        }
        const detectedName = isMetadataPhase
          ? cleanExistingName
          : btName ||
            (detectedPath && path.basename(detectedPath) ? path.basename(detectedPath) : cleanExistingName);
        const detectedCategory =
          item.categoryId === 'other' && detectedName !== cleanExistingName
            ? inferCategoryFromFilename(detectedName)
            : item.categoryId;

        if (isTorrentTask) {
          this.recordTorrentDiagnostic({
            timestamp: new Date().toISOString(),
            downloadId: item.id,
            gid: item.gid,
            infoHash: detectedInfoHash,
            aria2Status: status.status,
            isMetadataPhase,
            peersCount,
            seedersCount,
            downloadSpeed,
            metadataTotalBytes: isMetadataPhase ? rawTotalLength : 0,
            metadataCompletedBytes: isMetadataPhase ? rawCompletedLength : 0,
            totalLength,
            completedLength,
            errorCode: status.errorCode ?? null,
            errorMessage: status.errorMessage ?? null,
            event: isMetadataPhase ? 'metadata_poll' : isSeeding ? 'seeding_poll' : 'download_poll',
          });
        }

        const mappedStatus = mapAria2Status(status.status);
        const nowIso = new Date().toISOString();

        if (mappedStatus === 'completed') {
          const finalSize = totalLength > 0 ? totalLength : completedLength;
          batchUpdates.push({
            id: item.id,
            patch: {
              name: detectedName,
              fileName: detectedName,
              filePath: detectedPath,
              category: detectedCategory,
              categoryId: detectedCategory,
              infoHash: detectedInfoHash,
              peersCount: 0,
              seedersCount: 0,
              isSeeding: false,
              status: 'completed',
              totalLength: finalSize,
              totalSizeBytes: finalSize,
              completedLength: finalSize,
              downloadedSizeBytes: finalSize,
              downloadSpeed: 0,
              speedBytesPerSec: 0,
              uploadSpeed: 0,
              etaSeconds: 0,
              progressPercent: 100,
              errorCode: null,
              errorMessage: null,
              completedAt: nowIso,
            },
          });
          this.db.dequeueDownload(item.id);
          this.lastPersistAt.delete(item.id);
          cleanupGids.push(item.gid);
          terminatedCount++;
          emittedEvents.push({
            type: 'completed',
            download: {
              ...item,
              name: detectedName,
              fileName: detectedName,
              filePath: detectedPath,
              category: detectedCategory,
              categoryId: detectedCategory,
              infoHash: detectedInfoHash,
              peersCount: 0,
              seedersCount: 0,
              isSeeding: false,
              status: 'completed',
              totalLength: finalSize,
              totalSizeBytes: finalSize,
              completedLength: finalSize,
              downloadedSizeBytes: finalSize,
              downloadSpeed: 0,
              speedBytesPerSec: 0,
              uploadSpeed: 0,
              etaSeconds: 0,
              progressPercent: 100,
              errorCode: null,
              errorMessage: null,
              completedAt: nowIso,
              updatedAt: nowIso,
            },
          });
          changed = true;
        } else if (mappedStatus === 'failed') {
          const errMsg = formatAria2Error(status.errorCode, status.errorMessage);
          batchUpdates.push({
            id: item.id,
            patch: {
              name: detectedName,
              fileName: detectedName,
              filePath: detectedPath,
              infoHash: detectedInfoHash,
              peersCount: 0,
              seedersCount: 0,
              isSeeding: false,
              status: 'failed',
              totalLength,
              totalSizeBytes: totalLength,
              completedLength,
              downloadedSizeBytes: completedLength,
              downloadSpeed: 0,
              speedBytesPerSec: 0,
              uploadSpeed: 0,
              etaSeconds: 0,
              progressPercent,
              errorCode: status.errorCode ?? null,
              errorMessage: errMsg,
            },
          });
          this.db.dequeueDownload(item.id);
          this.lastPersistAt.delete(item.id);
          cleanupGids.push(item.gid);
          terminatedCount++;
          emittedEvents.push({
            type: 'failed',
            download: {
              ...item,
              name: detectedName,
              fileName: detectedName,
              filePath: detectedPath,
              infoHash: detectedInfoHash,
              peersCount: 0,
              seedersCount: 0,
              isSeeding: false,
              status: 'failed',
              totalLength,
              totalSizeBytes: totalLength,
              completedLength,
              downloadedSizeBytes: completedLength,
              downloadSpeed: 0,
              speedBytesPerSec: 0,
              uploadSpeed: 0,
              etaSeconds: 0,
              progressPercent,
              errorCode: status.errorCode ?? null,
              errorMessage: errMsg,
              updatedAt: nowIso,
            },
          });
          changed = true;
        } else if (mappedStatus === 'removed') {
          batchUpdates.push({
            id: item.id,
            patch: {
              status: 'removed',
              peersCount: 0,
              seedersCount: 0,
              isSeeding: false,
              downloadSpeed: 0,
              speedBytesPerSec: 0,
              uploadSpeed: 0,
              etaSeconds: 0,
            },
          });
          this.db.dequeueDownload(item.id);
          this.lastPersistAt.delete(item.id);
          cleanupGids.push(item.gid);
          terminatedCount++;
          changed = true;
        } else if (mappedStatus === 'paused') {
          batchUpdates.push({
            id: item.id,
            patch: {
              name: detectedName,
              fileName: detectedName,
              filePath: detectedPath,
              infoHash: detectedInfoHash,
              peersCount: 0,
              seedersCount: 0,
              isSeeding: false,
              status: 'paused',
              totalLength,
              totalSizeBytes: totalLength,
              completedLength,
              downloadedSizeBytes: completedLength,
              downloadSpeed: 0,
              speedBytesPerSec: 0,
              uploadSpeed: 0,
              etaSeconds: 0,
              progressPercent,
            },
          });
          this.lastPersistAt.delete(item.id);
          changed = true;
        } else {
          // Active or Waiting
          const statusChanged = item.status !== mappedStatus || Boolean(item.isSeeding) !== isSeeding;
          const bytesChanged =
            item.completedLength !== completedLength ||
            item.totalLength !== totalLength ||
            item.downloadSpeed !== downloadSpeed ||
            item.uploadSpeed !== uploadSpeed ||
            (item.peersCount ?? 0) !== peersCount ||
            (item.seedersCount ?? 0) !== seedersCount ||
            item.infoHash !== detectedInfoHash ||
            item.fileName !== detectedName;

          const lastSaved = this.lastPersistAt.get(item.id) ?? 0;
          const nowMs = Date.now();
          const percentDelta = Math.abs(progressPercent - item.progressPercent);
          const shouldPersist =
            statusChanged ||
            detectedName !== item.fileName ||
            detectedInfoHash !== item.infoHash ||
            totalLength !== item.totalLength ||
            (item.peersCount ?? 0) !== peersCount ||
            percentDelta >= 0.5 ||
            nowMs - lastSaved >= 900;

          if (shouldPersist && (statusChanged || bytesChanged)) {
            batchUpdates.push({
              id: item.id,
              patch: {
                name: detectedName,
                fileName: detectedName,
                filePath: detectedPath,
                category: detectedCategory,
                categoryId: detectedCategory,
                infoHash: detectedInfoHash,
                peersCount,
                seedersCount,
                isSeeding,
                status: mappedStatus,
                startedAt: item.startedAt ?? (mappedStatus === 'active' ? nowIso : null),
                totalLength,
                totalSizeBytes: totalLength,
                completedLength,
                downloadedSizeBytes: completedLength,
                downloadSpeed,
                speedBytesPerSec: downloadSpeed,
                uploadSpeed,
                etaSeconds,
                progressPercent,
              },
            });
            this.lastPersistAt.set(item.id, nowMs);
            changed = true;
          } else if (bytesChanged) {
            changed = true;
          }
        }
      }

      if (batchUpdates.length > 0) {
        this.db.updateDownloadsBatch(batchUpdates);
      }

      for (const gid of cleanupGids) {
        try {
          await rpc.removeDownloadResult(gid);
        } catch {
          // Ignore cleanup failure
        }
      }

      for (const evt of emittedEvents) {
        this.callbacks.onDownloadEvent(evt);
      }

      if (terminatedCount > 0) {
        await this.callbacks.onTaskTerminated();
      }
    } catch {
      return false;
    }

    return changed;
  }
}
