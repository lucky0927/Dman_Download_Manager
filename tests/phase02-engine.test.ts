// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DatabaseService,
  DatabaseError,
  deriveFilenameFromUrl,
  inferCategoryFromFilename,
} from '../electron/services/database';
import { Aria2Manager } from '../electron/services/download/aria2-manager';
import { Aria2RpcClient } from '../electron/services/download/aria2-rpc-client';
import { DownloadService } from '../electron/services/download/download-service';
import type {
  Aria2RpcClientInterface,
  Aria2TaskStatus,
} from '../electron/services/download/download-types';
import type { AppSettings, DownloadRecord } from '../electron/types/ipc';

function makeRecord(overrides: Partial<DownloadRecord> = {}): DownloadRecord {
  const now = new Date().toISOString();
  const fileName = overrides.fileName || overrides.name || 'ubuntu.iso';
  const cat = overrides.categoryId || overrides.category || 'games';
  return {
    id: 'dl-1',
    gid: null,
    url: 'https://example.com/ubuntu.iso',
    name: fileName,
    fileName,
    destination: '/tmp/downloads',
    filePath: `/tmp/downloads/${fileName}`,
    category: cat,
    categoryId: cat,
    status: 'queued',
    totalSizeBytes: 1000,
    totalLength: 1000,
    downloadedSizeBytes: 500,
    completedLength: 500,
    speedBytesPerSec: 0,
    downloadSpeed: 0,
    uploadSpeed: 0,
    etaSeconds: 0,
    progressPercent: 50,
    maxConnections: 5,
    maxSpeedLimitKbps: 0,
    maxRetries: 3,
    errorCode: null,
    errorMessage: null,
    queuePosition: null,
    priority: 0,
    createdAt: now,
    startedAt: null,
    completedAt: null,
    updatedAt: now,
    ...overrides,
  };
}

