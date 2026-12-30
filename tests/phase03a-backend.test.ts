import { ipcAuthorization, trustedIpcEvent } from './helpers/ipc';
// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { IpcMain } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseService } from '../electron/services/database';
import { Aria2Manager } from '../electron/services/download/aria2-manager';
import { DownloadService } from '../electron/services/download/download-service';
import { registerIpcHandlers } from '../electron/main/ipc-handlers';
import type { AppSettings, DownloadRecord } from '../electron/types/ipc';

function makeDbRecord(overrides: Partial<DownloadRecord> = {}): DownloadRecord {
  const now = new Date().toISOString();
  const fileName = overrides.fileName || overrides.name || 'file.zip';
  const cat = overrides.categoryId || overrides.category || 'archives';
  return {
    id: 'dl-1',
    gid: null,
    url: `https://example.com/${fileName}`,
    name: fileName,
    fileName,
    destination: '/tmp',
    filePath: `/tmp/${fileName}`,
    category: cat,
    categoryId: cat,
    status: 'completed',
    totalSizeBytes: 1024,
    totalLength: 1024,
    downloadedSizeBytes: 1024,
    completedLength: 1024,
    speedBytesPerSec: 0,
    downloadSpeed: 0,
    uploadSpeed: 0,
    etaSeconds: 0,
    progressPercent: 100,
    maxConnections: 5,
    maxSpeedLimitKbps: 0,
    maxRetries: 3,
    errorCode: null,
    errorMessage: null,
    queuePosition: null,
    priority: 0,
    createdAt: now,
    startedAt: now,
    completedAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Phase 03A SQLite Bulk Transactions, File Preservation & IPC Rejection', () => {
  let tmpDir: string;
  let db: DatabaseService;
  let service: DownloadService;
  let mockRpc: {
    forceRemove: ReturnType<typeof vi.fn>;
    removeDownloadResult: ReturnType<typeof vi.fn>;
    tellActive: ReturnType<typeof vi.fn>;
    tellWaiting: ReturnType<typeof vi.fn>;
    tellStopped: ReturnType<typeof vi.fn>;
    getGlobalStat: ReturnType<typeof vi.fn>;
    addUri: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-p3a-'));
    db = new DatabaseService(path.join(tmpDir, 'test.db'));

    mockRpc = {
      forceRemove: vi.fn(async (gid: string) => gid),
      removeDownloadResult: vi.fn(async () => 'OK'),
      tellActive: vi.fn(async () => []),
      tellWaiting: vi.fn(async () => []),
      tellStopped: vi.fn(async () => []),
      getGlobalStat: vi.fn(async () => ({
        downloadSpeed: '0',
        uploadSpeed: '0',
        numActive: '0',
        numWaiting: '0',
        numStopped: '0',
        numStoppedTotal: '0',
      })),
      addUri: vi.fn(async () => 'gid-new'),
    };

    const mockManager = {
      isConnected: () => true,
      getVersionString: () => 'aria2 1.37.0',
      isFtpSupported: () => true,
      getLastError: () => null,
      getRpcClient: () => mockRpc,
      start: vi.fn(async () => true),
      stop: vi.fn(async () => {}),
      updateOptions: vi.fn(),
    } as unknown as Aria2Manager;

    const settings: AppSettings = {
      theme: 'dark',
      language: 'en',
      downloadDir: tmpDir,
      maxConcurrentDownloads: 3,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
    };

    service = new DownloadService(db, mockManager, () => settings);
  });

  afterEach(async () => {
    await service.stop();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('deletes selected records transactionally without deleting files on disk and preserves queue FK integrity', async () => {
    const fileA = path.join(tmpDir, 'keep-on-disk.zip');
    fs.writeFileSync(fileA, 'important-user-data');

    db.insertDownload(
      makeDbRecord({
        id: 'rec-completed',
        fileName: 'keep-on-disk.zip',
        destination: tmpDir,
        filePath: fileA,
        status: 'completed',
      })
    );
    db.insertDownload(
      makeDbRecord({
        id: 'rec-queued',
        fileName: 'queued.zip',
        destination: tmpDir,
        filePath: path.join(tmpDir, 'queued.zip'),
        status: 'queued',
      })
    );
    db.enqueueDownload('rec-queued', 0);

    db.insertDownload(
      makeDbRecord({
        id: 'rec-failed',
        fileName: 'failed.zip',
        destination: tmpDir,
        filePath: path.join(tmpDir, 'failed.zip'),
        status: 'failed',
      })
    );

    const res = await service.bulkDeleteDownloads(['rec-completed', 'rec-queued']);
    expect(res).toEqual({ success: true, affectedCount: 2 });

    // Disk file must remain untouched!
    expect(fs.existsSync(fileA)).toBe(true);
    expect(fs.readFileSync(fileA, 'utf8')).toBe('important-user-data');

    // Queue FK cascade deleted queue row; failed record untouched
    expect(db.getQueuedDownloads()).toHaveLength(0);
    expect(db.listDownloads().map((d) => d.id)).toEqual(['rec-failed']);
  });

  it('clears completed and failed records separately and bulk cancels active downloads', async () => {
    db.insertDownload(makeDbRecord({ id: 'c1', status: 'completed' }));
    db.insertDownload(makeDbRecord({ id: 'c2', status: 'completed' }));
    db.insertDownload(makeDbRecord({ id: 'f1', status: 'failed' }));
    db.insertDownload(makeDbRecord({ id: 'a1', gid: 'gid-a1', status: 'active' }));

    const cancelRes = await service.bulkCancelDownloads(['a1', 'c1']);
    expect(cancelRes).toEqual({ success: true, affectedCount: 1 });
    expect(mockRpc.forceRemove).toHaveBeenCalledWith('gid-a1');
    expect(db.getDownloadById('a1')?.status).toBe('removed');

    const clearedCompleted = service.clearCompletedDownloads();
    expect(clearedCompleted).toEqual({ success: true, affectedCount: 2 });
    expect(db.getDownloadById('c1')).toBeNull();
    expect(db.getDownloadById('c2')).toBeNull();

    const clearedFailed = service.clearFailedDownloads();
    expect(clearedFailed).toEqual({ success: true, affectedCount: 1 });
    expect(db.getDownloadById('f1')).toBeNull();
    expect(db.getDownloadById('a1')?.status).toBe('removed');
  });

  it('rejects invalid bulk IPC payloads cleanly', async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const fakeIpcMain = {
      handle: (channel: string, listener: (...args: unknown[]) => unknown) => {
        handlers.set(channel, listener);
      },
    } as unknown as IpcMain;

    registerIpcHandlers({
      authorization: ipcAuthorization,
      ipcMain: fakeIpcMain,
      getDownloadService: () => service,
      getDb: () => db,
      loadSettings: () => ({
        theme: 'dark',
        language: 'en',
        downloadDir: tmpDir,
        maxConcurrentDownloads: 3,
        maxDownloadSpeedKbps: 0,
        autoStartDownloads: true,
        notifyOnComplete: true,
        notifyOnFail: true,
        minimizeToTray: false,
      }),
      saveSettings: () => true,
      windowControls: {
        minimize: vi.fn(),
        maximize: vi.fn(),
        close: vi.fn(),
        isMaximized: () => false,
        selectDirectory: async () => null,
      },
      shellControls: {
        openExternal: vi.fn(async () => {}),
        openPath: vi.fn(async () => ''),
        showItemInFolder: vi.fn(),
      },
    });

    await expect(handlers.get('downloads:bulkDelete')!(trustedIpcEvent, [])).rejects.toThrow(/At least one/);
    await expect(handlers.get('downloads:bulkDelete')!(trustedIpcEvent, 'not-an-array')).rejects.toThrow();
    await expect(handlers.get('downloads:bulkDelete')!(trustedIpcEvent, ['../bad-id'])).rejects.toThrow();
    await expect(handlers.get('downloads:bulkCancel')!(trustedIpcEvent, [123])).rejects.toThrow();
  });
});
