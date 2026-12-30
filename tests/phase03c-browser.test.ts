import { ipcAuthorization, trustedIpcEvent } from './helpers/ipc';
// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BrowserWindow } from 'electron';
import { DatabaseService } from '../electron/services/database';
import {
  BrowserManager,
  type BrowserViewFactory,
  type ManagedBrowserSession,
  type ManagedBrowserView,
  type ManagedDownloadItem,
  type ManagedWebContents,
} from '../electron/services/browser/browser-manager';
import {
  buildSearchUrl,
  isAllowedBrowserNavigationUrl,
  resolveNavigationTarget,
  resolveUniqueFilePath,
  sanitizeDownloadFilename,
} from '../electron/services/browser/browser-utils';
import {
  registerIpcHandlers,
  validateBookmarkInput,
  validateBrowserBounds,
  validateSettingsPatch,
} from '../electron/main/ipc-handlers';
import type { AppSettings, BrowserBounds, BrowserDownloadNotice, BrowserStateSnapshot } from '../electron/types/ipc';

interface FakeViewControllers {
  view: ManagedBrowserView;
  triggerNavigate: (url: string, title?: string) => void;
  triggerTitle: (title: string) => void;
  triggerFavicon: (favicons: string[]) => void;
  triggerFailLoad: (errorCode: number, description: string, isMainFrame?: boolean) => void;
  triggerCrash: (reason?: string) => void;
  triggerWindowOpen: (url: string) => { action: 'deny' | 'allow' };
  triggerWillNavigate: (url: string) => boolean;
  lastBounds: () => BrowserBounds | null;
  isVisible: () => boolean;
  isDestroyed: () => boolean;
  historyStack: () => string[];
}

