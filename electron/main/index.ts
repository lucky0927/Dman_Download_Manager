import { app, BrowserWindow, dialog, ipcMain, nativeTheme, Notification, shell } from 'electron';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import type { AppSettings } from '../types/ipc';
import { DatabaseService } from '../services/database';
import { Aria2Manager } from '../services/download/aria2-manager';
import { DownloadService } from '../services/download/download-service';
import { BrowserManager } from '../services/browser/browser-manager';
import { DownloadSchedulerService } from '../services/scheduler/download-scheduler';
import { BandwidthService } from '../services/bandwidth/bandwidth-service';
import { TrayManager } from '../services/tray/tray-manager';
import { SettingsService, readPersistedSettings } from '../services/settings/settings-service';
import { installMainDiagnostics } from '../services/main-diagnostics';
import { watchVerificationParent } from '../services/verification-parent';
import {
  extractInitialDownloadArgs,
  resolveAppWindowIconPath,
  resolveElectronEntryPaths,
  resolveUserDataPaths,
} from '../services/runtime-paths';
import { isTrustedIpcSenderUrl, registerIpcHandlers } from './ipc-handlers';

const entryPaths = resolveElectronEntryPaths(__dirname);
const developmentUrl = !app.isPackaged ? process.env.VITE_DEV_SERVER_URL : undefined;
const rendererUrl = developmentUrl || pathToFileURL(entryPaths.rendererHtmlPath).href;
const rendererMode = developmentUrl ? 'development' as const : 'production' as const;

// Only disable Chromium's OS sandbox on Linux when explicitly requested via CLI/env
// (e.g., restricted container/AppArmor environments lacking unprivileged userns or SUID chrome-sandbox).
if (
  process.platform === 'linux' &&
  (process.argv.includes('--no-sandbox') || process.env.DOWNLOADHUB_DISABLE_SANDBOX === '1')
) {
  app.commandLine.appendSwitch('no-sandbox');
}

app.setName('downloadhub');

const userDataResolution = resolveUserDataPaths({
  electronUserDataPath: app.getPath('userData'),
});
if (app.getPath('userData') !== userDataResolution.userDataDir) {
  app.setPath('userData', userDataResolution.userDataDir);
}
const diagnostics = installMainDiagnostics(userDataResolution.userDataDir);

let mainWindow: BrowserWindow | null = null;
const legacySettingsFile = userDataResolution.legacySettingsFile;
const dbFile = userDataResolution.dbFile;

const defaultSettings: AppSettings = {
  theme: 'dark',
  language: 'en',
  downloadDir: app.getPath('downloads') || path.join(os.homedir(), 'Downloads'),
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

let db: DatabaseService | null = null;
let downloadService: DownloadService | null = null;
let browserManager: BrowserManager | null = null;
let schedulerService: DownloadSchedulerService | null = null;
let bandwidthService: BandwidthService | null = null;
let trayManager: TrayManager | null = null;
let isShuttingDown = false;
let exitCode = 0;
let startup: Promise<void> = Promise.resolve();
let lastKnownSettings = defaultSettings;

const verificationParent = watchVerificationParent(() => {
  diagnostics.record('verification-parent-disconnected');
  if (!isShuttingDown) app.quit();
}, error => { exitCode = 1; diagnostics.error('Verification lifetime pipe failed:', error); });
app.once('quit', () => verificationParent?.destroy());

function getDb(): DatabaseService {
  if (!db) {
    db = new DatabaseService(dbFile);
    db.seedSettingsFromJsonIfEmpty(legacySettingsFile, defaultSettings);
  }
  return db;
}

function loadSettings(): AppSettings {
  if (isShuttingDown) return lastKnownSettings;
  lastKnownSettings = readPersistedSettings(() => getDb().getSettings(defaultSettings),
    error => diagnostics.error('Failed to load settings from SQLite:', error));
  return lastKnownSettings;
}

const settingsService = new SettingsService({
  load: loadSettings,
  persist: (patch) => getDb().saveSettings(patch),
  getEngine: () => downloadService,
  onSaved: () => {
    if (bandwidthService) sendToRenderer('bandwidth:updated', bandwidthService.getSnapshot());
    trayManager?.refreshUI();
    void downloadService?.processQueue().catch(error => diagnostics.error('Could not process download queue:', error));
  },
});

async function saveSettings(settings: Partial<AppSettings>): Promise<boolean> {
  try { return await settingsService.save(settings); }
  catch (error) { diagnostics.error('Could not save settings:', error); throw error; }
}

function sendToRenderer(channel: string, ...args: unknown[]): void {
  if (!isShuttingDown && mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

function createWindow(): void {
  const isMac = process.platform === 'darwin';
  const theme = loadSettings().theme;
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors);
  const windowIcon = resolveAppWindowIconPath({
    platform: process.platform,
    resourcesPath: process.resourcesPath,
    cwd: process.cwd(),
    mainDir: __dirname,
  });

  mainWindow = new BrowserWindow({
    title: 'DownloadHub',
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    ...(windowIcon ? { icon: windowIcon } : {}),
    frame: false,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    show: false,
    backgroundColor: dark ? '#111215' : '#F2F8F7',
    webPreferences: {
      preload: entryPaths.preloadPath,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Prevent the privileged app window from ever navigating away to arbitrary remote content
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedIpcSenderUrl(targetUrl, rendererUrl, rendererMode)) event.preventDefault();
  });

  // Deny unnecessary hardware/media permission prompts in the privileged application session
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });
  mainWindow.webContents.session.setPermissionCheckHandler(() => false);

  if (developmentUrl) {
    void mainWindow.loadURL(developmentUrl);
  } else {
    void mainWindow.loadFile(entryPaths.rendererHtmlPath);
  }

  mainWindow.on('close', (event) => {
    if (mainWindow) {
      trayManager?.handleWindowClose(event, mainWindow);
    }
  });
  mainWindow.on('show', () => trayManager?.refreshUI());
  mainWindow.on('hide', () => trayManager?.refreshUI());
}

