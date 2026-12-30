import path from 'node:path';
import { Notification } from 'electron';
import { DatabaseService, deriveFilenameFromUrl } from '../database';
import { DownloadService } from '../download/download-service';
import { parseMagnetUri } from '../download/torrent-utils';
import type {
  AppSettings,
  CreateScheduleInput,
  DownloadLifecycleEvent,
  ScheduledDownloadRecord,
  ScheduleSourceType,
  UpdateScheduleInput,
} from '../../types/ipc';

export interface SchedulerCallbacks {
  onSchedulesUpdated?: (schedules: ScheduledDownloadRecord[]) => void;
  getSettings?: () => AppSettings;
  showNotification?: (title: string, body: string) => void;
}

const DEFAULT_CHECK_INTERVAL_MS = 10_000;

export function detectScheduleSource(rawUrl: string): {
  sourceType: ScheduleSourceType;
  normalizedUrl: string;
  defaultName: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Download URL or magnet link is required');
  }

  if (trimmed.toLowerCase().startsWith('magnet:')) {
    const parsed = parseMagnetUri(trimmed);
    return {
      sourceType: 'magnet',
      normalizedUrl: trimmed,
      defaultName: parsed.name || `Torrent (${parsed.infoHash.slice(0, 8)})`,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new Error('Please enter a valid HTTP, HTTPS, FTP, or magnet URI');
  }

  if (!['http:', 'https:', 'ftp:'].includes(parsedUrl.protocol)) {
    throw new Error(`Unsupported protocol "${parsedUrl.protocol}". Use HTTP, HTTPS, FTP, or magnet links.`);
  }

  return {
    sourceType: 'http',
    normalizedUrl: parsedUrl.toString(),
    defaultName: deriveFilenameFromUrl(parsedUrl.toString()),
  };
}

export function validateScheduledTimestamp(rawScheduledAt: string, requireFuture = true): string {
  const trimmed = rawScheduledAt?.trim();
  if (!trimmed) {
    throw new Error('Scheduled date and time are required');
  }
  const timestamp = Date.parse(trimmed);
  if (!Number.isFinite(timestamp)) {
    throw new Error('Invalid scheduled date/time format');
  }
  if (requireFuture && timestamp <= Date.now()) {
    throw new Error('Scheduled time must be in the future');
  }
  return new Date(timestamp).toISOString();
}

export class DownloadSchedulerService {
  private timer: NodeJS.Timeout | null = null;
  private isChecking = false;
  private currentCheck: Promise<ScheduledDownloadRecord[]> | null = null;
  private started = false;
  private readonly checkIntervalMs: number;

  constructor(
    private readonly db: DatabaseService,
    private readonly downloadService: DownloadService,
    private readonly defaultDownloadDir: string,
    private readonly callbacks: SchedulerCallbacks = {},
    options: { checkIntervalMs?: number } = {}
  ) {
    this.checkIntervalMs = Math.max(250, options.checkIntervalMs ?? DEFAULT_CHECK_INTERVAL_MS);
  }

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;

    this.db.recoverInterruptedSchedules();
    await this.checkDueSchedules();

