import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import type { BrowserWindow, DownloadItem, Event, WebContents } from 'electron';
import type {
  AppSettings,
  BrowserBounds,
  BrowserDownloadNotice,
  BrowserSearchEngine,
  BrowserStateSnapshot,
  BrowserTabState,
} from '../../types/ipc';
import type { DatabaseService } from '../database';
import type { DownloadService } from '../download/download-service';
import {
  isAllowedBrowserNavigationUrl,
  isBlobOrDataUrl,
  isMagnetUrl,
  isSupportedDownloadProtocol,
  resolveNavigationTarget,
  resolveUniqueFilePath,
  sanitizeDownloadFilename,
} from './browser-utils';

const BROWSER_SESSION_PARTITION = 'persist:downloadhub-browser';
const MAX_TABS = 25;
const DUPLICATE_INTERCEPT_WINDOW_MS = 2000;

export interface ManagedDownloadItem {
  getURL(): string;
  getFilename(): string;
  cancel(): void;
  setSavePath(savePath: string): void;
  onceDone(listener: (state: string) => void): void;
}

export interface ManagedWebContents {
  getURL(): string;
  getTitle(): string;
  canGoBack(): boolean;
  canGoForward(): boolean;
  goBack(): void;
  goForward(): void;
  reload(): void;
  stop(): void;
  loadURL(url: string): Promise<void>;
  isDestroyed(): boolean;
  close(): void;
  setWindowOpenHandler(
    handler: (details: { url: string }) => { action: 'deny' | 'allow' }
  ): void;
  onWillNavigate(listener: (preventDefault: () => void, url: string) => void): void;
  onDidStartLoading(listener: () => void): void;
  onDidStopLoading(listener: () => void): void;
  onDidNavigate(listener: (url: string) => void): void;
  onDidNavigateInPage(listener: (url: string, isMainFrame: boolean) => void): void;
  onPageTitleUpdated(listener: (title: string) => void): void;
  onPageFaviconUpdated(listener: (favicons: string[]) => void): void;
  onDidFailLoad(
    listener: (errorCode: number, errorDescription: string, validatedURL: string, isMainFrame: boolean) => void
  ): void;
  onRenderProcessGone(listener: (reason: string) => void): void;
}

export interface ManagedBrowserView {
  webContents: ManagedWebContents;
  setBounds(bounds: BrowserBounds): void;
  setVisible(visible: boolean): void;
  attachToWindow(win: BrowserWindow): void;
  detachFromWindow(win: BrowserWindow): void;
  destroy(): void;
}

export interface ManagedBrowserSession {
  configureSecurityHandlers(): void;
  onWillDownload(listener: (item: ManagedDownloadItem) => void): void;
}

export interface BrowserViewFactory {
  getSession(): ManagedBrowserSession;
  createView(): ManagedBrowserView;
  lastWebPreferences?: Record<string, unknown>;
}

export interface BrowserManagerDeps {
  db: DatabaseService;
  downloadService: Pick<DownloadService, 'addDownload' | 'addTorrentDownload'>;
  getSettings: () => AppSettings;
  getMainWindow: () => BrowserWindow | null;
  onStateChange?: (snapshot: BrowserStateSnapshot) => void;
  onDownloadIntercepted?: (notice: BrowserDownloadNotice) => void;
  viewFactory?: BrowserViewFactory;
}

interface InternalTab {
  state: BrowserTabState;
  view: ManagedBrowserView | null;
  attachedToWin: BrowserWindow | null;
}

