import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DatabaseService,
  deriveFilenameFromUrl,
  inferCategoryFromFilename,
} from '../database';
import { Aria2Manager } from './aria2-manager';
import { DownloadMonitor, formatAria2Error, mapAria2Status } from './download-monitor';
import { DownloadQueueService } from './download-queue-service';
import { DownloadFileOwnership } from './download-file-ownership';
import { parseMagnetUri, parseTorrentBuffer } from './torrent-utils';
import type {
  AppSettings,
  BulkActionResult,
  CreateDownloadInput,
  CreateTorrentInput,
  DownloadLifecycleEvent,
  DownloadRecord,
  DownloadStats,
  DownloadUpdatePayload,
  EngineStatus,
  QueueState,
  TorrentDetails,
  TorrentFileItem,
  TorrentPeerInfo,
  TorrentPreviewMetadata,
  UpdateDownloadLimitsInput,
  UpdateTorrentOptionsInput,
} from './download-types';

interface PendingTorrentEntry {
  bufferBase64: string;
  metadata: TorrentPreviewMetadata;
  createdAt: number;
}

export interface DownloadServiceCallbacks {
  onDownloadsUpdated?: (downloads: DownloadRecord[], stats: DownloadStats) => void;
  onUpdatePayload?: (payload: DownloadUpdatePayload) => void;
  onEngineStatusChanged?: (status: EngineStatus) => void;
  onDownloadEvent?: (event: DownloadLifecycleEvent) => void;
}

export class DownloadService {
  private readonly queueService: DownloadQueueService;
  private readonly monitor: DownloadMonitor;
  private readonly fileOwnership: DownloadFileOwnership;
  private readonly pendingTorrents = new Map<string, PendingTorrentEntry>();
  private stopped = false;
  private dispatchChain: Promise<void> = Promise.resolve();