async function handleCliUrlArgs(argv: string[]): Promise<void> {
  if (!downloadService) return;
  const { addUrl, downloadDir } = extractInitialDownloadArgs(argv);
  if (!addUrl) return;
  try {
    if (addUrl.toLowerCase().startsWith('magnet:')) {
      await downloadService.addTorrentDownload({
        sourceType: 'magnet',
        magnetUri: addUrl,
        destination: downloadDir ?? undefined,
        startImmediately: true,
      });
    } else {
      await downloadService.addDownload({
        url: addUrl,
        destination: downloadDir ?? undefined,
        startImmediately: true,
      });
    }
  } catch (err) {
    diagnostics.error('Failed to process CLI download argument:', err);
  }
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (trayManager) {
      trayManager.restoreWindow();
    } else if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
    void handleCliUrlArgs(commandLine);
  });

  startup = app.whenReady().then(async () => {
    if (isShuttingDown) return;
    const database = getDb();
    const initialSettings = loadSettings();

    const aria2 = new Aria2Manager(
      {
        binaryPath: initialSettings.aria2BinaryPath,
        downloadDir: initialSettings.downloadDir,
        maxConcurrentDownloads: initialSettings.maxConcurrentDownloads,
        maxOverallDownloadLimitKbps: initialSettings.maxDownloadSpeedKbps,
        maxOverallUploadLimitKbps: initialSettings.maxUploadSpeedKbps ?? 0,
      },
      {
        onStatusChanged: () => {
          if (downloadService) {
            sendToRenderer('engine:statusChanged', downloadService.getEngineStatus());
          }
        },
        onRestarted: () => {
          if (downloadService) {
            void downloadService.reconcileOnRestart(true);
          }
        },
      }
    );

    downloadService = new DownloadService(database, aria2, loadSettings, {
      onDownloadsUpdated: (downloads, stats) => {
        sendToRenderer('downloads:updated', downloads, stats);
        trayManager?.updateStats(stats);
      },
      onUpdatePayload: (payload) => {
        sendToRenderer('downloads:state', payload);
        trayManager?.updateStats(payload.stats);
      },
      onEngineStatusChanged: (status) => {
        sendToRenderer('engine:statusChanged', status);
      },
      onDownloadEvent: (event) => {
        sendToRenderer('downloads:event', event);
        schedulerService?.handleDownloadLifecycleEvent(event);
        const currentSettings = loadSettings();
        if (!Notification.isSupported()) return;

        if (event.type === 'completed' && currentSettings.notifyOnComplete) {
          new Notification({
            title: 'Download Complete',
            body: event.download.fileName,
          }).show();
        } else if (event.type === 'failed' && currentSettings.notifyOnFail) {
          new Notification({
            title: 'Download Failed',
            body: `${event.download.fileName}: ${event.download.errorMessage || 'Unknown error'}`,
          }).show();
        }
      },
    });

    schedulerService = new DownloadSchedulerService(
      database,
      downloadService,
      initialSettings.downloadDir,
      {
        getSettings: loadSettings,
        onSchedulesUpdated: (schedules) => {
          sendToRenderer('scheduler:updated', schedules);
        },
      }
    );

    bandwidthService = new BandwidthService(database, {
      getSettings: loadSettings,
      saveSettings,
      onBandwidthUpdated: (snapshot) => {
        sendToRenderer('bandwidth:updated', snapshot);
      },
    });

    trayManager = new TrayManager({
      getMainWindow: () => mainWindow,
      getSettings: loadSettings,
      saveSettings,
      onPauseAll: async () => {
        await downloadService?.pauseAllDownloads();
      },
      onResumeAll: async () => {
        await downloadService?.resumeAllDownloads();
      },
      onNavigateSection: (section) => {
        sendToRenderer('app:navigate', section);
      },
      onQuitApp: () => {
        trayManager?.markQuitting();
        app.quit();
      },
    });

    browserManager = new BrowserManager({
      db: database,
      downloadService,
      getSettings: loadSettings,
      getMainWindow: () => mainWindow,
      onStateChange: (snapshot) => {
        sendToRenderer('browser:stateUpdated', snapshot);
      },
      onDownloadIntercepted: (notice) => {
        sendToRenderer('browser:downloadIntercepted', notice);
      },
    });

    registerIpcHandlers({
      authorization: {
        getTrustedWebContents: () => !isShuttingDown && mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null,
        rendererUrl,
        mode: rendererMode,
      },
      ipcMain,
      getDownloadService: () => downloadService,
      getBrowserManager: () => browserManager,
      getSchedulerService: () => schedulerService,
      getBandwidthService: () => bandwidthService,
      getTrayManager: () => trayManager,
      getDb,
      loadSettings,
      saveSettings,
      windowControls: {
        minimize: () => mainWindow?.minimize(),
        maximize: () => {
          if (mainWindow?.isMaximized()) {
            mainWindow.unmaximize();
          } else {
            mainWindow?.maximize();
          }
        },
        close: () => mainWindow?.close(),
        isMaximized: () => mainWindow?.isMaximized() ?? false,
        selectDirectory: async () => {
          if (!mainWindow) return null;
          const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openDirectory', 'createDirectory'],
          });
          if (result.canceled || result.filePaths.length === 0) {
            return null;
          }
          return result.filePaths[0];
        },
        selectTorrentFile: async () => {
          if (!mainWindow) return null;
          const result = await dialog.showOpenDialog(mainWindow, {
            title: 'Select .torrent File',
            properties: ['openFile'],
            filters: [{ name: 'BitTorrent Files', extensions: ['torrent'] }],
          });
          if (result.canceled || result.filePaths.length === 0) {
            return null;
          }
          return result.filePaths[0];
        },
      },
      shellControls: {
        openExternal: (url) => shell.openExternal(url),
        openPath: (filePath) => shell.openPath(filePath),
        showItemInFolder: (filePath) => shell.showItemInFolder(filePath),
      },
    });

    createWindow();
    trayManager.initialize();
    browserManager.initialize();
    await downloadService.start();
    if (isShuttingDown) return;
    await schedulerService.start();
    await handleCliUrlArgs(process.argv);
    diagnostics.record('ready', { aria2Pid: aria2.getProcessId(), aria2Connected: aria2.isConnected() });

    app.on('activate', () => {
      if (trayManager) {
        trayManager.restoreWindow();
      } else if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  }).catch(error => {
    exitCode = 1;
    diagnostics.error('Application startup failed:', error);
    if (!isShuttingDown) app.quit();
  });

  app.on('before-quit', async (event) => {
    event.preventDefault();
    if (isShuttingDown) return;
    isShuttingDown = true;
    trayManager?.markQuitting();
    diagnostics.record('shutdown-started');
    const step = async (name: string, action: () => unknown) => {
      try { await action(); diagnostics.record('shutdown-step', { name }); }
      catch (error) { exitCode = 1; diagnostics.error(`Shutdown failed (${name}):`, error); }
    };
    await step('startup-settled', () => startup);
    await step('scheduler-stopped', () => schedulerService?.stopAndDrain());
    await step('settings-settled', () => settingsService.drain());
    await step('browser-closed', () => browserManager?.destroyAll());
    await step('downloads-and-aria2-stopped', () => downloadService?.stop());
    await step('tray-destroyed', () => trayManager?.destroy());
    await step('sqlite-closed', () => db?.close());
    exitCode = exitCode || Number(process.exitCode) || 0;
    diagnostics.record('shutdown-complete', { exitCode });
    app.exit(exitCode);
  });

  app.on('window-all-closed', () => {
    if (isShuttingDown) return;
    if (trayManager?.isActive() && loadSettings().minimizeToTray && !trayManager.isAppQuitting()) {
      return;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.on(sig, () => {
      if (isShuttingDown) return;
      trayManager?.markQuitting();
      app.quit();
    });
  }
}