export function wrapElectronWebContents(wc: WebContents): ManagedWebContents {
  return {
    getURL: () => wc.getURL(),
    getTitle: () => wc.getTitle(),
    canGoBack: () => wc.navigationHistory.canGoBack(),
    canGoForward: () => wc.navigationHistory.canGoForward(),
    goBack: () => wc.navigationHistory.goBack(),
    goForward: () => wc.navigationHistory.goForward(),
    reload: () => wc.reload(),
    stop: () => wc.stop(),
    loadURL: (url: string) => wc.loadURL(url),
    isDestroyed: () => wc.isDestroyed(),
    close: () => {
      if (!wc.isDestroyed()) {
        wc.close({ waitForBeforeUnload: false });
      }
    },
    setWindowOpenHandler: (handler) => {
      wc.setWindowOpenHandler(({ url }) => handler({ url }));
    },
    onWillNavigate: (listener) => {
      wc.on('will-navigate', (event: Event, url: string) => {
        listener(() => event.preventDefault(), url);
      });
    },
    onDidStartLoading: (listener) => {
      wc.on('did-start-loading', () => listener());
    },
    onDidStopLoading: (listener) => {
      wc.on('did-stop-loading', () => listener());
    },
    onDidNavigate: (listener) => {
      wc.on('did-navigate', (_event, url: string) => listener(url));
    },
    onDidNavigateInPage: (listener) => {
      wc.on('did-navigate-in-page', (_event, url: string, isMainFrame: boolean) =>
        listener(url, isMainFrame)
      );
    },
    onPageTitleUpdated: (listener) => {
      wc.on('page-title-updated', (_event, title: string) => listener(title));
    },
    onPageFaviconUpdated: (listener) => {
      wc.on('page-favicon-updated', (_event, favicons: string[]) => listener(favicons));
    },
    onDidFailLoad: (listener) => {
      wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
        listener(errorCode, errorDescription, validatedURL, isMainFrame);
      });
    },
    onRenderProcessGone: (listener) => {
      wc.on('render-process-gone', (_event, details) => {
        listener(details.reason || 'crashed');
      });
    },
  };
}

function createElectronViewFactory(): BrowserViewFactory {
  const req = createRequire(import.meta.url);
  const electronMod = req('electron') as typeof import('electron');
  const { WebContentsView, session } = electronMod;
  const browserSession = session.fromPartition(BROWSER_SESSION_PARTITION);

  const webPreferences = {
    nodeIntegration: false,
    contextIsolation: true,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    navigateOnDragDrop: false,
    session: browserSession,
  };

  let securityConfigured = false;

  const factory: BrowserViewFactory = {
    lastWebPreferences: webPreferences,
    getSession: () => ({
      configureSecurityHandlers: () => {
        if (securityConfigured) return;
        securityConfigured = true;
        browserSession.setPermissionRequestHandler((_wc, _permission, callback) => {
          callback(false);
        });
        browserSession.setPermissionCheckHandler(() => false);
      },
      onWillDownload: (listener) => {
        browserSession.on('will-download', (_event, item: DownloadItem) => {
          const wrappedItem: ManagedDownloadItem = {
            getURL: () => item.getURL(),
            getFilename: () => item.getFilename(),
            cancel: () => item.cancel(),
            setSavePath: (savePath: string) => item.setSavePath(savePath),
            onceDone: (doneCb) => {
              item.once('done', (_doneEvent, state) => doneCb(state));
            },
          };
          listener(wrappedItem);
        });
      },
    }),
    createView: () => {
      const view = new WebContentsView({ webPreferences });
      const wrappedWc = wrapElectronWebContents(view.webContents);

      return {
        webContents: wrappedWc,
        setBounds: (bounds) => view.setBounds(bounds),
        setVisible: (visible) => view.setVisible(visible),
        attachToWindow: (win) => {
          try {
            win.contentView.addChildView(view);
          } catch {
            // View may already be attached
          }
        },
        detachFromWindow: (win) => {
          try {
            if (!win.isDestroyed()) {
              win.contentView.removeChildView(view);
            }
          } catch {
            // Ignore detach if already removed
          }
        },
        destroy: () => {
          try {
            wrappedWc.close();
          } catch {
            // Ignore destroy errors
          }
        },
      };
    },
  };

  return factory;
}

export class BrowserManager {
  private readonly deps: BrowserManagerDeps;
  private viewFactory: BrowserViewFactory | null = null;
  private sessionInitialized = false;
  private tabs = new Map<string, InternalTab>();
  private tabOrder: string[] = [];
  private activeTabId: string | null = null;
  private bounds: BrowserBounds = { x: 0, y: 0, width: 0, height: 0 };
  private uiVisible = false;
  private recentIntercepts = new Map<string, number>();

  constructor(deps: BrowserManagerDeps) {
    this.deps = deps;
    if (deps.viewFactory) {
      this.viewFactory = deps.viewFactory;
    }
  }

  private getViewFactory(): BrowserViewFactory {
    if (!this.viewFactory) {
      this.viewFactory = createElectronViewFactory();
    }
    return this.viewFactory;
  }

