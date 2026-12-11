import { app, BrowserWindow, dialog, ipcMain, Notification, shell } from 'electron';
import path from 'node:path';
import os from 'node:os';
import type { AppSettings } from '../types/ipc';
import { DatabaseService } from '../services/database';
import { Aria2Manager } from '../services/download/aria2-manager';
import { DownloadService } from '../services/download/download-service';
import { BrowserManager } from '../services/browser/browser-manager';
import { DownloadSchedulerService } from '../services/scheduler/download-scheduler';
import { BandwidthService } from '../services/bandwidth/bandwidth-service';
import { TrayManager } from '../services/tray/tray-manager';
import {
  extractInitialDownloadArgs,
  resolveAppWindowIconPath,
  resolveElectronEntryPaths,
  resolveUserDataPaths,
} from '../services/runtime-paths';
import { registerIpcHandlers } from './ipc-handlers';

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

function getDb(): DatabaseService {
  if (!db) {
    db = new DatabaseService(dbFile);
    db.seedSettingsFromJsonIfEmpty(legacySettingsFile, defaultSettings);
  }
  return db;
}

function loadSettings(): AppSettings {
  try {
    return getDb().getSettings(defaultSettings);
  } catch (err) {
    console.error('Failed to load settings from SQLite:', err);
    return defaultSettings;
  }
}

function saveSettings(settings: Partial<AppSettings>): boolean {
  try {
    const saved = getDb().saveSettings(settings);
    const updated = loadSettings();
    if (downloadService) {
      void downloadService.applySettings(updated);
    }
    if (bandwidthService) {
      sendToRenderer('bandwidth:updated', bandwidthService.getSnapshot());
    }
    trayManager?.refreshUI();
    return saved;
  } catch (err) {
    console.error('Failed to save settings:', err);
    return false;
  }
}

function sendToRenderer(channel: string, ...args: unknown[]): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

function createWindow(): void {
  const isMac = process.platform === 'darwin';
  const entryPaths = resolveElectronEntryPaths(__dirname);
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
    backgroundColor: '#0B1326',
    webPreferences: {
      preload: entryPaths.preloadPath,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Prevent the privileged app window from ever navigating away to arbitrary remote content
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const devOrigin = process.env.VITE_DEV_SERVER_URL
      ? new URL(process.env.VITE_DEV_SERVER_URL).origin
      : null;
    try {
      const parsed = new URL(targetUrl);
      const allowedDev = Boolean(devOrigin && parsed.origin === devOrigin);
      const allowedProd = !devOrigin && parsed.protocol === 'file:';
      if (!allowedDev && !allowedProd) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });

  // Deny unnecessary hardware/media permission prompts in the privileged application session
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });
  mainWindow.webContents.session.setPermissionCheckHandler(() => false);

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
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
    console.error('Failed to process CLI download argument:', err);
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

  app.whenReady().then(async () => {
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

    bandwidthService = new BandwidthService(database, downloadService, {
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
    await schedulerService.start();
    await handleCliUrlArgs(process.argv);

    app.on('activate', () => {
      if (trayManager) {
        trayManager.restoreWindow();
      } else if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('before-quit', async (event) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    trayManager?.markQuitting();
    event.preventDefault();
    try {
      schedulerService?.stop();
    } catch {
      // Ignore
    }
    try {
      browserManager?.destroyAll();
    } catch {
      // Ignore
    }
    try {
      await downloadService?.stop();
    } catch {
      // Ignore
    }
    try {
      trayManager?.destroy();
    } catch {
      // Ignore
    }
    try {
      db?.close();
    } catch {
      // Ignore
    }
    app.exit(0);
  });

  app.on('window-all-closed', () => {
    if (trayManager?.isActive() && loadSettings().minimizeToTray && !trayManager.isAppQuitting()) {
      return;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.on(sig, () => {
      trayManager?.markQuitting();
      app.quit();
    });
  }
}
