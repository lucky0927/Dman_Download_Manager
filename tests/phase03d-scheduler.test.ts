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
import { DownloadSchedulerService } from '../electron/services/scheduler/download-scheduler';
import { registerIpcHandlers } from '../electron/main/ipc-handlers';
import type { Aria2RpcClientInterface, Aria2TaskStatus } from '../electron/services/download/download-types';
import type { AppSettings } from '../electron/types/ipc';

function createMockRpc(): Aria2RpcClientInterface {
  let gidCounter = 1;
  return {
    getVersion: vi.fn(async () => ({ version: '1.37.0', enabledFeatures: ['BitTorrent', 'FTP'] })),
    getGlobalStat: vi.fn(async () => ({
      downloadSpeed: '0',
      uploadSpeed: '0',
      numActive: '0',
      numWaiting: '0',
      numStopped: '0',
      numStoppedTotal: '0',
    })),
    addUri: vi.fn(async () => `gid-${gidCounter++}`),
    addTorrent: vi.fn(async () => `gid-${gidCounter++}`),
    pause: vi.fn(async (gid: string) => gid),
    forcePause: vi.fn(async (gid: string) => gid),
    pauseAll: vi.fn(async () => 'OK'),
    forcePauseAll: vi.fn(async () => 'OK'),
    unpause: vi.fn(async (gid: string) => gid),
    unpauseAll: vi.fn(async () => 'OK'),
    remove: vi.fn(async (gid: string) => gid),
    forceRemove: vi.fn(async (gid: string) => gid),
    removeDownloadResult: vi.fn(async () => 'OK'),
    tellStatus: vi.fn(
      async (gid: string): Promise<Aria2TaskStatus> => ({
        gid,
        status: 'active',
        totalLength: '1000',
        completedLength: '100',
        uploadLength: '0',
        downloadSpeed: '100',
        uploadSpeed: '0',
        dir: '/tmp',
        files: [],
      })
    ),
    tellActive: vi.fn(async () => []),
    tellWaiting: vi.fn(async () => []),
    tellStopped: vi.fn(async () => []),
    getFiles: vi.fn(async () => []),
    getPeers: vi.fn(async () => []),
    getServers: vi.fn(async () => []),
    changeOption: vi.fn(async () => 'OK'),
    changeGlobalOption: vi.fn(async () => 'OK'),
    getOption: vi.fn(async () => ({})),
    shutdown: vi.fn(async () => 'OK'),
    forceShutdown: vi.fn(async () => 'OK'),
  };
}

function createMockAria2Manager(rpc: Aria2RpcClientInterface): Aria2Manager {
  return {
    isConnected: () => true,
    getVersionString: () => 'aria2 1.37.0',
    isFtpSupported: () => true,
    isBitTorrentSupported: () => true,
    getLastError: () => null,
    getRpcClient: () => rpc,
    start: vi.fn(async () => true),
    stop: vi.fn(async () => {}),
    updateOptions: vi.fn(),
  } as unknown as Aria2Manager;
}

const SAMPLE_HASH = '0123456789abcdef0123456789abcdef01234567';

