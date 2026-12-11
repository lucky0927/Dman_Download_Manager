import type { DatabaseService } from '../database';
import type { DownloadRecord, QueueState } from './download-types';

const QUEUE_PAUSED_KEY = 'queuePaused';

export class DownloadQueueService {
  private queuePaused = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly getMaxConcurrent: () => number
  ) {
    const persistedPaused = this.db.getSetting<boolean>(QUEUE_PAUSED_KEY, false);
    this.queuePaused = Boolean(persistedPaused);
  }

  isQueuePaused(): boolean {
    return this.queuePaused;
  }

  pauseQueue(): QueueState {
    this.queuePaused = true;
    this.db.setSetting(QUEUE_PAUSED_KEY, true);
    return this.getQueueState();
  }

  resumeQueue(): QueueState {
    this.queuePaused = false;
    this.db.setSetting(QUEUE_PAUSED_KEY, false);
    return this.getQueueState();
  }

  enqueue(downloadId: string, priority = 0): void {
    this.db.enqueueDownload(downloadId, priority);
  }

  dequeue(downloadId: string): void {
    this.db.dequeueDownload(downloadId);
  }

  getQueuedDownloads(): DownloadRecord[] {
    return this.db.getQueuedDownloads();
  }

  reorderQueue(orderedDownloadIds: string[]): QueueState {
    this.db.reorderQueue(orderedDownloadIds);
    return this.getQueueState();
  }

  setPriority(downloadId: string, priority: number): QueueState {
    this.db.setQueuePriority(downloadId, priority);
    return this.getQueueState();
  }

  getAvailableSlots(): number {
    const maxConcurrent = Math.max(1, this.getMaxConcurrent());
    const runningCount = this.db.listDownloadsByStatus(['active', 'waiting']).length;
    return Math.max(0, maxConcurrent - runningCount);
  }

  getNextDownloadsToStart(): DownloadRecord[] {
    if (this.queuePaused) return [];
    const slots = this.getAvailableSlots();
    if (slots <= 0) return [];
    return this.db.getQueuedDownloads().slice(0, slots);
  }

  recoverOnRestart(): void {
    this.db.syncQueueIntegrity();
    const persistedPaused = this.db.getSetting<boolean>(QUEUE_PAUSED_KEY, false);
    this.queuePaused = Boolean(persistedPaused);
  }

  getQueueState(): QueueState {
    return {
      paused: this.queuePaused,
      maxConcurrentDownloads: Math.max(1, this.getMaxConcurrent()),
      items: this.db.getQueuedDownloads(),
    };
  }
}