  private coordinateDispatch<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.dispatchChain.then(operation);
    this.dispatchChain = next.then(() => {}, () => {});
    return next;
  }

  private startIfAvailable(id: string): Promise<DownloadRecord | null> {
    return this.coordinateDispatch(async () => {
      const record = this.db.getDownloadById(id);
      if (!record || record.status !== 'queued' || this.queueService.isQueuePaused() || this.queueService.getAvailableSlots() <= 0) return record;
      return this.dispatchToAria2(record);
    });
  }

  constructor(
    private readonly db: DatabaseService,
    private readonly aria2: Aria2Manager,
    private readonly getSettings: () => AppSettings,
    private readonly callbacks: DownloadServiceCallbacks = {}
  ) {
    this.fileOwnership = new DownloadFileOwnership(this.db);
    this.queueService = new DownloadQueueService(
      this.db,
      () => Math.max(1, this.getSettings().maxConcurrentDownloads ?? 3)
    );

    this.monitor = new DownloadMonitor(this.db, this.aria2, {
      onFileObserved: (id, filePath) => this.fileOwnership.observe(id, filePath),
      onStateChanged: () => {
        this.emitAllUpdates();
      },
      onDownloadEvent: (event) => {
        if (event.type === 'completed') this.fileOwnership.release(event.download.id);
        this.callbacks.onDownloadEvent?.(event);
      },
      onTaskTerminated: async () => {
        await this.processQueue();
      },
    });
  }

  async start(): Promise<void> {
    this.stopped = false;
    // 1. Recover queue integrity from SQLite before dispatching anything
    this.queueService.recoverOnRestart();

    // 2. Start aria2 engine process
    const connected = await this.aria2.start();

    // 3. Reconcile database state with live aria2 state on restart
    await this.reconcileOnRestart(connected);

    // 4. Emit initial hydrated state to UI & start monitoring
    this.emitAllUpdates();
    this.monitor.start(connected ? 800 : 2500);
  }

  async reconcileOnRestart(engineConnected = this.aria2.isConnected()): Promise<void> {
    const previouslyRunning = this.db.listDownloadsByStatus(['active', 'waiting']);

    if (!engineConnected) {
      // Engine unavailable: safely mark stale running records paused without losing progress or marking completed
      const updates = previouslyRunning.map((item) => ({
        id: item.id,
        patch: {
          status: 'paused' as const,
          gid: null,
          downloadSpeed: 0,
          speedBytesPerSec: 0,
          uploadSpeed: 0,
          etaSeconds: 0,
        },
      }));
      this.db.updateDownloadsBatch(updates);
      return;
    }

    const rpc = this.aria2.getRpcClient();
    const liveByGid = new Map<string, ReturnType<typeof mapAria2Status>>();

    try {
      const [active, waiting, stopped] = await Promise.all([
        rpc.tellActive(),
        rpc.tellWaiting(0, 100),
        rpc.tellStopped(0, 100),
      ]);
      for (const list of [active, waiting, stopped]) {
        if (!Array.isArray(list)) continue;
        for (const task of list) {
          if (task?.gid) {
            liveByGid.set(task.gid, mapAria2Status(task.status));
          }
        }
      }
    } catch {
      // Fallback: treat all previously active/waiting as interrupted/paused
    }

    const batchUpdates: Array<{
      id: string;
      patch: Partial<Omit<DownloadRecord, 'id' | 'createdAt'>>;
    }> = [];

    for (const item of previouslyRunning) {
      const liveStatus = item.gid ? liveByGid.get(item.gid) : undefined;
      if (liveStatus === 'active' || liveStatus === 'waiting') {
        batchUpdates.push({
          id: item.id,
          patch: { status: liveStatus },
        });
      } else {
        // Interrupted across app shutdown: move safely to paused so user can resume cleanly
        const cleanedName = item.fileName.replace(/^\[METADATA\]/, '');
        batchUpdates.push({
          id: item.id,
          patch: {
            name: cleanedName,
            fileName: cleanedName,
            filePath: path.join(item.destination, cleanedName),
            status: 'paused',
            gid: null,
            downloadSpeed: 0,
            speedBytesPerSec: 0,
            uploadSpeed: 0,
            etaSeconds: 0,
          },
        });
      }
    }

    if (batchUpdates.length > 0) {
      this.db.updateDownloadsBatch(batchUpdates);
    }

    // Resume queued downloads only if queue is unpaused and autoStartDownloads is enabled
    const settings = this.getSettings();
    if (settings.autoStartDownloads && !this.queueService.isQueuePaused()) {
      await this.processQueue();
    }
  }

  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    this.monitor.stop();
    await this.dispatchChain;
    await this.monitor.drain();
    await this.monitor.syncOnce();
    await this.aria2.stop();
    // aria2 may atomically replace control files while flushing a paused transfer.
    for (const item of this.db.listDownloadsByStatus(['active', 'waiting', 'paused', 'failed'])) {
      if (item.sourceType !== 'magnet' && item.sourceType !== 'torrent' && item.filePath) {
        this.fileOwnership.observe(item.id, item.filePath);
      }
    }
  }

  async syncWithAria2(): Promise<boolean> {
    return this.monitor.syncOnce();
  }

  private validateAndPrepareInput(input: CreateDownloadInput): {
    url: string;
    destination: string;
    filename: string;
    explicitFilename: string;
    category: DownloadRecord['categoryId'];
    maxConnections: number;
    maxSpeedLimitKbps: number;
    maxRetries: number;
    priority: number;
  } {
    if (!input || typeof input.url !== 'string') {
      throw new Error('Invalid download input: URL is required.');
    }

    const trimmedUrl = input.url.trim();
    if (!trimmedUrl) {
      throw new Error('Download URL cannot be empty.');
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmedUrl);
    } catch {
      throw new Error('Invalid download URL format.');
    }

    const protocol = parsed.protocol.toLowerCase();
    if (!['http:', 'https:', 'ftp:'].includes(protocol)) {
      throw new Error(`Unsupported protocol "${parsed.protocol}". Only HTTP, HTTPS, and FTP are supported.`);
    }

    if (protocol === 'ftp:' && !this.aria2.isFtpSupported()) {
      throw new Error('FTP protocol is not supported by the active aria2 build.');
    }

    const settings = this.getSettings();
    const rawDest = (input.destination ?? settings.downloadDir ?? '').trim() || settings.downloadDir;
    const destination = path.resolve(rawDest);

    try {
      if (!fs.existsSync(destination)) {
        fs.mkdirSync(destination, { recursive: true });
      }
      fs.accessSync(destination, fs.constants.W_OK);
    } catch (err) {
      throw new Error(
        `Destination directory is missing or not writable (${destination}): ${(err as Error).message}`
      );
    }

    // Check basic disk space availability before creating task
    try {
      if (fs.statfsSync) {
        const stats = fs.statfsSync(destination);
        const freeBytes = stats.bavail * stats.bsize;
        if (freeBytes < 1024 * 64) {
          throw new Error(`Insufficient disk space in ${destination}.`);
        }
      }
    } catch (err) {
      if ((err as Error).message.includes('Insufficient disk space')) {
        throw err;
      }
    }

    const duplicate = this.db.findDuplicateActiveDownload(trimmedUrl, destination);
    if (duplicate) {
      throw new Error(
        `This URL is already ${duplicate.status} in "${destination}" (${duplicate.fileName}).`
      );
    }

    const explicitFilename = input.filename?.trim() ? path.basename(input.filename.trim()) : '';
    const filename = explicitFilename || deriveFilenameFromUrl(trimmedUrl);
    const category =
      input.category && input.category !== 'other'
        ? input.category
        : inferCategoryFromFilename(filename);

    return {
      url: trimmedUrl,
      destination,
      filename,
      explicitFilename,
      category,
      maxConnections: Math.min(16, Math.max(1, Math.floor(input.maxConnections ?? 5))),
      maxSpeedLimitKbps: Math.max(0, Math.floor(input.maxSpeedLimitKbps ?? 0)),
      maxRetries: Math.min(10, Math.max(1, Math.floor(input.maxRetries ?? 3))),
      priority: Math.floor(input.priority ?? 0),
    };
  }

  async addDownload(input: CreateDownloadInput): Promise<DownloadRecord> {
    const prepared = this.validateAndPrepareInput(input);
    const settings = this.getSettings();

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const record: DownloadRecord = {
      id,
      gid: null,
      url: prepared.url,
      name: prepared.filename,
      fileName: prepared.filename,
      destination: prepared.destination,
      filePath: path.join(prepared.destination, prepared.filename),
      category: prepared.category,
      categoryId: prepared.category,
      status: 'queued',
      totalSizeBytes: 0,
      totalLength: 0,
      downloadedSizeBytes: 0,
      completedLength: 0,
      speedBytesPerSec: 0,
      downloadSpeed: 0,
      uploadSpeed: 0,
      etaSeconds: 0,
      progressPercent: 0,
      maxConnections: prepared.maxConnections,
      maxSpeedLimitKbps: prepared.maxSpeedLimitKbps,
      maxRetries: prepared.maxRetries,
      errorCode: null,
      errorMessage: null,
      queuePosition: null,
      priority: prepared.priority,
      createdAt: now,
      startedAt: null,
      completedAt: null,
      updatedAt: now,
    };

    const reservedPath = this.fileOwnership.reserve(id, prepared.destination, prepared.filename);
    record.filePath = reservedPath;
    record.fileName = record.name = path.basename(reservedPath);
    try { this.db.insertDownload(record); }
    catch (error) { this.fileOwnership.release(id); throw error; }
    this.queueService.enqueue(id, prepared.priority);

    const shouldStart = input.startImmediately ?? settings.autoStartDownloads;
    if (shouldStart && !this.queueService.isQueuePaused()) {
      const started = await this.startIfAvailable(id);
      this.emitAllUpdates();
      this.monitor.scheduleNextPoll(250);
      return started ?? record;
    }

    this.emitAllUpdates();
    return this.db.getDownloadById(id) ?? record;
  }

  // Backward-compatible alias
  createDownload(input: CreateDownloadInput): Promise<DownloadRecord> {
    return this.addDownload(input);
  }

  private async dispatchToAria2(record: DownloadRecord): Promise<DownloadRecord> {
    if (!this.aria2.isConnected()) {
      const started = await this.aria2.start();
      if (!started) {
        const failed = this.db.updateDownload(record.id, {
          status: 'failed',
          errorMessage: this.aria2.getLastError() || 'aria2 engine is unavailable',
        });
        this.queueService.dequeue(record.id);
        if (failed) {
          this.callbacks.onDownloadEvent?.({ type: 'failed', download: failed });
        }
        return failed ?? record;
      }
    }

    record = this.fileOwnership.prepare(record);
    const isTorrent = record.sourceType === 'magnet' || record.sourceType === 'torrent';
    const rpcOptions: Record<string, string> = {
      dir: record.destination,
      'max-download-limit':
        record.maxSpeedLimitKbps > 0 ? `${record.maxSpeedLimitKbps}K` : '0',
    };

    if (isTorrent) {
      if ((record.maxUploadLimitKbps ?? 0) > 0) {
        rpcOptions['max-upload-limit'] = `${record.maxUploadLimitKbps}K`;
      } else {
        rpcOptions['max-upload-limit'] = '0';
      }
      rpcOptions['seed-ratio'] = String(Math.max(0, record.seedRatio ?? 0));
      rpcOptions['seed-time'] = String(Math.max(0, record.seedTimeMinutes ?? 0));
      rpcOptions['bt-min-crypto-level'] = 'arc4';
      rpcOptions['bt-require-crypto'] = 'false';
      if (Array.isArray(record.selectedFiles) && record.selectedFiles.length > 0) {
        rpcOptions['select-file'] = record.selectedFiles.join(',');
      }
    } else {
      rpcOptions.split = String(record.maxConnections);
      rpcOptions['max-connection-per-server'] = String(record.maxConnections);
      rpcOptions['max-tries'] = String(record.maxRetries);
      rpcOptions['retry-wait'] = '2';

      rpcOptions.out = record.fileName;
      rpcOptions['allow-overwrite'] = 'false';
      rpcOptions['auto-file-renaming'] = 'true';
      rpcOptions.continue = this.fileOwnership.canResume(record.id) ? 'true' : 'false';
    }

    try {
      const rpc = this.aria2.getRpcClient();
      let gid: string;
      if (record.sourceType === 'torrent') {
        if (!record.torrentData) {
          throw new Error('Missing persisted .torrent metadata for this download.');
        }
        gid = await rpc.addTorrent(record.torrentData, [], rpcOptions);
      } else {
        gid = await rpc.addUri([record.url], rpcOptions);
      }

      this.queueService.dequeue(record.id);
      const updated = this.db.updateDownload(record.id, {
        gid,
        status: 'active',
        startedAt: record.startedAt ?? new Date().toISOString(),
        errorCode: null,
        errorMessage: null,
      });
      return updated ?? record;
    } catch (err) {
      this.queueService.dequeue(record.id);
      const code =
        typeof (err as { code?: unknown }).code === 'number'
          ? String((err as { code: number }).code)
          : null;
      const failed = this.db.updateDownload(record.id, {
        status: 'failed',
        downloadSpeed: 0,
        speedBytesPerSec: 0,
        uploadSpeed: 0,
        etaSeconds: 0,
        errorCode: code,
        errorMessage: formatAria2Error(code ?? undefined, (err as Error).message),
      });
      if (failed) {
        this.callbacks.onDownloadEvent?.({ type: 'failed', download: failed });
      }
      return failed ?? record;
    }
  }

  async processQueue(): Promise<void> {
    return this.coordinateDispatch(async () => {
      if (this.stopped) return;
      for (const item of this.queueService.getNextDownloadsToStart()) {
        if (this.queueService.getAvailableSlots() <= 0) break;
        await this.dispatchToAria2(item);
      }
    });
  }

  async pauseDownload(id: string): Promise<DownloadRecord | null> {
    const record = this.db.getDownloadById(id);
    if (!record) return null;
    if (record.status === 'completed' || record.status === 'removed') return record;

    if (record.gid && this.aria2.isConnected()) {
      try {
        await this.aria2.getRpcClient().forcePause(record.gid);
        if (record.filePath) this.fileOwnership.observe(id, record.filePath);
      } catch {
        // Ignore if already paused/stopped in aria2
      }
    }

    this.queueService.dequeue(id);
    const updated = this.db.updateDownload(id, {
      status: 'paused',
      downloadSpeed: 0,
      speedBytesPerSec: 0,
      uploadSpeed: 0,
      etaSeconds: 0,
    });

    await this.processQueue();
    this.emitAllUpdates();
    return updated;
  }

  async resumeDownload(id: string): Promise<DownloadRecord | null> {
    return this.coordinateDispatch(async () => {
      const record = this.db.getDownloadById(id);
      if (!record) return null;
      if (record.status === 'completed') return record;

      // Respect concurrency limits when resuming if slots are full
      if (this.queueService.isQueuePaused() || this.queueService.getAvailableSlots() <= 0) {
        this.queueService.enqueue(id, record.priority ?? 0);
        const queued = this.db.updateDownload(id, {
          status: 'queued',
          errorCode: null,
          errorMessage: null,
        });
        this.emitAllUpdates();
        return queued;
      }

      let updated: DownloadRecord | null = null;
      if (record.gid && record.status === 'paused' && this.aria2.isConnected()) {
        try {
          await this.aria2.getRpcClient().unpause(record.gid);
          this.queueService.dequeue(id);
          updated = this.db.updateDownload(id, {
            status: 'active',
            startedAt: record.startedAt ?? new Date().toISOString(),
            errorCode: null,
            errorMessage: null,
          });
        } catch {
          updated = await this.dispatchToAria2(record);
        }
      } else {
        updated = await this.dispatchToAria2(record);
      }

      this.emitAllUpdates();
      this.monitor.scheduleNextPoll(250);
      return updated;
    });
  }


  async cancelDownload(id: string): Promise<DownloadRecord | null> {
    const record = this.db.getDownloadById(id);
    if (!record) return null;

    if (record.gid && this.aria2.isConnected()) {
      const rpc = this.aria2.getRpcClient();
      try {
        await rpc.forceRemove(record.gid);
      } catch {
        // Ignore if already stopped
      }
      try {
        await rpc.removeDownloadResult(record.gid);
      } catch {
        // Ignore
      }
    }

    this.queueService.dequeue(id);
    this.fileOwnership.release(id);
    const updated = this.db.updateDownload(id, {
      status: 'removed',
      gid: null,
      downloadSpeed: 0,
      speedBytesPerSec: 0,
      uploadSpeed: 0,
      etaSeconds: 0,
    });

    await this.processQueue();
    this.emitAllUpdates();
    return updated;
  }

  async retryDownload(id: string): Promise<DownloadRecord | null> {
    const record = this.db.getDownloadById(id);
    if (!record) return null;

    const cleanedName = record.fileName.replace(/^\[METADATA\]/, '');
    const isUnresolvedMagnet = record.sourceType === 'magnet' && !record.torrentData;
    const reset = this.db.updateDownload(id, {
      gid: null,
      name: cleanedName,
      fileName: cleanedName,
      filePath: path.join(record.destination, cleanedName),
      status: 'queued',
      ...(isUnresolvedMagnet
        ? {
            totalLength: 0,
            totalSizeBytes: 0,
            completedLength: 0,
            downloadedSizeBytes: 0,
            progressPercent: 0,
          }
        : {}),
      downloadSpeed: 0,
      speedBytesPerSec: 0,
      uploadSpeed: 0,
      etaSeconds: 0,
      errorCode: null,
      errorMessage: null,
    });
    if (!reset) return null;

    this.queueService.enqueue(id, record.priority ?? 0);
    const dispatched = await this.startIfAvailable(id);
    this.emitAllUpdates();
    this.monitor.scheduleNextPoll(250);
    return dispatched;
  }

  async pauseAllDownloads(): Promise<DownloadRecord[]> {
    if (this.aria2.isConnected()) {
      try {
        await this.aria2.getRpcClient().forcePauseAll();
      } catch {
        // Fallback handled per record below
      }
    }

    const running = this.db.listDownloadsByStatus(['active', 'waiting']);
    const updates = running.map((item) => ({
      id: item.id,
      patch: {
        status: 'paused' as const,
        downloadSpeed: 0,
        speedBytesPerSec: 0,
        uploadSpeed: 0,
        etaSeconds: 0,
      },
    }));
    this.db.updateDownloadsBatch(updates);
    this.emitAllUpdates();
    return this.db.listDownloads();
  }

  async resumeAllDownloads(): Promise<DownloadRecord[]> {
    const paused = this.db.listDownloadsByStatus(['paused']);
    for (const item of paused) {
      if (this.queueService.getAvailableSlots() > 0) {
        await this.resumeDownload(item.id);
      } else {
        this.queueService.enqueue(item.id, item.priority ?? 0);
        this.db.updateDownload(item.id, {
          status: 'queued',
          errorCode: null,
          errorMessage: null,
        });
      }
    }
    await this.processQueue();
    this.emitAllUpdates();
    return this.db.listDownloads();
  }

  async removeDownloadRecord(id: string, deleteFile = false): Promise<boolean> {
    const record = this.db.getDownloadById(id);
    if (!record) return false;

    if (record.gid && this.aria2.isConnected()) {
      const rpc = this.aria2.getRpcClient();
      try {
        await rpc.forceRemove(record.gid);
      } catch {
        // Ignore
      }
      try {
        await rpc.removeDownloadResult(record.gid);
      } catch {
        // Ignore
      }
    }

    this.queueService.dequeue(id);
    this.fileOwnership.release(id);

    if (deleteFile && record.filePath) {
      const resolvedDest = path.resolve(record.destination);
      const resolvedFile = path.resolve(record.filePath);
      if (resolvedFile.startsWith(resolvedDest + path.sep) || resolvedFile === resolvedDest) {
        try {
          if (fs.existsSync(resolvedFile)) {
            fs.unlinkSync(resolvedFile);
          }
          const controlFile = `${resolvedFile}.aria2`;
          if (fs.existsSync(controlFile)) {
            fs.unlinkSync(controlFile);
          }
        } catch {
          // Ignore file deletion errors
        }
      }
    }

    const deleted = this.db.deleteDownload(id);
    await this.processQueue();
    this.emitAllUpdates();
    return deleted;
  }

  deleteDownload(id: string, deleteFile = false): Promise<boolean> {
    return this.removeDownloadRecord(id, deleteFile);
  }

  async bulkDeleteDownloads(ids: string[]): Promise<BulkActionResult> {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) {
      return { success: true, affectedCount: 0 };
    }

    // Stop any live aria2 tasks associated with the deleted records without touching disk files
    if (this.aria2.isConnected()) {
      const rpc = this.aria2.getRpcClient();
      for (const id of uniqueIds) {
        const record = this.db.getDownloadById(id);
        if (record?.gid) {
          try {
            await rpc.forceRemove(record.gid);
          } catch {
            // Ignore if already stopped
          }
          try {
            await rpc.removeDownloadResult(record.gid);
          } catch {
            // Ignore
          }
        }
        this.fileOwnership.release(id);
      }
    } else {
      for (const id of uniqueIds) {
        this.fileOwnership.release(id);
      }
    }

    const affectedCount = this.db.deleteDownloadsBatch(uniqueIds);
    await this.processQueue();
    this.emitAllUpdates();
    return { success: true, affectedCount };
  }

  async bulkCancelDownloads(ids: string[]): Promise<BulkActionResult> {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) {
      return { success: true, affectedCount: 0 };
    }

    const cancelableStatuses = new Set(['active', 'waiting', 'queued', 'paused']);
    const updates: Array<{
      id: string;
      patch: Partial<Omit<DownloadRecord, 'id' | 'createdAt'>>;
    }> = [];

    for (const id of uniqueIds) {
      const record = this.db.getDownloadById(id);
      if (!record || !cancelableStatuses.has(record.status)) continue;

      if (record.gid && this.aria2.isConnected()) {
        const rpc = this.aria2.getRpcClient();
        try {
          await rpc.forceRemove(record.gid);
        } catch {
          // Ignore if already stopped
        }
        try {
          await rpc.removeDownloadResult(record.gid);
        } catch {
          // Ignore
        }
      }

      this.queueService.dequeue(id);
      this.fileOwnership.release(id);
      updates.push({
        id,
        patch: {
          status: 'removed',
          gid: null,
          downloadSpeed: 0,
          speedBytesPerSec: 0,
          uploadSpeed: 0,
          etaSeconds: 0,
        },
      });
    }

    if (updates.length > 0) {
      this.db.updateDownloadsBatch(updates);
    }

    await this.processQueue();
    this.emitAllUpdates();
    return { success: true, affectedCount: updates.length };
  }

  clearCompletedDownloads(): BulkActionResult {
    for (const item of this.db.listDownloadsByStatus(['completed'])) this.fileOwnership.release(item.id);
    const affectedCount = this.db.clearDownloadsByStatus(['completed']);
    this.emitAllUpdates();
    return { success: true, affectedCount };
  }

  clearFailedDownloads(): BulkActionResult {
    for (const item of this.db.listDownloadsByStatus(['failed'])) this.fileOwnership.release(item.id);
    const affectedCount = this.db.clearDownloadsByStatus(['failed']);
    this.emitAllUpdates();
    return { success: true, affectedCount };
  }

  clearHistory(): number {
    for (const item of this.db.listDownloadsByStatus(['completed', 'failed', 'removed'])) this.fileOwnership.release(item.id);
    const count = this.db.clearFinishedHistory();
    this.emitAllUpdates();
    return count;
  }

  // --- Queue Control ---

  getQueueState(): QueueState {
    return this.queueService.getQueueState();
  }

  pauseQueue(): QueueState {
    const state = this.queueService.pauseQueue();
    this.emitAllUpdates();
    return state;
  }

  async resumeQueue(): Promise<QueueState> {
    this.queueService.resumeQueue();
    await this.processQueue();
    this.emitAllUpdates();
    this.monitor.scheduleNextPoll(250);
    return this.queueService.getQueueState();
  }

  reorderQueue(orderedIds: string[]): QueueState {
    const state = this.queueService.reorderQueue(orderedIds);
    this.emitAllUpdates();
    return state;
  }

  setQueuePriority(id: string, priority: number): QueueState {
    const state = this.queueService.setPriority(id, priority);
    this.emitAllUpdates();
    return state;
  }

  // --- Torrent Operations (Phase 03B) ---

  private pruneExpiredPendingTorrents(): void {
    const now = Date.now();
    for (const [token, entry] of this.pendingTorrents.entries()) {
      if (now - entry.createdAt > 30 * 60 * 1000) {
        this.pendingTorrents.delete(token);
      }
    }
  }

  previewMagnetUri(magnetUri: string): TorrentPreviewMetadata {
    return parseMagnetUri(magnetUri);
  }

  previewTorrentFilePath(filePath: string): TorrentPreviewMetadata {
    if (typeof filePath !== 'string' || !filePath.trim()) {
      throw new Error('Torrent file path is required.');
    }
    const resolved = path.resolve(filePath.trim());
    if (path.extname(resolved).toLowerCase() !== '.torrent') {
      throw new Error('Selected file must have a .torrent extension.');
    }
    if (!fs.existsSync(resolved)) {
      throw new Error('Selected .torrent file does not exist.');
    }

    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      throw new Error('Selected path is not a readable file.');
    }
    if (stat.size === 0 || stat.size > 20 * 1024 * 1024) {
      throw new Error('Torrent file size is invalid (must be between 1 byte and 20 MB).');
    }

    const buffer = fs.readFileSync(resolved);
    const metadata = parseTorrentBuffer(buffer, path.basename(resolved, '.torrent'));

    this.pruneExpiredPendingTorrents();
    const torrentToken = crypto.randomUUID();
    this.pendingTorrents.set(torrentToken, {
      bufferBase64: buffer.toString('base64'),
      metadata,
      createdAt: Date.now(),
    });

    return {
      ...metadata,
      torrentToken,
    };
  }

  private ensureDestinationWritable(rawDestination?: string): string {
    const settings = this.getSettings();
    const rawDest = (rawDestination ?? settings.downloadDir ?? '').trim() || settings.downloadDir;
    const destination = path.resolve(rawDest);

    try {
      if (!fs.existsSync(destination)) {
        fs.mkdirSync(destination, { recursive: true });
      }
      fs.accessSync(destination, fs.constants.W_OK);
    } catch (err) {
      throw new Error(
        `Destination directory is missing or not writable (${destination}): ${(err as Error).message}`
      );
    }

    try {
      if (fs.statfsSync) {
        const stats = fs.statfsSync(destination);
        const freeBytes = stats.bavail * stats.bsize;
        if (freeBytes < 1024 * 64) {
          throw new Error(`Insufficient disk space in ${destination}.`);
        }
      }
    } catch (err) {
      if ((err as Error).message.includes('Insufficient disk space')) {
        throw err;
      }
    }

    return destination;
  }

  async addTorrentDownload(input: CreateTorrentInput): Promise<DownloadRecord> {
    if (!this.aria2.isBitTorrentSupported()) {
      throw new Error('BitTorrent is not enabled in the active aria2 build.');
    }

    const destination = this.ensureDestinationWritable(input.destination);
    const settings = this.getSettings();

    let url = '';
    let fileName = '';
    let infoHash = '';
    let totalSizeBytes = 0;
    let torrentData: string | null = null;
    let selectedFiles: number[] | null = null;

    if (input.sourceType === 'magnet') {
      const parsed = parseMagnetUri(input.magnetUri || '');
      url = parsed.magnetUri || (input.magnetUri || '').trim();
      fileName = parsed.name;
      infoHash = parsed.infoHash;
      totalSizeBytes = parsed.totalSizeBytes;
    } else if (input.sourceType === 'torrent') {
      const token = input.torrentToken?.trim();
      if (!token) {
        throw new Error('Missing torrent file token. Please re-select the .torrent file.');
      }
      const pending = this.pendingTorrents.get(token);
      if (!pending) {
        throw new Error('Selected .torrent preview expired. Please re-open the .torrent file.');
      }

      url = `urn:btih:${pending.metadata.infoHash}`;
      fileName = pending.metadata.name;
      infoHash = pending.metadata.infoHash;
      totalSizeBytes = pending.metadata.totalSizeBytes;
      torrentData = pending.bufferBase64;

      if (Array.isArray(input.selectedFileIndices) && input.selectedFileIndices.length > 0) {
        const validSet = new Set(pending.metadata.files.map((f) => f.index));
        const filtered = Array.from(
          new Set(input.selectedFileIndices.filter((idx) => validSet.has(idx)))
        ).sort((a, b) => a - b);
        if (filtered.length === 0) {
          throw new Error('Select at least one valid file from the torrent.');
        }
        selectedFiles = filtered;
        totalSizeBytes = pending.metadata.files
          .filter((f) => filtered.includes(f.index))
          .reduce((acc, f) => acc + f.length, 0);
      }

      this.pendingTorrents.delete(token);
    } else {
      throw new Error('Unsupported torrent source type.');
    }

    const dupHash = this.db.findDuplicateActiveTorrent(infoHash, destination);
    if (dupHash) {
      throw new Error(
        `This torrent (${dupHash.fileName}) is already ${dupHash.status} in "${destination}".`
      );
    }
    const dupUrl = this.db.findDuplicateActiveDownload(url, destination);
    if (dupUrl) {
      throw new Error(
        `This torrent (${dupUrl.fileName}) is already ${dupUrl.status} in "${destination}".`
      );
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const inferredCategory = inferCategoryFromFilename(fileName);
    const maxSpeedLimitKbps = Math.max(0, Math.floor(input.maxSpeedLimitKbps ?? 0));
    const maxUploadLimitKbps = Math.max(0, Math.floor(input.maxUploadLimitKbps ?? 0));
    const seedRatio = Math.max(0, Number(input.seedRatio ?? 0) || 0);
    const seedTimeMinutes = Math.max(0, Math.floor(input.seedTimeMinutes ?? 0));
    const priority = Math.floor(input.priority ?? 0);

    const record: DownloadRecord = {
      id,
      gid: null,
      url,
      name: fileName,
      fileName,
      destination,
      filePath: path.join(destination, fileName),
      category: inferredCategory,
      categoryId: inferredCategory,
      status: 'queued',
      totalSizeBytes,
      totalLength: totalSizeBytes,
      downloadedSizeBytes: 0,
      completedLength: 0,
      speedBytesPerSec: 0,
      downloadSpeed: 0,
      uploadSpeed: 0,
      etaSeconds: 0,
      progressPercent: 0,
      maxConnections: 5,
      maxSpeedLimitKbps,
      maxRetries: 3,
      sourceType: input.sourceType,
      infoHash,
      torrentData,
      selectedFiles,
      peersCount: 0,
      seedersCount: 0,
      isSeeding: false,
      maxUploadLimitKbps,
      seedRatio,
      seedTimeMinutes,
      errorCode: null,
      errorMessage: null,
      queuePosition: null,
      priority,
      createdAt: now,
      startedAt: null,
      completedAt: null,
      updatedAt: now,
    };

    this.db.insertDownload(record);
    this.queueService.enqueue(id, priority);

    const shouldStart = input.startImmediately ?? settings.autoStartDownloads;
    if (shouldStart && !this.queueService.isQueuePaused()) {
      const started = await this.startIfAvailable(id);
      this.emitAllUpdates();
      this.monitor.scheduleNextPoll(250);
      return started ?? record;
    }

    this.emitAllUpdates();
    return this.db.getDownloadById(id) ?? record;
  }

  async getTorrentDetails(id: string): Promise<TorrentDetails> {
    const record = this.db.getDownloadById(id);
    if (!record) {
      throw new Error('Torrent download record not found.');
    }

    if (!record.gid || !this.aria2.isConnected()) {
      return {
        downloadId: id,
        files: [],
        peers: [],
        serversCount: 0,
      };
    }

    const rpc = this.aria2.getRpcClient();
    let files: TorrentFileItem[] = [];
    let peers: TorrentPeerInfo[] = [];
    let serversCount = 0;

    try {
      const rawFiles = await rpc.getFiles(record.gid);
      if (Array.isArray(rawFiles)) {
        files = rawFiles.map((f) => ({
          index: Number(f.index || 0),
          path: f.path || '',
          length: Number(f.length || 0),
          completedLength: Number(f.completedLength || 0),
          selected: f.selected === 'true',
        }));
      }
    } catch {
      files = [];
    }

    try {
      const rawPeers = await rpc.getPeers(record.gid);
      if (Array.isArray(rawPeers)) {
        peers = rawPeers.map((p) => ({
          peerId: p.peerId || '',
          ip: p.ip || '',
          port: Number(p.port || 0),
          bitfield: p.bitfield,
          amChoking: p.amChoking === 'true',
          peerChoking: p.peerChoking === 'true',
          downloadSpeed: Number(p.downloadSpeed || 0),
          uploadSpeed: Number(p.uploadSpeed || 0),
          seeder: p.seeder === 'true',
        }));
      }
    } catch {
      peers = [];
    }

    try {
      const servers = await rpc.getServers(record.gid);
      if (Array.isArray(servers)) {
        serversCount = servers.reduce((sum, g) => sum + (g.servers?.length || 0), 0);
      }
    } catch {
      serversCount = 0;
    }

    return {
      downloadId: id,
      files,
      peers,
      serversCount,
    };
  }

  private async applyLiveTaskOptions(
    gid: string | null,
    rpcOptions: Record<string, string>
  ): Promise<void> {
    if (!gid || !this.aria2.isConnected() || Object.keys(rpcOptions).length === 0) {
      return;
    }
    await this.aria2.getRpcClient().changeOption(gid, rpcOptions);
  }

  private async persistTaskOptions(
    record: DownloadRecord, patch: Partial<Omit<DownloadRecord, 'id' | 'createdAt'>>,
    rpcOptions: Record<string, string>
  ): Promise<DownloadRecord | null> {
    let updated: DownloadRecord | null;
    try {
      await this.applyLiveTaskOptions(record.gid, rpcOptions);
      updated = this.db.updateDownload(record.id, patch);
    } catch (error) {
      const rollback: Record<string, string> = {};
      for (const option of Object.keys(rpcOptions)) {
        const oldValue = option === 'max-download-limit' ? record.maxSpeedLimitKbps
          : option === 'max-upload-limit' ? record.maxUploadLimitKbps ?? 0
          : option === 'seed-ratio' ? record.seedRatio ?? 0
          : option === 'seed-time' ? record.seedTimeMinutes ?? 0 : record.maxConnections;
        rollback[option] = option.endsWith('-limit') && oldValue > 0 ? `${oldValue}K` : String(oldValue);
      }
      try { await this.applyLiveTaskOptions(record.gid, rollback); }
      catch {
        await this.aria2.stop();
        throw new Error(`Download options were not saved; the engine was stopped because rollback failed: ${(error as Error).message}`);
      }
      throw error;
    }
    this.emitAllUpdates();
    return updated;
  }

  async updateDownloadLimits(
    id: string,
    limits: UpdateDownloadLimitsInput
  ): Promise<DownloadRecord | null> {
    return this.coordinateDispatch(async () => {
      const record = this.db.getDownloadById(id);
      if (!record) return null;

      const patch: Partial<Omit<DownloadRecord, 'id' | 'createdAt'>> = {};
      const rpcOptions: Record<string, string> = {};

      if (limits.maxSpeedLimitKbps !== undefined) {
        const dl = Math.max(0, Math.floor(Number(limits.maxSpeedLimitKbps) || 0));
        patch.maxSpeedLimitKbps = dl;
        rpcOptions['max-download-limit'] = dl > 0 ? `${dl}K` : '0';
      }
      if (limits.maxUploadLimitKbps !== undefined) {
        const ul = Math.max(0, Math.floor(Number(limits.maxUploadLimitKbps) || 0));
        patch.maxUploadLimitKbps = ul;
        if (record.sourceType === 'magnet' || record.sourceType === 'torrent') {
          rpcOptions['max-upload-limit'] = ul > 0 ? `${ul}K` : '0';
        }
      }
      if (limits.maxConnections !== undefined) {
        const conn = Math.max(1, Math.min(16, Math.floor(Number(limits.maxConnections) || 5)));
        patch.maxConnections = conn;
        if (record.sourceType !== 'magnet' && record.sourceType !== 'torrent') {
          rpcOptions['max-connection-per-server'] = String(conn);
          rpcOptions.split = String(conn);
        }
      }

      return this.persistTaskOptions(record, patch, rpcOptions);
    });
  }


  async updateTorrentOptions(
    id: string,
    options: UpdateTorrentOptionsInput
  ): Promise<DownloadRecord | null> {
    return this.coordinateDispatch(async () => {
      const record = this.db.getDownloadById(id);
      if (!record) return null;

      const patch: Partial<Omit<DownloadRecord, 'id' | 'createdAt'>> = {};
      const rpcOptions: Record<string, string> = {};

      if (options.maxSpeedLimitKbps !== undefined) {
        const dl = Math.max(0, Math.floor(options.maxSpeedLimitKbps));
        patch.maxSpeedLimitKbps = dl;
        rpcOptions['max-download-limit'] = dl > 0 ? `${dl}K` : '0';
      }
      if (options.maxUploadLimitKbps !== undefined) {
        const ul = Math.max(0, Math.floor(options.maxUploadLimitKbps));
        patch.maxUploadLimitKbps = ul;
        rpcOptions['max-upload-limit'] = ul > 0 ? `${ul}K` : '0';
      }
      if (options.seedRatio !== undefined) {
        const ratio = Math.max(0, Number(options.seedRatio) || 0);
        patch.seedRatio = ratio;
        rpcOptions['seed-ratio'] = String(ratio);
      }
      if (options.seedTimeMinutes !== undefined) {
        const mins = Math.max(0, Math.floor(options.seedTimeMinutes));
        patch.seedTimeMinutes = mins;
        rpcOptions['seed-time'] = String(mins);
      }

      return this.persistTaskOptions(record, patch, rpcOptions);
    });
  }


  // --- Queries & Settings ---

  getDownloads(): DownloadRecord[] {
    return this.db.listDownloads();
  }

  listDownloads(): DownloadRecord[] {
    return this.getDownloads();
  }

  getTorrentDiagnostics() {
    return this.monitor.getTorrentDiagnostics();
  }

  getDownloadById(id: string): DownloadRecord | null {
    return this.db.getDownloadById(id);
  }

  getStats(): DownloadStats {
    return this.db.getDownloadStats(
      this.monitor.getGlobalDownloadSpeed(),
      this.monitor.getGlobalUploadSpeed()
    );
  }

  getEngineStatus(): EngineStatus {
    const stats = this.getStats();
    return {
      connected: this.aria2.isConnected(),
      version: this.aria2.getVersionString(),
      downloadSpeedBytes: stats.downloadSpeedBytes,
      uploadSpeedBytes: stats.uploadSpeedBytes,
      activeDownloads: stats.activeCount + stats.waitingCount,
      queuedDownloads: stats.queuedCount,
      stoppedDownloads: stats.pausedCount + stats.completedCount + stats.failedCount + stats.removedCount,
      ftpSupported: this.aria2.isFtpSupported(),
      lastError: this.aria2.getLastError(),
    };
  }

  async applyGlobalBandwidthLimits(maxDownloadSpeedKbps: number, maxUploadSpeedKbps: number): Promise<void> {
    return this.coordinateDispatch(async () => {
      const dlKbps = Math.max(0, Math.floor(Number(maxDownloadSpeedKbps) || 0));
      const ulKbps = Math.max(0, Math.floor(Number(maxUploadSpeedKbps) || 0));
      if (this.aria2.isConnected()) {
        await this.aria2.getRpcClient().changeGlobalOption({
          'max-overall-download-limit': dlKbps > 0 ? `${dlKbps}K` : '0',
          'max-overall-upload-limit': ulKbps > 0 ? `${ulKbps}K` : '0',
        });
      }
      this.aria2.updateOptions({ maxOverallDownloadLimitKbps: dlKbps, maxOverallUploadLimitKbps: ulKbps });
      this.emitAllUpdates();
    });
  }

  async applySettings(settings: AppSettings): Promise<void> {
    return this.coordinateDispatch(async () => {
      const dlKbps = Math.max(0, Math.floor(Number(settings.maxDownloadSpeedKbps) || 0));
      const ulKbps = Math.max(0, Math.floor(Number(settings.maxUploadSpeedKbps ?? 0) || 0));
      if (this.aria2.isConnected()) {
        await this.aria2.getRpcClient().changeGlobalOption({
          dir: settings.downloadDir,
          'max-concurrent-downloads': String(Math.max(1, settings.maxConcurrentDownloads)),
          'max-overall-download-limit': dlKbps > 0 ? `${dlKbps}K` : '0',
          'max-overall-upload-limit': ulKbps > 0 ? `${ulKbps}K` : '0',
        });
      }
      this.aria2.updateOptions({
        downloadDir: settings.downloadDir, maxConcurrentDownloads: settings.maxConcurrentDownloads,
        maxOverallDownloadLimitKbps: dlKbps, maxOverallUploadLimitKbps: ulKbps,
        binaryPath: settings.aria2BinaryPath,
      });
    });
  }

  private emitAllUpdates(): void {
    const downloads = this.db.listDownloads();
    const stats = this.getStats();
    const engineStatus = this.getEngineStatus();
    const queue = this.queueService.getQueueState();

    this.callbacks.onDownloadsUpdated?.(downloads, stats);
    this.callbacks.onEngineStatusChanged?.(engineStatus);
    this.callbacks.onUpdatePayload?.({
      downloads,
      stats,
      queue,
      engineStatus,
    });
  }
}