function createFakeBrowserHarness() {
  let securityConfiguredCount = 0;
  let willDownloadListener: ((item: ManagedDownloadItem) => void) | null = null;
  const createdViews: FakeViewControllers[] = [];

  const session: ManagedBrowserSession = {
    configureSecurityHandlers: () => {
      securityConfiguredCount += 1;
    },
    onWillDownload: (listener) => {
      willDownloadListener = listener;
    },
  };

  const viewFactory: BrowserViewFactory = {
    getSession: () => session,
    createView: () => {
      const history: string[] = [];
      let historyIndex = -1;
      let currentTitle = 'New Tab';
      let destroyed = false;
      let visible = false;
      let bounds: BrowserBounds | null = null;

      let windowOpenHandler: ((details: { url: string }) => { action: 'deny' | 'allow' }) | null = null;
      const willNavigateListeners: ((preventDefault: () => void, url: string) => void)[] = [];
      const startLoadingListeners: (() => void)[] = [];
      const stopLoadingListeners: (() => void)[] = [];
      const didNavigateListeners: ((url: string) => void)[] = [];
      const didNavigateInPageListeners: ((url: string, isMainFrame: boolean) => void)[] = [];
      const titleListeners: ((title: string) => void)[] = [];
      const faviconListeners: ((favicons: string[]) => void)[] = [];
      const failLoadListeners: ((
        code: number,
        desc: string,
        url: string,
        isMainFrame: boolean
      ) => void)[] = [];
      const crashListeners: ((reason: string) => void)[] = [];

      const navigateInternal = (url: string, title = `Title for ${url}`) => {
        startLoadingListeners.forEach((cb) => cb());
        history.splice(historyIndex + 1);
        history.push(url);
        historyIndex = history.length - 1;
        currentTitle = title;
        didNavigateListeners.forEach((cb) => cb(url));
        stopLoadingListeners.forEach((cb) => cb());
      };

      const wc: ManagedWebContents = {
        getURL: () => (historyIndex >= 0 ? history[historyIndex] : 'about:blank'),
        getTitle: () => currentTitle,
        canGoBack: () => historyIndex > 0,
        canGoForward: () => historyIndex >= 0 && historyIndex < history.length - 1,
        goBack: () => {
          if (historyIndex > 0) {
            historyIndex -= 1;
            const url = history[historyIndex];
            didNavigateListeners.forEach((cb) => cb(url));
          }
        },
        goForward: () => {
          if (historyIndex < history.length - 1) {
            historyIndex += 1;
            const url = history[historyIndex];
            didNavigateListeners.forEach((cb) => cb(url));
          }
        },
        reload: () => {
          const url = history[historyIndex] || 'about:blank';
          startLoadingListeners.forEach((cb) => cb());
          didNavigateListeners.forEach((cb) => cb(url));
          stopLoadingListeners.forEach((cb) => cb());
        },
        stop: () => {
          stopLoadingListeners.forEach((cb) => cb());
        },
        loadURL: async (url: string) => {
          navigateInternal(url);
        },
        isDestroyed: () => destroyed,
        close: () => {
          destroyed = true;
        },
        setWindowOpenHandler: (handler) => {
          windowOpenHandler = handler;
        },
        onWillNavigate: (listener) => willNavigateListeners.push(listener),
        onDidStartLoading: (listener) => startLoadingListeners.push(listener),
        onDidStopLoading: (listener) => stopLoadingListeners.push(listener),
        onDidNavigate: (listener) => didNavigateListeners.push(listener),
        onDidNavigateInPage: (listener) => didNavigateInPageListeners.push(listener),
        onPageTitleUpdated: (listener) => titleListeners.push(listener),
        onPageFaviconUpdated: (listener) => faviconListeners.push(listener),
        onDidFailLoad: (listener) => failLoadListeners.push(listener),
        onRenderProcessGone: (listener) => crashListeners.push(listener),
      };

      const view: ManagedBrowserView = {
        webContents: wc,
        setBounds: (nextBounds) => {
          bounds = nextBounds;
        },
        setVisible: (nextVisible) => {
          visible = nextVisible;
        },
        attachToWindow: () => {},
        detachFromWindow: () => {},
        destroy: () => {
          destroyed = true;
        },
      };

      createdViews.push({
        view,
        triggerNavigate: navigateInternal,
        triggerTitle: (t) => {
          currentTitle = t;
          titleListeners.forEach((cb) => cb(t));
        },
        triggerFavicon: (f) => faviconListeners.forEach((cb) => cb(f)),
        triggerFailLoad: (code, desc, isMainFrame = true) =>
          failLoadListeners.forEach((cb) => cb(code, desc, wc.getURL(), isMainFrame)),
        triggerCrash: (reason = 'crashed') => crashListeners.forEach((cb) => cb(reason)),
        triggerWindowOpen: (url) => (windowOpenHandler ? windowOpenHandler({ url }) : { action: 'deny' }),
        triggerWillNavigate: (url) => {
          let prevented = false;
          willNavigateListeners.forEach((cb) =>
            cb(() => {
              prevented = true;
            }, url)
          );
          return prevented;
        },
        lastBounds: () => bounds,
        isVisible: () => visible,
        isDestroyed: () => destroyed,
        historyStack: () => [...history],
      });

      return view;
    },
  };

  return {
    viewFactory,
    createdViews,
    getSecurityConfiguredCount: () => securityConfiguredCount,
    triggerDownload: (item: ManagedDownloadItem) => {
      if (!willDownloadListener) {
        throw new Error('will-download listener not registered');
      }
      willDownloadListener(item);
    },
  };
}

