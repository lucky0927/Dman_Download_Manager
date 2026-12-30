import { app, Menu, nativeImage, Notification, Tray, type BrowserWindow, type Event, type MenuItemConstructorOptions } from 'electron';
import fs from 'node:fs';
import { resolveTrayIconCandidates } from '../runtime-paths';
import type { AppSettings, DownloadStats, TrayStatusInfo } from '../../types/ipc';

export interface TrayAdapter {
  setToolTip(tooltip: string): void;
  setContextMenu(menu: Electron.Menu): void;
  on(event: string, listener: (...args: unknown[]) => void): void;
  isDestroyed?(): boolean;
  destroy(): void;
}

export interface TrayDependencies {
  createTray?: (image: Electron.NativeImage) => TrayAdapter;
  buildMenu?: (template: MenuItemConstructorOptions[]) => Electron.Menu;
  loadImage?: () => Electron.NativeImage;
  showNotification?: (title: string, body: string) => void;
  iconSearchPaths?: string[];
}

export interface TrayManagerHandlers {
  getMainWindow: () => BrowserWindow | null;
  getSettings: () => AppSettings;
  saveSettings: (partial: Partial<AppSettings>) => boolean | Promise<boolean>;
  onPauseAll: () => Promise<void> | void;
  onResumeAll: () => Promise<void> | void;
  onNavigateSection: (section: string) => void;
  onQuitApp: () => void;
}

// Minimal 16x16 valid transparent+cyan RGBA PNG fallback in case external icon files cannot be read
const FALLBACK_ICON_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAANElEQVR4nGNgGAWjgP6AkYGB4T8DA8N/BjIwIyMjw39GRkYGslQzoAswMDAw/CdN9SgAAQDK4gQR8u7E5AAAAABJRU5ErkJggg==';

function formatTraySpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 B/s';
  if (bytesPerSec < 1024) return `${Math.round(bytesPerSec)} B/s`;
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}

export class TrayManager {
  private tray: TrayAdapter | null = null;
  private isQuitting = false;
  private initError: string | null = null;
  private lastStats: Pick<DownloadStats, 'activeCount' | 'waitingCount' | 'downloadSpeedBytes' | 'uploadSpeedBytes'> = {
    activeCount: 0,
    waitingCount: 0,
    downloadSpeedBytes: 0,
    uploadSpeedBytes: 0,
  };

  constructor(
    private readonly handlers: TrayManagerHandlers,
    private readonly deps: TrayDependencies = {}
  ) {}

  initialize(): boolean {
    if (this.tray) return true;

    try {
      const icon = this.loadTrayImage();
      const createTray = this.deps.createTray ?? ((img) => new Tray(img));
      this.tray = createTray(icon);
      this.initError = null;

      this.tray.on('click', () => {
        this.restoreOrToggleWindow(false);
      });
      this.tray.on('double-click', () => {
        this.restoreOrToggleWindow(false);
      });

      this.refreshUI();
      return true;
    } catch (err) {
      this.tray = null;
      this.initError = (err as Error).message || 'System tray is unavailable in this desktop session';
      return false;
    }
  }