describe('Phase 02 SQLite Database, Migrations & Foreign Keys', () => {
  let db: DatabaseService;
  let tmpDir: string;

  beforeEach(() => {
    db = undefined as unknown as DatabaseService;
    tmpDir = '';
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-db-'));
    db = new DatabaseService(':memory:');
  });

  afterEach(() => {
    (db as DatabaseService | undefined)?.close();
    db = undefined as unknown as DatabaseService;
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = '';
    }
  });

  it('applies migrations and seeds categories and local profile only once', () => {
    expect(db.getAppliedMigrations()).toEqual([1, 2, 3, 4, 5]);

    const categories = db.listCategories();
    expect(categories.map((c) => c.id)).toEqual(
      expect.arrayContaining([
        'videos',
        'audio',
        'images',
        'documents',
        'software',
        'games',
        'archives',
        'other',
      ])
    );
    expect(categories.every((c) => Boolean(c.name && c.icon))).toBe(true);

    const profile = db.getProfile();
    expect(profile.id).toBe('default');
    expect(profile.displayName).toBe('Local User');
    expect(profile.avatar).toBe('D');
  });

  it('enforces foreign key constraints on downloads and cascades download_queue deletion', () => {
    expect(() =>
      db.insertDownload(
        makeRecord({
          id: 'bad-cat-dl',
          category: 'nonexistent' as DownloadRecord['category'],
          categoryId: 'nonexistent' as DownloadRecord['categoryId'],
        })
      )
    ).not.toThrow(); // Service normalizes invalid external category to 'other', verify direct SQL FK below

    // Verify SQLite PRAGMA foreign_keys = ON rejects invalid category_id at SQL layer
    const fileDbPath = path.join(tmpDir, 'fk-test.db');
    const fileDbSvc = new DatabaseService(fileDbPath);
    fileDbSvc.close();

    const raw = new Database(fileDbPath);
    raw.pragma('foreign_keys = ON');
    expect(() =>
      raw
        .prepare(
          `INSERT INTO downloads (
            id, url, file_name, destination, category_id, status, created_at, updated_at
          ) VALUES ('x', 'https://a.com/x', 'x', '/tmp', 'missing_cat', 'queued', '2026-01-01', '2026-01-01')`
        )
        .run()
    ).toThrow(/FOREIGN KEY constraint failed/);
    raw.close();

    // Cascade delete from downloads -> download_queue
    db.insertDownload(makeRecord({ id: 'dl-cascade', status: 'queued' }));
    db.enqueueDownload('dl-cascade', 1);
    expect(db.getQueuedDownloads()).toHaveLength(1);
    expect(db.deleteDownload('dl-cascade')).toBe(true);
    expect(db.getQueuedDownloads()).toHaveLength(0);
  });

  it('upgrades legacy v1 schema to v2 without losing existing user data', () => {
    const legacyPath = path.join(tmpDir, 'legacy.db');
    const raw = new Database(legacyPath);
    const now = new Date().toISOString();

    raw.exec(`
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations VALUES (1, 'initial_schema', '${now}');
      CREATE TABLE categories (id TEXT PRIMARY KEY, label TEXT NOT NULL, extensions TEXT NOT NULL, created_at TEXT NOT NULL);
      INSERT INTO categories VALUES ('archives', 'Archives', '["zip"]', '${now}');
      CREATE TABLE downloads (
        id TEXT PRIMARY KEY, gid TEXT, name TEXT NOT NULL, url TEXT NOT NULL,
        destination TEXT NOT NULL, file_path TEXT, category TEXT NOT NULL, status TEXT NOT NULL,
        total_size_bytes INTEGER NOT NULL DEFAULT 0, downloaded_size_bytes INTEGER NOT NULL DEFAULT 0,
        speed_bytes_per_sec INTEGER NOT NULL DEFAULT 0, eta_seconds INTEGER NOT NULL DEFAULT 0,
        progress_percent REAL NOT NULL DEFAULT 0, max_connections INTEGER NOT NULL DEFAULT 5,
        max_speed_limit_kbps INTEGER NOT NULL DEFAULT 0, max_retries INTEGER NOT NULL DEFAULT 3,
        error_message TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT
      );
      INSERT INTO downloads VALUES (
        'legacy-1', NULL, 'preserved.zip', 'https://example.com/preserved.zip',
        '/tmp', '/tmp/preserved.zip', 'archives', 'completed', 2048, 2048, 0, 0, 100,
        5, 0, 3, NULL, '${now}', '${now}', '${now}'
      );
      INSERT INTO downloads VALUES (
        'legacy-2', NULL, 'canceled.zip', 'https://example.com/canceled.zip',
        '/tmp', '/tmp/canceled.zip', 'archives', 'canceled', 500, 100, 0, 0, 20,
        5, 0, 3, NULL, '${now}', '${now}', NULL
      );
      CREATE TABLE download_queue (id TEXT PRIMARY KEY, download_id TEXT NOT NULL UNIQUE, position INTEGER NOT NULL, priority INTEGER NOT NULL DEFAULT 0, added_at TEXT NOT NULL);
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
      INSERT INTO settings VALUES ('maxConcurrentDownloads', '4', '${now}');
      CREATE TABLE local_profile (id TEXT PRIMARY KEY, username TEXT NOT NULL, display_name TEXT NOT NULL, avatar_seed TEXT NOT NULL, joined_date TEXT NOT NULL, updated_at TEXT NOT NULL);
      INSERT INTO local_profile VALUES ('default', 'local-user', 'Ravindu', 'R', '${now}', '${now}');
    `);
    raw.close();

    const upgraded = new DatabaseService(legacyPath);
    expect(upgraded.getAppliedMigrations()).toEqual([1, 2, 3, 4, 5]);

    const d1 = upgraded.getDownloadById('legacy-1');
    expect(d1?.fileName).toBe('preserved.zip');
    expect(d1?.status).toBe('completed');
    expect(d1?.totalLength).toBe(2048);

    const d2 = upgraded.getDownloadById('legacy-2');
    expect(d2?.status).toBe('removed');

    expect(upgraded.getProfile().displayName).toBe('Ravindu');
    expect(upgraded.getProfile().avatar).toBe('R');

    const settings = upgraded.getSettings({
      theme: 'dark',
      language: 'en',
      downloadDir: '/tmp',
      maxConcurrentDownloads: 3,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
    });
    expect(settings.maxConcurrentDownloads).toBe(4);
    upgraded.close();

    // Re-opening does not wipe data
    const reopened = new DatabaseService(legacyPath);
    expect(reopened.listDownloads()).toHaveLength(2);
    reopened.close();
  });

  it('persists CRUD, queue ordering, priority, transactions, and stats', () => {
    const defaults: AppSettings = {
      theme: 'dark',
      language: 'en',
      downloadDir: '/tmp/downloads',
      maxConcurrentDownloads: 3,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
    };

    db.saveSettings({ maxConcurrentDownloads: 6, language: 'si' });
    const loaded = db.getSettings(defaults);
    expect(loaded.maxConcurrentDownloads).toBe(6);
    expect(loaded.language).toBe('si');

    const dl1 = makeRecord({ id: 'dl-1', fileName: 'first.zip', status: 'queued' });
    const dl2 = makeRecord({ id: 'dl-2', fileName: 'second.zip', status: 'queued' });
    const dl3 = makeRecord({
      id: 'dl-3',
      fileName: 'done.zip',
      status: 'completed',
      totalLength: 2000,
      totalSizeBytes: 2000,
      completedLength: 2000,
      downloadedSizeBytes: 2000,
      progressPercent: 100,
    });

    db.insertDownload(dl1);
    db.insertDownload(dl2);
    db.insertDownload(dl3);
    db.enqueueDownload('dl-1', 0);
    db.enqueueDownload('dl-2', 0);

    expect(db.getQueuedDownloads().map((d) => d.id)).toEqual(['dl-1', 'dl-2']);
    db.reorderQueue(['dl-2', 'dl-1']);
    expect(db.getQueuedDownloads().map((d) => d.id)).toEqual(['dl-2', 'dl-1']);

    db.setQueuePriority('dl-1', 10);
    expect(db.getQueuedDownloads().map((d) => d.id)).toEqual(['dl-1', 'dl-2']);

    const stats = db.getDownloadStats(1024, 128);
    expect(stats.queuedCount).toBe(2);
    expect(stats.completedCount).toBe(1);
    expect(stats.totalDownloadedBytes).toBe(3000);
    expect(stats.downloadSpeedBytes).toBe(1024);
    expect(stats.uploadSpeedBytes).toBe(128);

    // Transaction rollback test
    expect(() =>
      db.runInTransaction(() => {
        db.updateDownload('dl-1', { fileName: 'rolledback.zip' });
        throw new Error('force rollback');
      })
    ).toThrow(DatabaseError);
    expect(db.getDownloadById('dl-1')?.fileName).toBe('first.zip');

    const cleared = db.clearFinishedHistory();
    expect(cleared).toBe(1);
    expect(db.listDownloads()).toHaveLength(2);
  });

  it('infers filename and media category accurately', () => {
    expect(deriveFilenameFromUrl('https://example.com/releases/app-1.2.3.tar.gz?dl=1')).toBe(
      'app-1.2.3.tar.gz'
    );
    expect(inferCategoryFromFilename('movie.mp4')).toBe('videos');
    expect(inferCategoryFromFilename('installer.deb')).toBe('software');
    expect(inferCategoryFromFilename('bundle.zip')).toBe('archives');
    expect(inferCategoryFromFilename('unknown.xyz')).toBe('other');
  });
});