  private ensureSessionReady(): void {
    if (this.sessionInitialized) return;
    this.sessionInitialized = true;
    const browserSession = this.getViewFactory().getSession();
    browserSession.configureSecurityHandlers();
    browserSession.onWillDownload((item) => {
      this.handleWillDownload(item);
    });
  }

  initialize(): BrowserStateSnapshot {
    this.ensureSessionReady();
    if (this.tabOrder.length === 0) {
      this.createBlankTabRecord(true);
    }
    this.syncViews();
    return this.getState();
  }

  getState(): BrowserStateSnapshot {
    if (this.tabOrder.length === 0) {
      this.createBlankTabRecord(true);
    }
    return {
      tabs: this.tabOrder
        .map((id) => this.tabs.get(id)?.state)
        .filter((tab): tab is BrowserTabState => Boolean(tab))
        .map((tab) => ({ ...tab })),
      activeTabId: this.activeTabId,
      visible: this.uiVisible,
    };
  }

  private emitState(): BrowserStateSnapshot {
    const snapshot = this.getState();
    this.deps.onStateChange?.(snapshot);
    return snapshot;
  }

  private emitDownloadNotice(notice: BrowserDownloadNotice): void {
    this.deps.onDownloadIntercepted?.(notice);
  }

  private createBlankTabRecord(activate: boolean): InternalTab {
    const id = crypto.randomUUID();
    const tab: InternalTab = {
      state: {
        id,
        title: 'New Tab',
        url: 'about:blank',
        favicon: '',
        isLoading: false,
        canGoBack: false,
        canGoForward: false,
        error: null,
        crashed: false,
      },
      view: null,
      attachedToWin: null,
    };
    this.tabs.set(id, tab);
    this.tabOrder.push(id);
    if (activate || !this.activeTabId) {
      this.activeTabId = id;
    }
    return tab;
  }

  private ensureTabView(tab: InternalTab): ManagedBrowserView {
    this.ensureSessionReady();
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      return tab.view;
    }

    const view = this.getViewFactory().createView();
    const wc = view.webContents;

    wc.setWindowOpenHandler(({ url }) => {
      if (isMagnetUrl(url)) {
        void this.interceptMagnetUrl(url);
        return { action: 'deny' };
      }
      if (isAllowedBrowserNavigationUrl(url)) {
        void this.createTab(url);
      }
      return { action: 'deny' };
    });

    wc.onWillNavigate((preventDefault, url) => {
      if (isMagnetUrl(url)) {
        preventDefault();
        void this.interceptMagnetUrl(url);
        return;
      }
      if (!isAllowedBrowserNavigationUrl(url)) {
        preventDefault();
        tab.state.error = `Blocked navigation to unsafe URL protocol (${url.split(':')[0] || 'unknown'}:).`;
        tab.state.isLoading = false;
        this.syncViews();
        this.emitState();
      }
    });

    wc.onDidStartLoading(() => {
      tab.state.isLoading = true;
      tab.state.error = null;
      tab.state.crashed = false;
      this.emitState();
    });

    wc.onDidStopLoading(() => {
      tab.state.isLoading = false;
      if (!wc.isDestroyed()) {
        tab.state.canGoBack = wc.canGoBack();
        tab.state.canGoForward = wc.canGoForward();
      }
      this.emitState();
    });

    wc.onDidNavigate((url) => {
      tab.state.url = url;
      tab.state.error = null;
      tab.state.crashed = false;
      if (!wc.isDestroyed()) {
        tab.state.canGoBack = wc.canGoBack();
        tab.state.canGoForward = wc.canGoForward();
        const title = wc.getTitle()?.trim();
        if (title) {
          tab.state.title = title;
        } else if (isAllowedBrowserNavigationUrl(url)) {
          tab.state.title = url;
        }
      }
      if (isAllowedBrowserNavigationUrl(url)) {
        this.deps.db.recordHistoryVisit({
          url,
          title: tab.state.title,
          favicon: tab.state.favicon || undefined,
        });
      }
      this.syncViews();
      this.emitState();
    });