  private loadTrayImage(): Electron.NativeImage {
    if (this.deps.loadImage) {
      return this.deps.loadImage();
    }
    const candidates =
      this.deps.iconSearchPaths ??
      resolveTrayIconCandidates({
        resourcesPath: process.resourcesPath,
        cwd: process.cwd(),
        mainDir: __dirname,
      });

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        const img = nativeImage.createFromPath(candidate);
        if (!img.isEmpty()) {
          return process.platform === 'linux' ? img.resize({ width: 22, height: 22 }) : img;
        }
      }
    }

    const fallback = nativeImage.createFromBuffer(Buffer.from(FALLBACK_ICON_BASE64, 'base64'));
    return fallback;
  }

  isActive(): boolean {
    if (!this.tray) return false;
    if (typeof this.tray.isDestroyed === 'function' && this.tray.isDestroyed()) {
      return false;
    }
    return true;
  }

  getStatus(): TrayStatusInfo {
    const settings = this.handlers.getSettings();
    return {
      supported: this.initError === null,
      active: this.isActive(),
      minimizeToTray: Boolean(settings.minimizeToTray),
      closeToTrayConfirmed: Boolean(settings.closeToTrayConfirmed),
      error: this.initError,
    };
  }

  markQuitting(): void {
    this.isQuitting = true;
  }

  isAppQuitting(): boolean {
    return this.isQuitting;
  }

  updateStats(stats: DownloadStats): void {
    this.lastStats = {
      activeCount: stats.activeCount,
      waitingCount: stats.waitingCount ?? 0,
      downloadSpeedBytes: stats.downloadSpeedBytes,
      uploadSpeedBytes: stats.uploadSpeedBytes,
    };
    this.refreshUI();
  }

  refreshUI(): void {
    if (!this.isActive() || !this.tray) return;

    const activeTotal = this.lastStats.activeCount + this.lastStats.waitingCount;
    const tooltip =
      activeTotal > 0
        ? `DownloadHub • Active: ${activeTotal} • ↓ ${formatTraySpeed(this.lastStats.downloadSpeedBytes)}`
        : 'DownloadHub • Idle';

    try {
      this.tray.setToolTip(tooltip);
      const buildMenu = this.deps.buildMenu ?? ((template) => Menu.buildFromTemplate(template));
      this.tray.setContextMenu(buildMenu(this.getMenuTemplate()));
    } catch {
      // Ignore transient tray menu refresh failures
    }
  }

  getMenuTemplate(): MenuItemConstructorOptions[] {
    const win = this.handlers.getMainWindow();
    const isVisible = Boolean(win && !win.isDestroyed() && win.isVisible() && !win.isMinimized());
    const activeTotal = this.lastStats.activeCount + this.lastStats.waitingCount;

    return [
      {
        label:
          activeTotal > 0
            ? `Active: ${activeTotal} (${formatTraySpeed(this.lastStats.downloadSpeedBytes)})`
            : 'DownloadHub — Ready',
        enabled: false,
      },
      { type: 'separator' },
      {
        label: 'Open DownloadHub',
        click: () => this.restoreWindow(),
      },
      {
        label: isVisible ? 'Hide Window' : 'Show Window',
        click: () => this.restoreOrToggleWindow(true),
      },
      { type: 'separator' },
      {
        label: 'Pause All Downloads',
        click: () => {
          void this.handlers.onPauseAll();
        },
      },
      {
        label: 'Resume All Downloads',
        click: () => {
          void this.handlers.onResumeAll();
        },
      },
      { type: 'separator' },
      {
        label: 'Open Downloads',
        click: () => {
          this.restoreWindow();
          this.handlers.onNavigateSection('library');
        },
      },
      {
        label: 'Open Settings',
        click: () => {
          this.restoreWindow();
          this.handlers.onNavigateSection('settings');
        },
      },
      { type: 'separator' },
      {
        label: 'Quit DownloadHub',
        click: () => {
          this.markQuitting();
          this.handlers.onQuitApp();
        },
      },
    ];
  }

  restoreWindow(): void {
    const win = this.handlers.getMainWindow();
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) {
      win.restore();
    }
    if (!win.isVisible()) {
      win.show();
    }
    win.focus();
    this.refreshUI();
  }

  restoreOrToggleWindow(allowHide: boolean): void {
    const win = this.handlers.getMainWindow();
    if (!win || win.isDestroyed()) return;

    if (allowHide && win.isVisible() && !win.isMinimized()) {
      win.hide();
      this.refreshUI();
      return;
    }

    this.restoreWindow();
  }

  /**
   * Handles BrowserWindow 'close' events cleanly:
   * - Allows closing immediately on real app quit or if tray is unavailable.
   * - Hides to system tray when `minimizeToTray` is enabled.
   * - Shows a one-time non-intrusive notification the first time the window is hidden to tray.
   */
  handleWindowClose(event: Event, win: BrowserWindow): boolean {
    if (this.isQuitting) {
      return false;
    }

    const settings = this.handlers.getSettings();
    if (!settings.minimizeToTray || !this.isActive()) {
      return false;
    }

    event.preventDefault();
    win.hide();
    this.refreshUI();

    if (!settings.closeToTrayConfirmed) {
      void Promise.resolve(this.handlers.saveSettings({ closeToTrayConfirmed: true }))
        .catch(error => console.error('Could not save tray preference:', error));
      const title = 'DownloadHub Minimized to Tray';
      const body =
        'Active and scheduled downloads keep running in the background. Right-click the tray icon to open or quit.';
      if (this.deps.showNotification) {
        this.deps.showNotification(title, body);
      } else {
        try {
          if (Notification.isSupported()) {
            new Notification({ title, body }).show();
          }
        } catch {
          // Ignore notification errors in headless sessions
        }
      }
    }

    return true;
  }

  destroy(): void {
    if (this.tray) {
      try {
        this.tray.destroy();
      } catch {
        // Ignore teardown errors
      }
      this.tray = null;
    }
  }
}

export function getAppVersionForTray(): string {
  try {
    return app.getVersion();
  } catch {
    return '1.0.0';
  }
}