    this.timer = setInterval(() => {
      void this.checkDueSchedules();
    }, this.checkIntervalMs);
    this.timer.unref?.();
    this.emitUpdated();
  }

  stop(): void {
    this.started = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async stopAndDrain(): Promise<void> {
    this.stop();
    await this.currentCheck;
  }

  listSchedules(): ScheduledDownloadRecord[] {
    return this.db.listSchedules();
  }

  createSchedule(input: CreateScheduleInput, requireFuture = true): ScheduledDownloadRecord {
    const source = detectScheduleSource(input.url);
    const scheduledAt = validateScheduledTimestamp(input.scheduledAt, requireFuture);
    const resolvedDest = path.resolve(
      input.destination?.trim() || this.callbacks.getSettings?.().downloadDir || this.defaultDownloadDir
    );
    const filename = input.filename?.trim() || undefined;
    const name = input.name?.trim() || filename || source.defaultName;

    const created = this.db.createSchedule({
      ...input,
      url: source.normalizedUrl,
      sourceType: source.sourceType,
      name,
      filename,
      destination: resolvedDest,
      scheduledAt,
    });

    this.emitUpdated();
    return created;
  }

  updateSchedule(
    id: string,
    input: UpdateScheduleInput,
    requireFuture = true
  ): ScheduledDownloadRecord | null {
    const existing = this.db.getScheduleById(id);
    if (!existing) return null;
    if (existing.status !== 'scheduled') {
      throw new Error(`Cannot edit schedule while status is "${existing.status}"`);
    }

    const patch: UpdateScheduleInput = { ...input };
    if (input.scheduledAt !== undefined) {
      patch.scheduledAt = validateScheduledTimestamp(input.scheduledAt, requireFuture);
    }
    if (input.destination !== undefined && input.destination.trim()) {
      patch.destination = path.resolve(input.destination.trim());
    }

    const updated = this.db.updateSchedule(id, patch);
    this.emitUpdated();
    return updated;
  }

  cancelSchedule(id: string): ScheduledDownloadRecord | null {
    const existing = this.db.getScheduleById(id);
    if (!existing) return null;
    if (existing.status !== 'scheduled') {
      throw new Error(`Only pending scheduled downloads can be cancelled (current: "${existing.status}")`);
    }

    const cancelled = this.db.updateSchedule(id, {
      status: 'cancelled',
    });
    this.emitUpdated();
    return cancelled;
  }

  checkDueSchedules(now: Date = new Date()): Promise<ScheduledDownloadRecord[]> {
    if (this.currentCheck) return Promise.resolve([]);
    const operation = this.performCheck(now);
    this.currentCheck = operation;
    const clear = () => { if (this.currentCheck === operation) this.currentCheck = null; };
    void operation.then(clear, clear);
    return operation;
  }

  private async performCheck(now: Date): Promise<ScheduledDownloadRecord[]> {
    if (this.isChecking) return [];
    this.isChecking = true;

    try {
      const dueItems = this.db.claimDueSchedules(now.toISOString());
      if (dueItems.length === 0) return [];

      this.emitUpdated();
      const processed: ScheduledDownloadRecord[] = [];

      for (const item of dueItems) {
        try {
          const downloadRecord =
            item.sourceType === 'magnet'
              ? await this.downloadService.addTorrentDownload({
                  sourceType: 'magnet',
                  magnetUri: item.url,
                  destination: item.destination,
                  maxSpeedLimitKbps: item.maxSpeedLimitKbps,
                  maxUploadLimitKbps: item.maxUploadLimitKbps,
                  startImmediately: true,
                })
              : await this.downloadService.addDownload({
                  url: item.url,
                  filename: item.filename || undefined,
                  destination: item.destination,
                  category: item.categoryId || undefined,
                  maxConnections: item.maxConnections,
                  maxSpeedLimitKbps: item.maxSpeedLimitKbps,
                  maxRetries: item.maxRetries,
                  startImmediately: true,
                });

          const nextStatus =
            downloadRecord.status === 'completed'
              ? 'completed'
              : downloadRecord.status === 'failed'
                ? 'failed'
                : 'downloading';

          const updated = this.db.updateSchedule(item.id, {
            status: nextStatus,
            downloadId: downloadRecord.id,
            errorMessage: downloadRecord.errorMessage ?? null,
          });
          if (updated) processed.push(updated);
        } catch (err) {
          const updated = this.db.updateSchedule(item.id, {
            status: 'failed',
            errorMessage: (err as Error).message || 'Failed to start scheduled download',
          });
          if (updated) processed.push(updated);
          this.notifyFailure(item.name, (err as Error).message || 'Scheduled download failed to start');
        }
      }

      this.emitUpdated();
      return processed;
    } finally {
      this.isChecking = false;
    }
  }

  handleDownloadLifecycleEvent(event: DownloadLifecycleEvent): void {
    const linked = this.db.getScheduleByDownloadId(event.download.id);
    if (!linked) return;
    if (linked.status === 'cancelled' || linked.status === 'completed' || linked.status === 'failed') {
      return;
    }

    if (event.type === 'completed') {
      this.db.updateSchedule(linked.id, {
        status: 'completed',
        errorMessage: null,
      });
      this.notifyCompletion(linked.name);
      this.emitUpdated();
    } else if (event.type === 'failed') {
      const errorMessage = event.download.errorMessage || 'Download failed';
      this.db.updateSchedule(linked.id, {
        status: 'failed',
        errorMessage,
      });
      this.notifyFailure(linked.name, errorMessage);
      this.emitUpdated();
    }
  }

  private notifyCompletion(name: string): void {
    const settings = this.callbacks.getSettings?.();
    if (settings && !settings.notifyOnComplete) return;
    this.sendNotification('Scheduled Download Completed', `${name} finished downloading.`);
  }

  private notifyFailure(name: string, reason: string): void {
    const settings = this.callbacks.getSettings?.();
    if (settings && !settings.notifyOnFail) return;
    this.sendNotification('Scheduled Download Failed', `${name}: ${reason}`);
  }

  private sendNotification(title: string, body: string): void {
    if (this.callbacks.showNotification) {
      this.callbacks.showNotification(title, body);
      return;
    }
    try {
      if (Notification.isSupported()) {
        new Notification({ title, body }).show();
      }
    } catch {
      // Ignore notification errors in headless environments
    }
  }

  private emitUpdated(): void {
    this.callbacks.onSchedulesUpdated?.(this.db.listSchedules());
  }
}