describe('Phase 03C - Browser Utilities & URL Security', () => {
  it('resolves URLs, localhost/ports, domains, and search queries correctly', () => {
    expect(resolveNavigationTarget('https://example.com/file.zip')).toEqual({
      ok: true,
      url: 'https://example.com/file.zip',
      isSearch: false,
    });
    expect(resolveNavigationTarget('github.com/electron/electron')).toEqual({
      ok: true,
      url: 'https://github.com/electron/electron',
      isSearch: false,
    });
    expect(resolveNavigationTarget('localhost:3000/test')).toEqual({
      ok: true,
      url: 'http://localhost:3000/test',
      isSearch: false,
    });
    expect(resolveNavigationTarget('127.0.0.1:8080')).toEqual({
      ok: true,
      url: 'http://127.0.0.1:8080/',
      isSearch: false,
    });

    expect(resolveNavigationTarget('ubuntu iso download', 'duckduckgo')).toEqual({
      ok: true,
      url: 'https://duckduckgo.com/?q=ubuntu%20iso%20download',
      isSearch: true,
    });
    expect(buildSearchUrl('download manager', 'brave')).toBe(
      'https://search.brave.com/search?q=download%20manager'
    );
    expect(buildSearchUrl('download manager', 'google')).toBe(
      'https://www.google.com/search?q=download%20manager'
    );
  });

  it('blocks unsafe URL protocols and sanitizes download filenames', () => {
    expect(resolveNavigationTarget('javascript:alert(1)').ok).toBe(false);
    expect(resolveNavigationTarget('file:///etc/passwd').ok).toBe(false);
    expect(resolveNavigationTarget('data:text/html,<h1>x</h1>').ok).toBe(false);
    expect(resolveNavigationTarget('vbscript:msgbox').ok).toBe(false);
    expect(resolveNavigationTarget('ftp://ftp.example.com/file.bin').ok).toBe(false);

    expect(isAllowedBrowserNavigationUrl('https://archive.org')).toBe(true);
    expect(isAllowedBrowserNavigationUrl('file:///tmp/test.html')).toBe(false);
    expect(isAllowedBrowserNavigationUrl('javascript:void(0)')).toBe(false);

    expect(sanitizeDownloadFilename('../../bad:name*?.zip')).toBe('bad_name__.zip');
    const downloadRoot = path.join(os.tmpdir(), 'downloadhub-unique-check');
    const firstCandidate = path.join(downloadRoot, 'report.pdf');
    const secondCandidate = path.join(downloadRoot, 'report (1).pdf');
    expect(resolveUniqueFilePath(downloadRoot, 'report.pdf', (p) => p === firstCandidate)).toBe(
      secondCandidate
    );
    expect(
      resolveUniqueFilePath(
        downloadRoot,
        'report.pdf',
        (p) => p === firstCandidate || p === secondCandidate
      )
    ).toBe(path.join(downloadRoot, 'report (2).pdf'));
  });
});

describe('Phase 03C - SQLite Bookmarks & History Persistence', () => {
  let tmpDir: string;
  let dbPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-p03c-db-'));
    dbPath = path.join(tmpDir, 'test.db');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('persists bookmarks and browsing history across database reopen', () => {
    const db1 = new DatabaseService(dbPath);
    expect(db1.getAppliedMigrations()).toEqual([1, 2, 3, 4, 5]);

    const b1 = db1.addBookmark({ url: 'https://archive.org', title: 'Internet Archive' });
    const b2 = db1.addBookmark({ url: 'https://github.com', title: 'GitHub' });
    // Updating same URL preserves deduplication
    db1.addBookmark({ url: 'https://archive.org', title: 'Archive.org Updated' });

    expect(db1.listBookmarks()).toHaveLength(2);
    expect(db1.removeBookmark(b2.id)).toBe(true);

    db1.recordHistoryVisit({ url: 'https://archive.org', title: 'Archive Home' });
    db1.recordHistoryVisit({ url: 'https://archive.org', title: 'Archive Updated' });
    db1.updateHistoryMetadata({ url: 'https://archive.org', favicon: 'https://archive.org/favicon.ico' });
    db1.close();

    const db2 = new DatabaseService(dbPath);
    const bookmarks = db2.listBookmarks();
    expect(bookmarks).toHaveLength(1);
    expect(bookmarks[0].id).toBe(b1.id);
    expect(bookmarks[0].title).toBe('Archive.org Updated');

    const history = db2.listHistory();
    expect(history).toHaveLength(1);
    expect(history[0].visitCount).toBe(2);
    expect(history[0].favicon).toBe('https://archive.org/favicon.ico');

    db2.clearBrowserHistory();
    expect(db2.listHistory()).toEqual([]);
    db2.close();
  });
});