describe('Phase 03D - Persistent Download Scheduler', () => {
  let tmpDir: string;
  let dbFile: string;
  let db: DatabaseService;
  let rpc: Aria2RpcClientInterface;
  let downloadService: DownloadService;
  let scheduler: DownloadSchedulerService;
  let settings: AppSettings;
  let notifications: { title: string; body: string }[];

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-03d-sched-'));
    dbFile = path.join(tmpDir, 'downloadhub.db');
    db = new DatabaseService(dbFile);
    settings = {
      theme: 'dark',
      language: 'en',
      downloadDir: tmpDir,
      maxConcurrentDownloads: 3,
      maxDownloadSpeedKbps: 0,
      maxUploadSpeedKbps: 0,
      activeBandwidthProfileId: 'unlimited',
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
      closeToTrayConfirmed: false,
      aria2BinaryPath: '',
      browserHomePage: 'https://archive.org',
      browserSearchEngine: 'duckduckgo',
    };
    db.saveSettings(settings);
    notifications = [];

    rpc = createMockRpc();
    const aria2 = createMockAria2Manager(rpc);
    downloadService = new DownloadService(db, aria2, () => db.getSettings(settings));
    scheduler = new DownloadSchedulerService(
      db,
      downloadService,
      tmpDir,
      {
        getSettings: () => db.getSettings(settings),
        showNotification: (title, body) => notifications.push({ title, body }),
      },
      { checkIntervalMs: 60_000 }
    );
  });

  afterEach(() => {
    scheduler.stop();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('validates URL/magnet & future time, edits, and cancels scheduled downloads', () => {
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    expect(() =>
      scheduler.createSchedule({ url: 'file:///etc/passwd', scheduledAt: futureIso })
    ).toThrow(/Unsupported protocol/i);
    expect(() =>
      scheduler.createSchedule({
        url: 'https://example.com/test.zip',
        scheduledAt: new Date(Date.now() - 5000).toISOString(),
      })
    ).toThrow(/future/i);

    const httpSched = scheduler.createSchedule({
      url: 'https://example.com/distro.iso',
      scheduledAt: futureIso,
      maxSpeedLimitKbps: 1024,
    });
    expect(httpSched.sourceType).toBe('http');
    expect(httpSched.name).toBe('distro.iso');
    expect(httpSched.status).toBe('scheduled');

    const newFutureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const edited = scheduler.updateSchedule(httpSched.id, {
      name: 'Ubuntu Distro ISO',
      scheduledAt: newFutureIso,
      maxSpeedLimitKbps: 2048,
    });
    expect(edited?.name).toBe('Ubuntu Distro ISO');
    expect(edited?.maxSpeedLimitKbps).toBe(2048);

    const magnetSched = scheduler.createSchedule({
      url: `magnet:?xt=urn:btih:${SAMPLE_HASH}&dn=OpenAssetBundle`,
      scheduledAt: futureIso,
    });
    expect(magnetSched.sourceType).toBe('magnet');
    expect(magnetSched.name).toBe('OpenAssetBundle');

    const cancelled = scheduler.cancelSchedule(httpSched.id);
    expect(cancelled?.status).toBe('cancelled');
    expect(() => scheduler.updateSchedule(httpSched.id, { name: 'Nope' })).toThrow(/Cannot edit/);
  });

  it('dispatches due HTTP & Magnet schedules once, updates lifecycle status, and fires notifications', async () => {
    const pastDue = new Date(Date.now() - 10_000).toISOString();
    const httpSched = scheduler.createSchedule(
      {
        url: 'https://example.com/archive.tar.gz',
        scheduledAt: pastDue,
        maxSpeedLimitKbps: 500,
      },
      false
    );
    const magnetSched = scheduler.createSchedule(
      {
        url: `magnet:?xt=urn:btih:${SAMPLE_HASH}&dn=LegalDataset`,
        scheduledAt: pastDue,
        maxUploadLimitKbps: 128,
      },
      false
    );

    const addSpy = vi.spyOn(downloadService, 'addDownload');
    const magnetSpy = vi.spyOn(downloadService, 'addTorrentDownload');

    // Fire concurrent checkDueSchedules calls: atomic SQLite claim prevents duplicate dispatch
    const [r1, r2] = await Promise.all([
      scheduler.checkDueSchedules(new Date()),
      scheduler.checkDueSchedules(new Date()),
    ]);
    expect(r1.length + r2.length).toBe(2);
    expect(addSpy).toHaveBeenCalledTimes(1);
    expect(magnetSpy).toHaveBeenCalledTimes(1);

    // Subsequent check does not re-dispatch already-started items
    const r3 = await scheduler.checkDueSchedules(new Date());
    expect(r3.length).toBe(0);

    const httpAfter = db.getScheduleById(httpSched.id)!;
    const magnetAfter = db.getScheduleById(magnetSched.id)!;
    expect(httpAfter.status).toBe('downloading');
    expect(httpAfter.downloadId).toBeTruthy();
    expect(magnetAfter.status).toBe('downloading');
    expect(magnetAfter.downloadId).toBeTruthy();

    // Completion notification
    const dlRecord = db.getDownloadById(httpAfter.downloadId!)!;
    scheduler.handleDownloadLifecycleEvent({ type: 'completed', download: dlRecord });
    expect(db.getScheduleById(httpSched.id)?.status).toBe('completed');
    expect(notifications.some((n) => n.title.includes('Completed'))).toBe(true);

    // Failure notification
    const magRecord = db.getDownloadById(magnetAfter.downloadId!)!;
    scheduler.handleDownloadLifecycleEvent({
      type: 'failed',
      download: { ...magRecord, errorMessage: 'Tracker timeout' },
    });
    expect(db.getScheduleById(magnetSched.id)?.status).toBe('failed');
    expect(db.getScheduleById(magnetSched.id)?.errorMessage).toBe('Tracker timeout');
    expect(notifications.some((n) => n.title.includes('Failed'))).toBe(true);
  });

  it('marks schedule failed on dispatch failure and recovers interrupted starting rows across restart', async () => {
    const pastDue = new Date(Date.now() - 10_000).toISOString();
    const sFail = scheduler.createSchedule(
      { url: 'https://example.com/broken.zip', scheduledAt: pastDue },
      false
    );

    vi.spyOn(downloadService, 'addDownload').mockRejectedValueOnce(new Error('Disk full'));
    await scheduler.checkDueSchedules(new Date());

    const failedSched = db.getScheduleById(sFail.id)!;
    expect(failedSched.status).toBe('failed');
    expect(failedSched.errorMessage).toContain('Disk full');

    // Simulate a row stuck in 'starting' due to sudden crash before restart
    const sCrash = scheduler.createSchedule(
      { url: 'https://example.com/recover.zip', scheduledAt: pastDue },
      false
    );
    db.claimDueSchedules(new Date().toISOString());
    expect(db.getScheduleById(sCrash.id)?.status).toBe('starting');

    scheduler.stop();
    db.close();

    // Reopen DB and start fresh scheduler -> recovers stuck row & executes due task
    db = new DatabaseService(dbFile);
    const rpc2 = createMockRpc();
    const aria2_2 = createMockAria2Manager(rpc2);
    const dl2 = new DownloadService(db, aria2_2, () => db.getSettings(settings));
    scheduler = new DownloadSchedulerService(db, dl2, tmpDir, {
      getSettings: () => db.getSettings(settings),
    });

    await scheduler.start();
    const recovered = db.getScheduleById(sCrash.id)!;
    expect(recovered.status).toBe('downloading');
    expect(recovered.downloadId).toBeTruthy();

    // Verify IPC handler rejects invalid schedule creation
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    registerIpcHandlers({
      authorization: ipcAuthorization,
      ipcMain: {
        handle: (ch: string, fn: (...args: unknown[]) => unknown) => {
          handlers.set(ch, fn);
        },
      } as unknown as IpcMain,
      getDownloadService: () => dl2,
      getSchedulerService: () => scheduler,
      getDb: () => db,
      loadSettings: () => db.getSettings(settings),
      saveSettings: (p) => db.saveSettings(p),
      windowControls: {
        minimize: () => {},
        maximize: () => {},
        close: () => {},
        isMaximized: () => false,
        selectDirectory: async () => null,
      },
      shellControls: {
        openExternal: async () => {},
        openPath: async () => '',
        showItemInFolder: () => {},
      },
    });

    expect(() =>
      handlers.get('scheduler:create')!(trustedIpcEvent, { url: 'ftp://invalid-no-time', scheduledAt: '' })
    ).toThrow();
    const listed = handlers.get('scheduler:list')!(trustedIpcEvent) as unknown[];
    expect(listed.length).toBeGreaterThanOrEqual(2);
  });
});