    wc.onDidNavigateInPage((url, isMainFrame) => {
      if (!isMainFrame) return;
      tab.state.url = url;
      if (!wc.isDestroyed()) {
        tab.state.canGoBack = wc.canGoBack();
        tab.state.canGoForward = wc.canGoForward();
      }
      if (isAllowedBrowserNavigationUrl(url)) {
        this.deps.db.recordHistoryVisit({
          url,
          title: tab.state.title,
          favicon: tab.state.favicon || undefined,
        });
      }
      this.emitState();
    });

    wc.onPageTitleUpdated((title) => {
      const cleaned = title.trim();
      if (!cleaned) return;
      tab.state.title = cleaned;
      if (isAllowedBrowserNavigationUrl(tab.state.url)) {
        this.deps.db.updateHistoryMetadata({ url: tab.state.url, title: cleaned });
      }
      this.emitState();
    });

    wc.onPageFaviconUpdated((favicons) => {
      const first = favicons.find((f) => typeof f === 'string' && f.trim().length > 0) || '';
      if (!first) return;
      tab.state.favicon = first;
      if (isAllowedBrowserNavigationUrl(tab.state.url)) {
        this.deps.db.updateHistoryMetadata({ url: tab.state.url, favicon: first });
      }
      this.emitState();
    });

    wc.onDidFailLoad((errorCode, errorDescription, _validatedURL, isMainFrame) => {
      // ERR_ABORTED (-3) happens normally on redirects, stop(), or intercepted downloads
      if (!isMainFrame || errorCode === -3) return;
      tab.state.isLoading = false;
      tab.state.error = errorDescription || `Page failed to load (error ${errorCode})`;
      this.syncViews();
      this.emitState();
    });

    wc.onRenderProcessGone((reason) => {
      tab.state.isLoading = false;
      tab.state.crashed = true;
      tab.state.error = `Web page process stopped unexpectedly (${reason}).`;
      this.syncViews();
      this.emitState();
    });