describe('Phase 02 Aria2RpcClient Security & Validation', () => {
  it('validates GIDs, URIs, and RPC method allowlist', async () => {
    const client = new Aria2RpcClient(6800, 'secret-token-12345678');

    await expect(client.callRpc('aria2.unknownMethod', [])).rejects.toThrow(/Disallowed/);
    await expect(client.pause('')).rejects.toThrow(/Invalid aria2 GID/);
    await expect(client.addUri(['javascript:alert(1)'])).rejects.toThrow(/Unsupported URI protocol/);
    await expect(client.addUri(['not-a-url'])).rejects.toThrow(/Malformed URL/);
  });
});

describe('Phase 02 DownloadService & Queue Manager (Mocked aria2 RPC)', () => {
  let tmpDir: string;
  let db: DatabaseService;
  let service: DownloadService;
  let settings: AppSettings;
  let mockTasks: Map<string, Aria2TaskStatus>;
  let gidCounter: number;
  let mockRpc: Aria2RpcClientInterface;
  let mockManager: Aria2Manager;

  beforeEach(() => {
    db = undefined as unknown as DatabaseService;
    service = undefined as unknown as DownloadService;
    tmpDir = '';
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-svc-'));
    db = new DatabaseService(':memory:');
    mockTasks = new Map();
    gidCounter = 1;

    settings = {
      theme: 'dark',
      language: 'en',
      downloadDir: tmpDir,
      maxConcurrentDownloads: 2,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
    };

    mockRpc = {
      getVersion: vi.fn(async () => ({ version: '1.37.0', enabledFeatures: ['HTTPS', 'FTP'] })),
      getGlobalStat: vi.fn(async () => ({
        downloadSpeed: '2048',
        uploadSpeed: '0',
        numActive: String([...mockTasks.values()].filter((t) => t.status === 'active').length),
        numWaiting: '0',
        numStopped: '0',
        numStoppedTotal: '0',
      })),
      addUri: vi.fn(async (uris, options) => {
        const gid = `gid-${gidCounter++}`;
        mockTasks.set(gid, {
          gid,
          status: 'active',
          totalLength: '10000',
          completedLength: '0',
          uploadLength: '0',
          downloadSpeed: '2048',
          uploadSpeed: '0',
          dir: options?.dir || tmpDir,
          files: [{ index: '1', path: path.join(options?.dir || tmpDir, options?.out || 'file.bin'), length: '10000', completedLength: '0', selected: 'true', uris: [{ uri: uris[0], status: 'used' }] }],
        });
        return gid;
      }),
      pause: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (t) t.status = 'paused';
        return gid;
      }),
      forcePause: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (t) t.status = 'paused';
        return gid;
      }),
      pauseAll: vi.fn(async () => 'OK'),
      forcePauseAll: vi.fn(async () => {
        for (const t of mockTasks.values()) {
          if (t.status === 'active' || t.status === 'waiting') t.status = 'paused';
        }
        return 'OK';
      }),
      unpause: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (!t) throw new Error('GID not found');
        t.status = 'active';
        return gid;
      }),
      unpauseAll: vi.fn(async () => 'OK'),
      remove: vi.fn(async (gid) => gid),
      forceRemove: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (t) t.status = 'removed';
        return gid;
      }),
      removeDownloadResult: vi.fn(async (gid) => {
        mockTasks.delete(gid);
        return 'OK';
      }),
      tellStatus: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (!t) throw new Error('Not found');
        return t;
      }),
      tellActive: vi.fn(async () => [...mockTasks.values()].filter((t) => t.status === 'active')),
      tellWaiting: vi.fn(async () => [...mockTasks.values()].filter((t) => t.status === 'waiting')),
      tellStopped: vi.fn(async () =>
        [...mockTasks.values()].filter((t) => ['complete', 'error', 'removed'].includes(t.status))
      ),
      addTorrent: vi.fn(async () => `gid-${gidCounter++}`),
      getFiles: vi.fn(async () => []),
      getPeers: vi.fn(async () => []),
      getServers: vi.fn(async () => []),
      changeOption: vi.fn(async () => 'OK'),
      changeGlobalOption: vi.fn(async () => 'OK'),
      getOption: vi.fn(async () => ({})),
      shutdown: vi.fn(async () => 'OK'),
      forceShutdown: vi.fn(async () => 'OK'),
    };

    mockManager = {
      isConnected: () => true,
      getVersionString: () => 'aria2 1.37.0',
      isFtpSupported: () => true,
      isBitTorrentSupported: () => true,
      getLastError: () => null,
      getRpcClient: () => mockRpc,
      start: vi.fn(async () => true),
      stop: vi.fn(async () => {}),
      updateOptions: vi.fn(),
    } as unknown as Aria2Manager;

    service = new DownloadService(db, mockManager, () => settings);
  });

  afterEach(async () => {
    await (service as DownloadService | undefined)?.stop();
    service = undefined as unknown as DownloadService;
    (db as DatabaseService | undefined)?.close();
    db = undefined as unknown as DatabaseService;
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = '';
    }
  });

  it('adds, pauses, resumes, cancels, and retries downloads cleanly', async () => {
    const added = await service.addDownload({
      url: 'https://example.com/app.zip',
      filename: 'app.zip',
      startImmediately: true,
    });
    expect(added.status).toBe('active');
    expect(added.gid).toBe('gid-1');

    const paused = await service.pauseDownload(added.id);
    expect(paused?.status).toBe('paused');
    expect(mockRpc.forcePause).toHaveBeenCalledWith('gid-1');

    const resumed = await service.resumeDownload(added.id);
    expect(resumed?.status).toBe('active');
    expect(mockRpc.unpause).toHaveBeenCalledWith('gid-1');

    const canceled = await service.cancelDownload(added.id);
    expect(canceled?.status).toBe('removed');
    expect(mockRpc.forceRemove).toHaveBeenCalledWith('gid-1');

    const retried = await service.retryDownload(added.id);
    expect(retried?.status).toBe('active');
    expect(retried?.gid).toBe('gid-2');
  });

  it('rejects invalid URLs, unsupported protocols, and duplicate active downloads', async () => {
    await expect(service.addDownload({ url: 'not-a-valid-url' })).rejects.toThrow(/Invalid download URL/);
    await expect(service.addDownload({ url: 'file:///etc/passwd' })).rejects.toThrow(/Unsupported protocol/);

    await service.addDownload({
      url: 'https://example.com/same.iso',
      destination: tmpDir,
      startImmediately: true,
    });
    await expect(
      service.addDownload({
        url: 'https://example.com/same.iso',
        destination: tmpDir,
        startImmediately: true,
      })
    ).rejects.toThrow(/already active/);
  });

  it('handles aria2 RPC failure and updates record with error code and message', async () => {
    const added = await service.addDownload({
      url: 'https://example.com/missing.zip',
      startImmediately: true,
    });

    const task = mockTasks.get(added.gid!)!;
    task.status = 'error';
    task.errorCode = '3';
    task.errorMessage = 'Resource not found';

    await service.syncWithAria2();
    const updated = service.getDownloadById(added.id);
    expect(updated?.status).toBe('failed');
    expect(updated?.errorCode).toBe('3');
    expect(updated?.errorMessage).toContain('404');
  });

  it('enforces concurrency limits, queue ordering, pause/resume queue, and pauseAll/resumeAll', async () => {
    const d1 = await service.addDownload({ url: 'https://example.com/1.bin', startImmediately: true });
    const d2 = await service.addDownload({ url: 'https://example.com/2.bin', startImmediately: true });
    const d3 = await service.addDownload({ url: 'https://example.com/3.bin', startImmediately: true });
    const d4 = await service.addDownload({ url: 'https://example.com/4.bin', startImmediately: true });

    // Concurrency limit = 2
    expect(d1.status).toBe('active');
    expect(d2.status).toBe('active');
    expect(d3.status).toBe('queued');
    expect(d4.status).toBe('queued');

    // Reorder queue
    service.reorderQueue([d4.id, d3.id]);
    expect(service.getQueueState().items.map((i) => i.id)).toEqual([d4.id, d3.id]);

    // Pause queue -> completing d1 should NOT start d4 yet
    service.pauseQueue();
    mockTasks.get(d1.gid!)!.status = 'complete';
    await service.syncWithAria2();
    expect(service.getDownloadById(d1.id)?.status).toBe('completed');
    expect(service.getDownloadById(d4.id)?.status).toBe('queued');

    // Resume queue -> d4 starts immediately
    await service.resumeQueue();
    expect(service.getDownloadById(d4.id)?.status).toBe('active');
    expect(service.getDownloadById(d3.id)?.status).toBe('queued');

    // Pause All & Resume All (respects limit=2)
    await service.pauseAllDownloads();
    expect(service.getDownloadById(d2.id)?.status).toBe('paused');
    expect(service.getDownloadById(d4.id)?.status).toBe('paused');

    await service.resumeAllDownloads();
    const activeAfterResume = service
      .getDownloads()
      .filter((d) => d.status === 'active' || d.status === 'waiting');
    expect(activeAfterResume.length).toBeLessThanOrEqual(2);
  });

  it('recovers interrupted active downloads as paused and preserves completed history on restart', async () => {
    const dbPath = path.join(tmpDir, 'restart.db');
    const db1 = new DatabaseService(dbPath);
    const svc1 = new DownloadService(db1, mockManager, () => settings);

    const completedItem = await svc1.addDownload({
      url: 'https://example.com/done.iso',
      startImmediately: true,
    });
    mockTasks.get(completedItem.gid!)!.status = 'complete';
    await svc1.syncWithAria2();

    const activeItem = await svc1.addDownload({
      url: 'https://example.com/interrupted.iso',
      startImmediately: true,
    });
    const queuedItem = await svc1.addDownload({
      url: 'https://example.com/queued.iso',
      startImmediately: false,
    });

    await svc1.stop();
    db1.close();

    // Simulate brand new aria2 process (empty task map) on app restart
    mockTasks.clear();
    const db2 = new DatabaseService(dbPath);
    const svc2 = new DownloadService(db2, mockManager, () => ({
      ...settings,
      autoStartDownloads: false,
    }));
    await svc2.reconcileOnRestart(true);

    expect(svc2.getDownloadById(activeItem.id)?.status).toBe('paused');
    expect(svc2.getDownloadById(activeItem.id)?.gid).toBeNull();
    expect(svc2.getDownloadById(queuedItem.id)?.status).toBe('queued');
    expect(svc2.getDownloadById(completedItem.id)?.status).toBe('completed');

    await svc2.stop();
    db2.close();
  });
});
