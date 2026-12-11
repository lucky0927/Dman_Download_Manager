import { create } from 'zustand';
import type {
  BrowserBookmark,
  BrowserBounds,
  BrowserDownloadNotice,
  BrowserHistoryEntry,
  BrowserStateSnapshot,
  BrowserTabState,
} from '../types';

export type BrowserDrawerPanel = 'none' | 'bookmarks' | 'history';

interface BrowserStoreState {
  tabs: BrowserTabState[];
  activeTabId: string | null;
  visible: boolean;
  bookmarks: BrowserBookmark[];
  history: BrowserHistoryEntry[];
  downloadNotice: BrowserDownloadNotice | null;
  activeDrawer: BrowserDrawerPanel;
  isInitialized: boolean;

  initBrowser: () => () => void;
  applySnapshot: (snapshot: BrowserStateSnapshot) => void;
  createTab: (initialUrl?: string) => Promise<void>;
  switchTab: (tabId: string) => Promise<void>;
  closeTab: (tabId: string) => Promise<void>;
  navigate: (tabId: string, urlOrQuery: string) => Promise<void>;
  goBack: (tabId: string) => Promise<void>;
  goForward: (tabId: string) => Promise<void>;
  reload: (tabId: string) => Promise<void>;
  stop: (tabId: string) => Promise<void>;
  setBounds: (bounds: BrowserBounds) => Promise<void>;
  setVisible: (visible: boolean) => Promise<void>;
  refreshBookmarks: () => Promise<void>;
  addBookmark: (input: { url: string; title: string; favicon?: string }) => Promise<void>;
  removeBookmark: (idOrUrl: string) => Promise<void>;
  toggleBookmarkForTab: (tab: BrowserTabState | null) => Promise<void>;
  refreshHistory: () => Promise<void>;
  clearHistory: () => Promise<void>;
  setActiveDrawer: (panel: BrowserDrawerPanel) => void;
  dismissDownloadNotice: () => void;
}

export const useBrowserStore = create<BrowserStoreState>((set, get) => ({
  tabs: [
    {
      id: 'initial-tab',
      title: 'New Tab',
      url: 'about:blank',
      favicon: '',
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      error: null,
      crashed: false,
    },
  ],
  activeTabId: 'initial-tab',
  visible: false,
  bookmarks: [],
  history: [],
  downloadNotice: null,
  activeDrawer: 'none',
  isInitialized: false,

  applySnapshot: (snapshot) => {
    set({
      tabs: snapshot.tabs,
      activeTabId: snapshot.activeTabId,
      visible: snapshot.visible,
      isInitialized: true,
    });
  },

  initBrowser: () => {
    const api = window.electronAPI;
    if (!api) return () => {};

    void api
      .getBrowserState()
      .then((snapshot) => {
        get().applySnapshot(snapshot);
      })
      .catch(() => {});

    void api
      .listBrowserBookmarks()
      .then((bookmarks) => {
        set({ bookmarks });
      })
      .catch(() => {});

    void api
      .listBrowserHistory()
      .then((history) => {
        set({ history });
      })
      .catch(() => {});

    const unsubState = api.onBrowserStateUpdated((snapshot) => {
      get().applySnapshot(snapshot);
      // Refresh history asynchronously after navigation state changes
      void api
        .listBrowserHistory()
        .then((history) => {
          set({ history });
        })
        .catch(() => {});
    });

    const unsubNotice = api.onBrowserDownloadIntercepted((notice) => {
      set({ downloadNotice: notice });
    });

    return () => {
      unsubState();
      unsubNotice();
    };
  },

  createTab: async (initialUrl?: string) => {
    const api = window.electronAPI;
    if (!api) return;
    const snapshot = await api.createBrowserTab(initialUrl);
    get().applySnapshot(snapshot);
  },

  switchTab: async (tabId: string) => {
    const api = window.electronAPI;
    if (!api) return;
    const snapshot = await api.switchBrowserTab(tabId);
    get().applySnapshot(snapshot);
  },

  closeTab: async (tabId: string) => {
    const api = window.electronAPI;
    if (!api) return;
    const snapshot = await api.closeBrowserTab(tabId);
    get().applySnapshot(snapshot);
  },

  navigate: async (tabId: string, urlOrQuery: string) => {
    const api = window.electronAPI;
    if (!api) return;
    const snapshot = await api.navigateBrowser(tabId, urlOrQuery);
    get().applySnapshot(snapshot);
    set({ activeDrawer: 'none' });
  },

  goBack: async (tabId: string) => {
    const api = window.electronAPI;
    if (!api) return;
    const snapshot = await api.browserGoBack(tabId);
    get().applySnapshot(snapshot);
  },

  goForward: async (tabId: string) => {
    const api = window.electronAPI;
    if (!api) return;
    const snapshot = await api.browserGoForward(tabId);
    get().applySnapshot(snapshot);
  },

  reload: async (tabId: string) => {
    const api = window.electronAPI;
    if (!api) return;
    const snapshot = await api.browserReload(tabId);
    get().applySnapshot(snapshot);
  },

  stop: async (tabId: string) => {
    const api = window.electronAPI;
    if (!api) return;
    const snapshot = await api.browserStop(tabId);
    get().applySnapshot(snapshot);
  },

  setBounds: async (bounds: BrowserBounds) => {
    const api = window.electronAPI;
    if (!api) return;
    await api.setBrowserBounds(bounds);
  },

  setVisible: async (visible: boolean) => {
    const api = window.electronAPI;
    if (!api) return;
    await api.setBrowserVisible(visible);
    set({ visible });
  },

  refreshBookmarks: async () => {
    const api = window.electronAPI;
    if (!api) return;
    const bookmarks = await api.listBrowserBookmarks();
    set({ bookmarks });
  },

  addBookmark: async (input) => {
    const api = window.electronAPI;
    if (!api) return;
    await api.addBrowserBookmark(input);
    await get().refreshBookmarks();
  },

  removeBookmark: async (idOrUrl: string) => {
    const api = window.electronAPI;
    if (!api) return;
    await api.removeBrowserBookmark(idOrUrl);
    await get().refreshBookmarks();
  },

  toggleBookmarkForTab: async (tab) => {
    if (!tab || (!tab.url.startsWith('http://') && !tab.url.startsWith('https://'))) return;
    const existing = get().bookmarks.find((bm) => bm.url === tab.url);
    if (existing) {
      await get().removeBookmark(existing.id);
    } else {
      await get().addBookmark({
        url: tab.url,
        title: tab.title || tab.url,
        favicon: tab.favicon || '',
      });
    }
  },

  refreshHistory: async () => {
    const api = window.electronAPI;
    if (!api) return;
    const history = await api.listBrowserHistory();
    set({ history });
  },

  clearHistory: async () => {
    const api = window.electronAPI;
    if (!api) return;
    await api.clearBrowserHistory();
    set({ history: [] });
  },

  setActiveDrawer: (panel) => {
    set((state) => ({
      activeDrawer: state.activeDrawer === panel ? 'none' : panel,
    }));
  },

  dismissDownloadNotice: () => set({ downloadNotice: null }),
}));