    tab.view = view;
    return view;
  }

  private destroyTabView(tab: InternalTab): void {
    const win = tab.attachedToWin || this.deps.getMainWindow();
    if (tab.view) {
      if (win) {
        tab.view.detachFromWindow(win);
      }
      tab.view.destroy();
      tab.view = null;
      tab.attachedToWin = null;
    }
  }

  private shouldShowTabView(tab: InternalTab | undefined): boolean {
    if (!tab) return false;
    if (!this.uiVisible) return false;
    if (tab.state.id !== this.activeTabId) return false;
    if (tab.state.url === 'about:blank') return false;
    if (tab.state.error || tab.state.crashed) return false;
    if (this.bounds.width <= 0 || this.bounds.height <= 0) return false;
    return true;
  }

  private syncViews(): void {
    const win = this.deps.getMainWindow();

    for (const id of this.tabOrder) {
      const tab = this.tabs.get(id);
      if (!tab || !tab.view) continue;

      const show = this.shouldShowTabView(tab);
      if (show && win && !win.isDestroyed()) {
        if (tab.attachedToWin !== win) {
          tab.view.attachToWindow(win);
          tab.attachedToWin = win;
        }
        tab.view.setBounds(this.bounds);
        tab.view.setVisible(true);
      } else {
        tab.view.setVisible(false);
      }
    }
  }

  async createTab(initialUrl?: string): Promise<BrowserStateSnapshot> {
    this.ensureSessionReady();
    if (this.tabOrder.length >= MAX_TABS) {
      throw new Error(`Maximum of ${MAX_TABS} browser tabs reached.`);
    }

    const tab = this.createBlankTabRecord(true);
    this.syncViews();
    this.emitState();

    if (initialUrl && initialUrl.trim() && initialUrl.trim() !== 'about:blank') {
      return this.navigate(tab.state.id, initialUrl);
    }

    return this.getState();
  }

  switchTab(tabId: string): BrowserStateSnapshot {
    if (!this.tabs.has(tabId)) {
      throw new Error(`Browser tab "${tabId}" not found.`);
    }
    this.activeTabId = tabId;
    this.syncViews();
    return this.emitState();
  }

  closeTab(tabId: string): BrowserStateSnapshot {
    const tab = this.tabs.get(tabId);
    if (!tab) {
      return this.getState();
    }

    const closingIndex = this.tabOrder.indexOf(tabId);
    this.destroyTabView(tab);
    this.tabs.delete(tabId);
    this.tabOrder = this.tabOrder.filter((id) => id !== tabId);

    if (this.tabOrder.length === 0) {
      this.activeTabId = null;
      this.createBlankTabRecord(true);
    } else if (this.activeTabId === tabId) {
      const nextIndex = Math.max(0, Math.min(closingIndex, this.tabOrder.length - 1));
      this.activeTabId = this.tabOrder[nextIndex];
    }

    this.syncViews();
    return this.emitState();
  }

  async navigate(tabId: string, rawInput: string): Promise<BrowserStateSnapshot> {
    const tab = this.tabs.get(tabId);
    if (!tab) {
      throw new Error(`Browser tab "${tabId}" not found.`);
    }

    this.activeTabId = tabId;
    const trimmed = rawInput.trim();

    if (trimmed === 'about:blank') {
      this.destroyTabView(tab);
      tab.state = {
        ...tab.state,
        url: 'about:blank',
        title: 'New Tab',
        favicon: '',
        isLoading: false,
        canGoBack: false,
        canGoForward: false,
        error: null,
        crashed: false,
      };
      this.syncViews();
      return this.emitState();
    }

    if (isMagnetUrl(trimmed)) {
      await this.interceptMagnetUrl(trimmed);
      return this.getState();
    }

    const settings = this.deps.getSettings();
    const searchEngine: BrowserSearchEngine = settings.browserSearchEngine || 'duckduckgo';
    const resolution = resolveNavigationTarget(trimmed, searchEngine);

    if (!resolution.ok) {
      tab.state.error = resolution.error;
      tab.state.isLoading = false;
      this.syncViews();
      return this.emitState();
    }

    if (tab.state.crashed) {
      this.destroyTabView(tab);
    }

    tab.state.error = null;
    tab.state.crashed = false;
    tab.state.url = resolution.url;
    tab.state.title = resolution.url;
    tab.state.isLoading = true;
    tab.state.favicon = '';

    const view = this.ensureTabView(tab);
    this.syncViews();
    this.emitState();

    try {
      await view.webContents.loadURL(resolution.url);
    } catch (err) {
      const msg = (err as Error)?.message || '';
      const code = (err as { errno?: number; code?: string })?.errno;
      if (code !== -3 && !msg.includes('ERR_ABORTED')) {
        tab.state.isLoading = false;
        tab.state.error = msg || 'Navigation failed.';
        this.syncViews();
        this.emitState();
      }
    }

    return this.getState();
  }

  goBack(tabId: string): BrowserStateSnapshot {
    const tab = this.tabs.get(tabId);
    if (tab?.view && !tab.view.webContents.isDestroyed() && tab.view.webContents.canGoBack()) {
      tab.state.error = null;
      tab.view.webContents.goBack();
      this.syncViews();
      return this.emitState();
    }
    return this.getState();
  }

  goForward(tabId: string): BrowserStateSnapshot {
    const tab = this.tabs.get(tabId);
    if (tab?.view && !tab.view.webContents.isDestroyed() && tab.view.webContents.canGoForward()) {
      tab.state.error = null;
      tab.view.webContents.goForward();
      this.syncViews();
      return this.emitState();
    }
    return this.getState();
  }

  async reload(tabId: string): Promise<BrowserStateSnapshot> {
    const tab = this.tabs.get(tabId);
    if (!tab) return this.getState();

    if (tab.state.url === 'about:blank') {
      tab.state.error = null;
      tab.state.crashed = false;
      return this.emitState();
    }

    if (tab.state.crashed || !tab.view || tab.view.webContents.isDestroyed()) {
      return this.navigate(tabId, tab.state.url);
    }

    tab.state.error = null;
    tab.state.crashed = false;
    this.syncViews();
    tab.view.webContents.reload();
    return this.emitState();
  }

  stop(tabId: string): BrowserStateSnapshot {
    const tab = this.tabs.get(tabId);
    if (tab?.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.stop();
    }
    if (tab) {
      tab.state.isLoading = false;
    }
    return this.emitState();
  }

  setBounds(bounds: BrowserBounds): void {
    this.bounds = {
      x: Math.max(0, Math.round(bounds.x)),
      y: Math.max(0, Math.round(bounds.y)),
      width: Math.max(0, Math.round(bounds.width)),
      height: Math.max(0, Math.round(bounds.height)),
    };
    this.syncViews();
  }

  setVisible(visible: boolean): void {
    this.uiVisible = Boolean(visible);
    this.syncViews();
    this.emitState();
  }

  destroyAll(): void {
    for (const tab of this.tabs.values()) {
      this.destroyTabView(tab);
    }
    this.tabs.clear();
    this.tabOrder = [];
    this.activeTabId = null;
  }

  private async interceptMagnetUrl(magnetUrl: string): Promise<void> {
    try {
      const record = await this.deps.downloadService.addTorrentDownload({
        sourceType: 'magnet',
        magnetUri: magnetUrl,
        startImmediately: true,
      });
      this.emitDownloadNotice({
        status: 'started',
        fileName: record.fileName,
        url: magnetUrl,
        message: `Magnet torrent queued in DownloadHub: ${record.fileName}`,
      });
    } catch (err) {
      const msg = (err as Error).message || 'Failed to add magnet download';
      const isDuplicate = msg.toLowerCase().includes('already');
      this.emitDownloadNotice({
        status: isDuplicate ? 'duplicate' : 'error',
        fileName: 'Magnet Torrent',
        url: magnetUrl,
        message: msg,
      });
    }
  }

  private isDuplicateRecentIntercept(url: string): boolean {
    const now = Date.now();
    for (const [key, ts] of this.recentIntercepts.entries()) {
      if (now - ts > DUPLICATE_INTERCEPT_WINDOW_MS) {
        this.recentIntercepts.delete(key);
      }
    }
    const prev = this.recentIntercepts.get(url);
    if (prev && now - prev <= DUPLICATE_INTERCEPT_WINDOW_MS) {
      return true;
    }
    this.recentIntercepts.set(url, now);
    return false;
  }

  private handleWillDownload(item: ManagedDownloadItem): void {
    const url = (item.getURL() || '').trim();
    const fileName = sanitizeDownloadFilename(item.getFilename() || '', url);

    if (isMagnetUrl(url)) {
      item.cancel();
      void this.interceptMagnetUrl(url);
      return;
    }

    if (isSupportedDownloadProtocol(url)) {
      // Cancel Electron's built-in Chromium download immediately so DownloadHub manages it exclusively
      item.cancel();

      if (this.isDuplicateRecentIntercept(url)) {
        this.emitDownloadNotice({
          status: 'duplicate',
          fileName,
          url,
          message: `Skipped duplicate download trigger for ${fileName}`,
        });
        return;
      }

      void this.deps.downloadService
        .addDownload({
          url,
          filename: fileName,
          startImmediately: true,
        })
        .then((record) => {
          this.emitDownloadNotice({
            status: record.status === 'failed' ? 'error' : 'started',
            fileName: record.fileName,
            url,
            message: record.status === 'failed'
              ? record.errorMessage || `Download could not start: ${record.fileName}`
              : record.status === 'queued' || record.status === 'waiting'
                ? `Download queued in DownloadHub: ${record.fileName}`
                : `Download started in DownloadHub: ${record.fileName}`,
          });
        })
        .catch((err) => {
          const msg = (err as Error).message || 'Failed to queue download';
          const isDuplicate = msg.toLowerCase().includes('already');
          this.emitDownloadNotice({
            status: isDuplicate ? 'duplicate' : 'error',
            fileName,
            url,
            message: msg,
          });
        });
      return;
    }

    if (isBlobOrDataUrl(url)) {
      const settings = this.deps.getSettings();
      const targetDir = settings.downloadDir;
      try {
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }
        const savePath = resolveUniqueFilePath(targetDir, fileName);
        item.setSavePath(savePath);
        item.onceDone((state) => {
          if (state === 'completed') {
            this.emitDownloadNotice({
              status: 'saved',
              fileName,
              url,
              message: `Saved generated browser file to ${savePath}`,
            });
          } else {
            this.emitDownloadNotice({
              status: 'error',
              fileName,
              url,
              message: `Browser file save ${state}: ${fileName}`,
            });
          }
        });
      } catch (err) {
        item.cancel();
        this.emitDownloadNotice({
          status: 'error',
          fileName,
          url,
          message: `Could not save generated file: ${(err as Error).message}`,
        });
      }
      return;
    }

    item.cancel();
    this.emitDownloadNotice({
      status: 'unsupported',
      fileName,
      url,
      message: `Unsupported download URL scheme for ${fileName}.`,
    });
  }
}
