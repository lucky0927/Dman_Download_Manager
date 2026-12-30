import { ipcAuthorization, trustedIpcEvent } from './helpers/ipc';
// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { IpcMain, MenuItemConstructorOptions } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseService } from '../electron/services/database';
import { Aria2Manager } from '../electron/services/download/aria2-manager';
import { DownloadService } from '../electron/services/download/download-service';
import { BandwidthService } from '../electron/services/bandwidth/bandwidth-service';
import { TrayManager, type TrayAdapter } from '../electron/services/tray/tray-manager';
import { registerIpcHandlers } from '../electron/main/ipc-handlers';
import type { Aria2RpcClientInterface, Aria2TaskStatus } from '../electron/services/download/download-types';
import type { AppSettings } from '../electron/types/ipc';

function createMockRpc(): Aria2RpcClientInterface & {
  globalOptionsHistory: Record<string, string>[];
  taskOptionsHistory: { gid: string; options: Record<string, string> }[];
} {
  let gidCounter = 1;
  const globalOptionsHistory: Record<string, string>[] = [];
  const taskOptionsHistory: { gid: string; options: Record<string, string> }[] = [];

  return {
    globalOptionsHistory,
    taskOptionsHistory,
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
        totalLength: '10000',
        completedLength: '2500',
        uploadLength: '0',
        downloadSpeed: '1024',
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
    changeOption: vi.fn(async (gid: string, options: Record<string, string>) => {
      taskOptionsHistory.push({ gid, options });
      return 'OK';
    }),
    changeGlobalOption: vi.fn(async (options: Record<string, string>) => {
      globalOptionsHistory.push(options);
      return 'OK';
    }),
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

describe('Phase 03D - System Tray & Bandwidth Management', () => {
  let tmpDir: string;
  let dbFile: string;
  let db: DatabaseService;
  let settings: AppSettings;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-03d-tb-'));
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
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('TrayManager', () => {
    it('builds tray menu actions, dynamic tooltip, one-time close notice, restore, and quit', async () => {
      let visible = true;
      let minimized = false;
      const winMock = {
        isDestroyed: () => false,
        isVisible: () => visible,
        isMinimized: () => minimized,
        hide: vi.fn(() => {
          visible = false;
        }),
        show: vi.fn(() => {
          visible = true;
        }),
        restore: vi.fn(() => {
          minimized = false;
        }),
        focus: vi.fn(),
      };

      let lastTooltip = '';
      let lastTemplate: MenuItemConstructorOptions[] = [];
      const listeners = new Map<string, ((...args: unknown[]) => void)[]>();
      const trayAdapter: TrayAdapter = {
        setToolTip: vi.fn((tip: string) => {
          lastTooltip = tip;
        }),
        setContextMenu: vi.fn(),
        on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
          const list = listeners.get(event) ?? [];
          list.push(listener);
          listeners.set(event, list);
        }),
        isDestroyed: () => false,
        destroy: vi.fn(),
      };

      const onPauseAll = vi.fn();
      const onResumeAll = vi.fn();
      const onNavigateSection = vi.fn();
      const onQuitApp = vi.fn();
      const showNotification = vi.fn();

      const trayManager = new TrayManager(
        {
          getMainWindow: () => winMock as unknown as Electron.BrowserWindow,
          getSettings: () => db.getSettings(settings),
          saveSettings: (patch) => db.saveSettings(patch),
          onPauseAll,
          onResumeAll,
          onNavigateSection,
          onQuitApp,
        },
        {
          createTray: () => trayAdapter,
          loadImage: () => ({} as Electron.NativeImage),
          buildMenu: (template) => {
            lastTemplate = template;
            return {} as Electron.Menu;
          },
          showNotification,
          iconSearchPaths: [],
        }
      );

      expect(trayManager.initialize()).toBe(true);
      expect(trayManager.isActive()).toBe(true);
      expect(lastTooltip).toBe('DownloadHub • Idle');
      expect(lastTemplate.map((item) => item.label).filter(Boolean)).toEqual(
        expect.arrayContaining([
          'Open DownloadHub',
          'Hide Window',
          'Pause All Downloads',
          'Resume All Downloads',
          'Open Downloads',
          'Open Settings',
          'Quit DownloadHub',
        ])
      );

      // Update tooltip dynamically on stats change
      trayManager.updateStats({
        activeCount: 2,
        waitingCount: 0,
        queuedCount: 1,
        pausedCount: 0,
        completedCount: 0,
        failedCount: 0,
        removedCount: 0,
        totalDownloadedBytes: 0,
        downloadSpeedBytes: 2 * 1024 * 1024,
        uploadSpeedBytes: 0,
      });
      expect(lastTooltip).toContain('Active: 2');
      expect(lastTooltip).toContain('2.00 MB/s');

      // When minimizeToTray is disabled, closing does not hide
      const closeDisabled = { preventDefault: vi.fn() };
      expect(
        trayManager.handleWindowClose(
          closeDisabled as unknown as Electron.Event,
          winMock as unknown as Electron.BrowserWindow
        )
      ).toBe(false);
      expect(closeDisabled.preventDefault).not.toHaveBeenCalled();

      // Enable minimizeToTray -> first close prevents default, hides window, notifies ONCE
      db.saveSettings({ minimizeToTray: true });
      const firstClose = { preventDefault: vi.fn() };
      expect(
        trayManager.handleWindowClose(
          firstClose as unknown as Electron.Event,
          winMock as unknown as Electron.BrowserWindow
        )
      ).toBe(true);
      expect(firstClose.preventDefault).toHaveBeenCalledTimes(1);
      expect(winMock.hide).toHaveBeenCalledTimes(1);
      expect(showNotification).toHaveBeenCalledTimes(1);
      expect(db.getSettings(settings).closeToTrayConfirmed).toBe(true);

      // Restore via tray click
      listeners.get('click')?.forEach((cb) => cb());
      expect(winMock.show).toHaveBeenCalledTimes(1);
      expect(winMock.focus).toHaveBeenCalledTimes(1);

      // Second close does NOT repeat notice
      const secondClose = { preventDefault: vi.fn() };
      expect(
        trayManager.handleWindowClose(
          secondClose as unknown as Electron.Event,
          winMock as unknown as Electron.BrowserWindow
        )
      ).toBe(true);
      expect(showNotification).toHaveBeenCalledTimes(1);

      // Menu item actions
      lastTemplate.find((i) => i.label === 'Pause All Downloads')?.click?.(
        {} as Electron.MenuItem,
        undefined,
        {} as Electron.KeyboardEvent
      );
      lastTemplate.find((i) => i.label === 'Resume All Downloads')?.click?.(
        {} as Electron.MenuItem,
        undefined,
        {} as Electron.KeyboardEvent
      );
      lastTemplate.find((i) => i.label === 'Open Downloads')?.click?.(
        {} as Electron.MenuItem,
        undefined,
        {} as Electron.KeyboardEvent
      );
      lastTemplate.find((i) => i.label === 'Open Settings')?.click?.(
        {} as Electron.MenuItem,
        undefined,
        {} as Electron.KeyboardEvent
      );
      expect(onPauseAll).toHaveBeenCalledTimes(1);
      expect(onResumeAll).toHaveBeenCalledTimes(1);
      expect(onNavigateSection).toHaveBeenNthCalledWith(1, 'library');
      expect(onNavigateSection).toHaveBeenNthCalledWith(2, 'settings');

      // Quit allows close and triggers quit callback
      lastTemplate.find((i) => i.label === 'Quit DownloadHub')?.click?.(
        {} as Electron.MenuItem,
        undefined,
        {} as Electron.KeyboardEvent
      );
      expect(onQuitApp).toHaveBeenCalledTimes(1);
      const afterQuitClose = { preventDefault: vi.fn() };
      expect(
        trayManager.handleWindowClose(
          afterQuitClose as unknown as Electron.Event,
          winMock as unknown as Electron.BrowserWindow
        )
      ).toBe(false);
    });

    it('falls back safely when tray creation fails in unsupported session', () => {
      const trayManager = new TrayManager(
        {
          getMainWindow: () => null,
          getSettings: () => ({ ...settings, minimizeToTray: true }),
          saveSettings: () => true,
          onPauseAll: () => {},
          onResumeAll: () => {},
          onNavigateSection: () => {},
          onQuitApp: () => {},
        },
        {
          loadImage: () => ({} as Electron.NativeImage),
          createTray: () => {
            throw new Error('StatusNotifier not registered');
          },
          iconSearchPaths: [],
        }
      );

      expect(trayManager.initialize()).toBe(false);
      expect(trayManager.isActive()).toBe(false);
      expect(trayManager.getStatus().supported).toBe(false);
      expect(trayManager.getStatus().error).toContain('StatusNotifier not registered');

      // Must NOT trap window hidden when tray failed
      const event = { preventDefault: vi.fn() };
      expect(
        trayManager.handleWindowClose(
          event as unknown as Electron.Event,
          {} as Electron.BrowserWindow
        )
      ).toBe(false);
      expect(event.preventDefault).not.toHaveBeenCalled();
    });
  });

  describe('BandwidthService & Per-Download Speed Limits', () => {
    it('seeds built-in profiles, activates global dl/ul limits via aria2, and persists across restart', async () => {
      const rpc = createMockRpc();
      const aria2 = createMockAria2Manager(rpc);

      const dlService = new DownloadService(db, aria2, () => db.getSettings(settings));
      const bwService = new BandwidthService(db, {
        getSettings: () => db.getSettings(settings),
        saveSettings: async (patch) => {
          await dlService.applyGlobalBandwidthLimits(patch.maxDownloadSpeedKbps ?? 0, patch.maxUploadSpeedKbps ?? 0);
          return db.saveSettings(patch);
        },
      });

      const initial = bwService.getSnapshot();
      expect(initial.profiles.map((p) => p.id)).toEqual(
        expect.arrayContaining(['unlimited', 'high-speed', 'normal', 'limited'])
      );

      // Activate Normal preset
      const afterNormal = await bwService.activateProfile('normal');
      expect(afterNormal.activeProfileId).toBe('normal');
      expect(afterNormal.maxDownloadSpeedKbps).toBe(2048);
      expect(afterNormal.maxUploadSpeedKbps).toBe(512);
      expect(rpc.globalOptionsHistory.at(-1)).toEqual({
        'max-overall-download-limit': '2048K',
        'max-overall-upload-limit': '512K',
      });

      // Create custom profile and activate it
      const withCustom = await bwService.createProfile({
        name: 'Office Hours',
        maxDownloadKbps: 1500,
        maxUploadKbps: 256,
        maxConnections: 4,
      });
      const custom = withCustom.profiles.find((p) => p.name === 'Office Hours')!;
      expect(custom).toBeDefined();
      expect(custom.isBuiltin).toBe(false);

      await bwService.activateProfile(custom.id);
      expect(rpc.globalOptionsHistory.at(-1)).toEqual({
        'max-overall-download-limit': '1500K',
        'max-overall-upload-limit': '256K',
      });

      // Deleting the currently active profile is prevented
      await expect(bwService.deleteProfile(custom.id)).rejects.toThrow(/currently active/i);

      // Editing active custom profile updates live aria2 global options immediately
      await bwService.updateProfile(custom.id, { maxDownloadKbps: 3000, maxUploadKbps: 400 });
      expect(rpc.globalOptionsHistory.at(-1)).toEqual({
        'max-overall-download-limit': '3000K',
        'max-overall-upload-limit': '400K',
      });

      // Switch to Unlimited removes limits ('0')
      const afterUnlimited = await bwService.activateProfile('unlimited');
      expect(afterUnlimited.activeProfileId).toBe('unlimited');
      expect(rpc.globalOptionsHistory.at(-1)).toEqual({
        'max-overall-download-limit': '0',
        'max-overall-upload-limit': '0',
      });

      // Deleting inactive custom profile succeeds; built-in stays protected
      await bwService.deleteProfile(custom.id);
      expect(bwService.getSnapshot().profiles.some((p) => p.id === custom.id)).toBe(false);
      await expect(bwService.deleteProfile('normal')).rejects.toThrow(/Built-in/i);

      // Verify persistence across DB reopen
      await bwService.activateProfile('limited');
      db.close();
      db = new DatabaseService(dbFile);
      const reopened = db.getSettings(settings);
      expect(reopened.activeBandwidthProfileId).toBe('limited');
      expect(reopened.maxDownloadSpeedKbps).toBe(512);
      expect(reopened.maxUploadSpeedKbps).toBe(128);
    });

    it('updates per-download limits on HTTP & torrent tasks and enforces IPC validation', async () => {
      const rpc = createMockRpc();
      const aria2 = createMockAria2Manager(rpc);

      const dlService = new DownloadService(db, aria2, () => db.getSettings(settings));
      const bwService = new BandwidthService(db, {
        getSettings: () => db.getSettings(settings),
        saveSettings: async (patch) => {
          await dlService.applyGlobalBandwidthLimits(patch.maxDownloadSpeedKbps ?? 0, patch.maxUploadSpeedKbps ?? 0);
          return db.saveSettings(patch);
        },
      });

      const httpRecord = await dlService.addDownload({
        url: 'https://example.com/archive.zip',
        destination: tmpDir,
        startImmediately: true,
      });

      const updatedHttp = await dlService.updateDownloadLimits(httpRecord.id, {
        maxSpeedLimitKbps: 750,
        maxConnections: 6,
      });
      expect(updatedHttp?.maxSpeedLimitKbps).toBe(750);
      expect(updatedHttp?.maxConnections).toBe(6);
      expect(rpc.taskOptionsHistory.at(-1)).toEqual({
        gid: httpRecord.gid,
        options: {
          'max-download-limit': '750K',
          'max-connection-per-server': '6',
          split: '6',
        },
      });

      // Validate IPC handlers reject bad payloads
      const handlers = new Map<string, (...args: unknown[]) => Promise<unknown> | unknown>();
      const fakeIpc = {
        handle: (channel: string, fn: (...args: unknown[]) => Promise<unknown> | unknown) => {
          handlers.set(channel, fn);
        },
      };
      registerIpcHandlers({
      authorization: ipcAuthorization,
        ipcMain: fakeIpc as unknown as IpcMain,
        getDownloadService: () => dlService,
        getBandwidthService: () => bwService,
        getDb: () => db,
        loadSettings: () => db.getSettings(settings),
        saveSettings: async (patch) => {
          await dlService.applyGlobalBandwidthLimits(patch.maxDownloadSpeedKbps ?? 0, patch.maxUploadSpeedKbps ?? 0);
          return db.saveSettings(patch);
        },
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

      await expect(
        handlers.get('downloads:updateLimits')!(trustedIpcEvent, httpRecord.id, { maxSpeedLimitKbps: -5 })
      ).rejects.toThrow();
      await handlers.get('downloads:updateLimits')!(trustedIpcEvent, httpRecord.id, { maxSpeedLimitKbps: 0 });
      expect(db.getDownloadById(httpRecord.id)?.maxSpeedLimitKbps).toBe(0);
      expect(rpc.taskOptionsHistory.at(-1)?.options['max-download-limit']).toBe('0');
    });
  });
});