describe('Phase 03C - BrowserManager Lifecycle, Security, History & Downloads', () => {
  let db: DatabaseService;
  let tmpDir: string;
  let addDownloadMock: ReturnType<typeof vi.fn>;
  let addTorrentMock: ReturnType<typeof vi.fn>;
  let states: BrowserStateSnapshot[];
  let notices: BrowserDownloadNotice[];
  let harness: ReturnType<typeof createFakeBrowserHarness>;
  let manager: BrowserManager;
  let fakeWindow: BrowserWindow;
  let defaultSettings: AppSettings;

  beforeEach(() => {
    fakeWindow = { isDestroyed: () => false } as unknown as BrowserWindow;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-bm-'));
    defaultSettings = {
      theme: 'dark',
      language: 'en',
      downloadDir: tmpDir,
      maxConcurrentDownloads: 3,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
      aria2BinaryPath: '',
      browserHomePage: 'https://archive.org',
      browserSearchEngine: 'duckduckgo',
    };
    db = new DatabaseService(':memory:');
    db.saveSettings({
      downloadDir: tmpDir,
      browserHomePage: 'https://archive.org',
      browserSearchEngine: 'duckduckgo',
    });

    addDownloadMock = vi.fn(async (input) => ({
      id: 'dl-1',
      gid: 'gid-1',
      url: input.url,
      name: input.filename || 'file.bin',
      fileName: input.filename || 'file.bin',
      destination: tmpDir,
      filePath: path.join(tmpDir, input.filename || 'file.bin'),
      category: 'other' as const,
      categoryId: 'other' as const,
      status: 'active' as const,
      totalSizeBytes: 0,
      totalLength: 0,
      downloadedSizeBytes: 0,
      completedLength: 0,
      speedBytesPerSec: 0,
      downloadSpeed: 0,
      uploadSpeed: 0,
      etaSeconds: 0,
      progressPercent: 0,
      maxConnections: 5,
      maxSpeedLimitKbps: 0,
      maxRetries: 3,
      errorCode: null,
      errorMessage: null,
      queuePosition: null,
      priority: 0,
      createdAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      completedAt: null,
      updatedAt: new Date().toISOString(),
    }));
    addTorrentMock = vi.fn(async (input) => ({
      id: 'tor-1',
      gid: 'gid-tor-1',
      url: input.magnetUri || '',
      name: 'Ubuntu ISO',
      fileName: 'Ubuntu ISO',
      destination: tmpDir,
      filePath: path.join(tmpDir, 'Ubuntu ISO'),
      category: 'software' as const,
      categoryId: 'software' as const,
      status: 'active' as const,
      totalSizeBytes: 0,
      totalLength: 0,
      downloadedSizeBytes: 0,
      completedLength: 0,
      speedBytesPerSec: 0,
      downloadSpeed: 0,
      uploadSpeed: 0,
      etaSeconds: 0,
      progressPercent: 0,
      maxConnections: 5,
      maxSpeedLimitKbps: 0,
      maxRetries: 3,
      errorCode: null,
      errorMessage: null,
      queuePosition: null,
      priority: 0,
      createdAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      completedAt: null,
      updatedAt: new Date().toISOString(),
    }));

    states = [];
    notices = [];
    harness = createFakeBrowserHarness();

    manager = new BrowserManager({
      db,
      downloadService: {
        addDownload: addDownloadMock,
        addTorrentDownload: addTorrentMock,
      },
      getSettings: () => db.getSettings(defaultSettings),
      getMainWindow: () => fakeWindow,
      onStateChange: (s) => states.push(s),
      onDownloadIntercepted: (n) => notices.push(n),
      viewFactory: harness.viewFactory,
    });
    manager.initialize();
  });

  afterEach(() => {
    manager.destroyAll();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('manages tab creation, switching, closing, final tab reset, bounds and visibility', async () => {
    const initial = manager.getState();
    expect(initial.tabs).toHaveLength(1);
    expect(initial.tabs[0].url).toBe('about:blank');
    expect(harness.getSecurityConfiguredCount()).toBe(1);

    manager.setBounds({ x: 240, y: 120, width: 900, height: 600 });
    manager.setVisible(true);

    const firstId = initial.tabs[0].id;
    await manager.navigate(firstId, 'https://archive.org');
    expect(harness.createdViews).toHaveLength(1);
    expect(harness.createdViews[0].isVisible()).toBe(true);
    expect(harness.createdViews[0].lastBounds()).toEqual({ x: 240, y: 120, width: 900, height: 600 });

    const created = await manager.createTab('https://github.com');
    expect(created.tabs).toHaveLength(2);
    const secondId = created.activeTabId!;
    expect(harness.createdViews[0].isVisible()).toBe(false);
    expect(harness.createdViews[1].isVisible()).toBe(true);

    // Hiding browser UI hides active native view
    manager.setVisible(false);
    expect(harness.createdViews[1].isVisible()).toBe(false);
    manager.setVisible(true);
    expect(harness.createdViews[1].isVisible()).toBe(true);

    // Closing second tab restores first tab
    const afterCloseSecond = manager.closeTab(secondId);
    expect(afterCloseSecond.tabs).toHaveLength(1);
    expect(afterCloseSecond.activeTabId).toBe(firstId);
    expect(harness.createdViews[1].isDestroyed()).toBe(true);
    expect(harness.createdViews[0].isVisible()).toBe(true);

    // Closing the final tab resets cleanly to a fresh New Tab instead of empty list
    const afterCloseFinal = manager.closeTab(firstId);
    expect(afterCloseFinal.tabs).toHaveLength(1);
    expect(afterCloseFinal.tabs[0].url).toBe('about:blank');
    expect(afterCloseFinal.tabs[0].title).toBe('New Tab');
  });

  it('supports back, forward, reload, search queries, invalid URLs, crash recovery, and history filtering', async () => {
    const tabId = manager.getState().activeTabId!;
    manager.setBounds({ x: 0, y: 0, width: 800, height: 600 });
    manager.setVisible(true);

    await manager.navigate(tabId, 'example.com');
    await manager.navigate(tabId, 'linux download manager');
    expect(manager.getState().tabs[0].url).toBe(
      'https://duckduckgo.com/?q=linux%20download%20manager'
    );
    expect(manager.getState().tabs[0].canGoBack).toBe(true);

    manager.goBack(tabId);
    expect(manager.getState().tabs[0].url).toBe('https://example.com/');
    expect(manager.getState().tabs[0].canGoForward).toBe(true);

    manager.goForward(tabId);
    expect(manager.getState().tabs[0].url).toBe(
      'https://duckduckgo.com/?q=linux%20download%20manager'
    );

    // Invalid URL triggers error state and hides WebContentsView without saving history
    await manager.navigate(tabId, 'file:///etc/shadow');
    expect(manager.getState().tabs[0].error).toMatch(/Blocked protocol/i);
    expect(harness.createdViews[0].isVisible()).toBe(false);

    // Crash recovery
    await manager.navigate(tabId, 'https://example.com/');
    harness.createdViews[0].triggerCrash('oom');
    expect(manager.getState().tabs[0].crashed).toBe(true);
    expect(harness.createdViews[0].isVisible()).toBe(false);
    await manager.reload(tabId);
    expect(manager.getState().tabs[0].crashed).toBe(false);

    // Non-main-frame and -3 ERR_ABORTED errors must not break page
    harness.createdViews[harness.createdViews.length - 1].triggerFailLoad(-3, 'ERR_ABORTED', true);
    expect(manager.getState().tabs[0].error).toBeNull();

    // History never contains about:blank or file://
    const historyUrls = db.listHistory().map((h) => h.url);
    expect(historyUrls).not.toContain('about:blank');
    expect(historyUrls).not.toContain('file:///etc/shadow');
    expect(historyUrls).toContain('https://example.com/');
  });

  it('enforces safe popup and will-navigate restrictions', async () => {
    const tabId = manager.getState().activeTabId!;
    await manager.navigate(tabId, 'https://archive.org');
    const view = harness.createdViews[0];

    // Valid https popup opens in new tab and denies raw BrowserWindow
    const popupResult = view.triggerWindowOpen('https://github.com/releases');
    expect(popupResult.action).toBe('deny');
    await vi.waitFor(() => {
      expect(manager.getState().tabs).toHaveLength(2);
    });

    // Unsafe popup is denied without creating a tab
    const unsafePopup = view.triggerWindowOpen('javascript:alert(1)');
    expect(unsafePopup.action).toBe('deny');
    expect(manager.getState().tabs).toHaveLength(2);

    // will-navigate blocks file:// and javascript:
    expect(view.triggerWillNavigate('file:///etc/passwd')).toBe(true);
    expect(view.triggerWillNavigate('javascript:alert(1)')).toBe(true);
    expect(view.triggerWillNavigate('https://archive.org/about')).toBe(false);

    // will-navigate with magnet: intercepts cleanly as torrent
    expect(view.triggerWillNavigate('magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567')).toBe(
      true
    );
    await vi.waitFor(() => {
      expect(addTorrentMock).toHaveBeenCalledTimes(1);
    });
  });

  it('intercepts downloads cleanly, routes magnets, handles blobs, and prevents duplicates', async () => {
    const makeDownloadItem = (url: string, filename: string) => {
      let cancelled = false;
      let savedPath = '';
      let doneCb: ((state: string) => void) | null = null;
      const item: ManagedDownloadItem = {
        getURL: () => url,
        getFilename: () => filename,
        cancel: () => {
          cancelled = true;
        },
        setSavePath: (p) => {
          savedPath = p;
        },
        onceDone: (cb) => {
          doneCb = cb;
        },
      };
      return {
        item,
        wasCancelled: () => cancelled,
        getSavedPath: () => savedPath,
        finish: (state: string) => doneCb?.(state),
      };
    };

    // 1. Standard HTTPS download -> cancelled in Electron, added via DownloadService
    const dl1 = makeDownloadItem('https://example.com/installer.tar.gz', 'installer.tar.gz');
    harness.triggerDownload(dl1.item);
    expect(dl1.wasCancelled()).toBe(true);
    await vi.waitFor(() => {
      expect(addDownloadMock).toHaveBeenCalledWith({
        url: 'https://example.com/installer.tar.gz',
        filename: 'installer.tar.gz',
        startImmediately: true,
      });
      expect(notices.some((n) => n.status === 'started' && n.fileName === 'installer.tar.gz')).toBe(
        true
      );
    });

    // 2. Duplicate rapid trigger for exact same URL is skipped
    const dlDup = makeDownloadItem('https://example.com/installer.tar.gz', 'installer.tar.gz');
    harness.triggerDownload(dlDup.item);
    expect(dlDup.wasCancelled()).toBe(true);
    expect(addDownloadMock).toHaveBeenCalledTimes(1);
    expect(notices.some((n) => n.status === 'duplicate')).toBe(true);

    // 3. Magnet download routed to torrent service
    const mag = makeDownloadItem(
      'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Ubuntu',
      'Ubuntu'
    );
    harness.triggerDownload(mag.item);
    expect(mag.wasCancelled()).toBe(true);
    await vi.waitFor(() => {
      expect(addTorrentMock).toHaveBeenCalledTimes(1);
    });

    // 4. Blob/Data URL saved cleanly to downloadDir with non-overwriting path
    fs.writeFileSync(path.join(tmpDir, 'export.csv'), 'old');
    const blobDl = makeDownloadItem('blob:https://example.com/123', 'export.csv');
    harness.triggerDownload(blobDl.item);
    expect(blobDl.wasCancelled()).toBe(false);
    expect(blobDl.getSavedPath()).toBe(path.join(tmpDir, 'export (1).csv'));
    blobDl.finish('completed');
    expect(notices.some((n) => n.status === 'saved')).toBe(true);

    // 5. Unsupported URL scheme is cancelled safely
    const customDl = makeDownloadItem('customscheme://payload', 'bad.bin');
    harness.triggerDownload(customDl.item);
    expect(customDl.wasCancelled()).toBe(true);
    expect(notices.some((n) => n.status === 'unsupported')).toBe(true);
  });

  it('validates browser settings, bounds, bookmark payloads, and registers IPC channels', () => {
    expect(validateBrowserBounds({ x: -10, y: 12.6, width: 800.4, height: 500.9 })).toEqual({
      x: 0,
      y: 13,
      width: 800,
      height: 501,
    });
    expect(() => validateBookmarkInput({ url: 'javascript:alert(1)', title: 'Bad' })).toThrow();
    expect(validateBookmarkInput({ url: 'https://archive.org', title: 'Archive' })).toEqual({
      url: 'https://archive.org',
      title: 'Archive',
      favicon: '',
    });

    expect(() =>
      validateSettingsPatch({ browserHomePage: 'javascript:alert(1)' })
    ).toThrow();
    expect(() =>
      validateSettingsPatch({ browserSearchEngine: 'bing' as never })
    ).toThrow();
    expect(
      validateSettingsPatch({
        browserHomePage: 'https://github.com',
        browserSearchEngine: 'brave',
      })
    ).toEqual({
      browserHomePage: 'https://github.com',
      browserSearchEngine: 'brave',
    });

    const registeredChannels = new Set<string>();
    const fakeIpcMain = {
      handle: (channel: string) => {
        registeredChannels.add(channel);
      },
    } as unknown as Electron.IpcMain;

    registerIpcHandlers({
      authorization: ipcAuthorization,
      ipcMain: fakeIpcMain,
      getDownloadService: () => null,
      getBrowserManager: () => manager,
      getDb: () => db,
      loadSettings: () => db.getSettings(defaultSettings),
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

    expect(registeredChannels.has('browser:getState')).toBe(true);
    expect(registeredChannels.has('browser:createTab')).toBe(true);
    expect(registeredChannels.has('browser:navigate')).toBe(true);
    expect(registeredChannels.has('browser:bookmarks:add')).toBe(true);
    expect(registeredChannels.has('browser:history:clear')).toBe(true);
  });
});
