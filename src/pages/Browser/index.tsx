import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Globe,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  Plus,
  X,
  Search,
  Lock,
  Bookmark,
  History as HistoryIcon,
  ShieldCheck,
  ExternalLink,
  MoreVertical,
  AlertTriangle,
  Download,
  Trash2,
  Loader2,
  Star,
} from 'lucide-react';
import { useBrowserStore } from '../../store/useBrowserStore';
import { useNavStore } from '../../store/useNavStore';

const QUICK_LINKS = [
  { name: 'Internet Archive', url: 'https://archive.org', desc: 'Digital Library & Public Media' },
  { name: 'GitHub Releases', url: 'https://github.com', desc: 'Open Source Software & Code' },
  { name: 'Wikimedia Commons', url: 'https://commons.wikimedia.org', desc: 'Open Media Repository' },
  { name: 'Debian Packages', url: 'https://packages.debian.org', desc: 'Official Linux Packages' },
  { name: 'Pixabay', url: 'https://pixabay.com', desc: 'Free Media & Stock Assets' },
  { name: 'YouTube', url: 'https://www.youtube.com', desc: 'Video Streaming Platform' },
];

export const BrowserPage: React.FC = () => {
  const {
    tabs,
    activeTabId,
    bookmarks,
    history,
    downloadNotice,
    activeDrawer,
    initBrowser,
    createTab,
    switchTab,
    closeTab,
    navigate,
    goBack,
    goForward,
    reload,
    stop,
    setBounds,
    setVisible,
    toggleBookmarkForTab,
    removeBookmark,
    refreshBookmarks,
    refreshHistory,
    clearHistory,
    setActiveDrawer,
    dismissDownloadNotice,
  } = useBrowserStore();

  const activeSection = useNavStore((s) => s.activeSection);
  const isAboutModalOpen = useNavStore((s) => s.isAboutModalOpen);
  const setActiveSection = useNavStore((s) => s.setActiveSection);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0] || null,
    [tabs, activeTabId]
  );

  const [urlInput, setUrlInput] = useState('');
  const [startSearchInput, setStartSearchInput] = useState('');
  const [homePageUrl, setHomePageUrl] = useState('https://archive.org');
  const [menuOpen, setMenuOpen] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const cleanup = initBrowser();
    window.electronAPI
      ?.getSettings()
      .then((s) => {
        if (s.browserHomePage) {
          setHomePageUrl(s.browserHomePage);
        }
      })
      .catch(() => {});

    return () => {
      cleanup();
      void setVisible(false);
    };
  }, [initBrowser, setVisible]);

  // Keep address bar synchronized when active tab changes or navigates
  useEffect(() => {
    if (!activeTab) {
      setUrlInput('');
      return;
    }
    setUrlInput(activeTab.url === 'about:blank' ? '' : activeTab.url);
  }, [activeTab?.id, activeTab?.url]);

  const syncBounds = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    void setBounds({
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.max(0, Math.round(rect.width)),
      height: Math.max(0, Math.round(rect.height)),
    });
  }, [setBounds]);

  // Observe layout/resize changes so native WebContentsView aligns strictly with viewportRef
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    syncBounds();
    window.addEventListener('resize', syncBounds);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        syncBounds();
      });
      observer.observe(el);
    }

    return () => {
      window.removeEventListener('resize', syncBounds);
      observer?.disconnect();
    };
  }, [syncBounds]);

  // Keep native WebContentsView hidden when overlays, start page, or error/crash screens are active
  useEffect(() => {
    const shouldShowWebView = Boolean(
      activeSection === 'browser' &&
        !isAboutModalOpen &&
        activeDrawer === 'none' &&
        !menuOpen &&
        activeTab &&
        activeTab.url !== 'about:blank' &&
        !activeTab.error &&
        !activeTab.crashed
    );

    if (shouldShowWebView) {
      syncBounds();
    }
    void setVisible(shouldShowWebView);
  }, [
    activeSection,
    isAboutModalOpen,
    activeDrawer,
    menuOpen,
    activeTab?.id,
    activeTab?.url,
    activeTab?.error,
    activeTab?.crashed,
    setVisible,
    syncBounds,
  ]);

  const isCurrentBookmarked = Boolean(
    activeTab &&
      (activeTab.url.startsWith('http://') || activeTab.url.startsWith('https://')) &&
      bookmarks.some((bm) => bm.url === activeTab.url)
  );

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setMenuOpen(false);
    void navigate(activeTab.id, trimmed);
  };

  const handleStartSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    const trimmed = startSearchInput.trim();
    if (!trimmed) return;
    setMenuOpen(false);
    void navigate(activeTab.id, trimmed);
    setStartSearchInput('');
  };

  const handleOpenHome = () => {
    if (!activeTab) return;
    setMenuOpen(false);
    void navigate(activeTab.id, homePageUrl || 'https://archive.org');
  };

  const handleOpenPanel = (panel: 'bookmarks' | 'history') => {
    setMenuOpen(false);
    if (panel === 'bookmarks') {
      void refreshBookmarks();
    } else {
      void refreshHistory();
    }
    setActiveDrawer(panel);
  };

  const showStartPage = Boolean(activeTab && activeTab.url === 'about:blank' && !activeTab.error && !activeTab.crashed);
  const showErrorOrCrash = Boolean(activeTab && (activeTab.error || activeTab.crashed));

  return (
    <div className="flex flex-col h-full bg-background-dark dark:bg-[#0B1326] select-none">
      {/* Top Browser Tab Bar */}
      <div className="flex items-center gap-1 px-3 pt-2 bg-background-dark-secondary dark:bg-[#111C32] border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => void switchTab(tab.id)}
                className={`group flex items-center gap-2 px-3 py-2 rounded-t-lg text-xs font-medium cursor-pointer border-t border-l border-r max-w-[220px] min-w-[130px] shrink-0 transition-colors ${
                  isActive
                    ? 'bg-background-dark dark:bg-[#0B1326] text-text-dark-primary dark:text-[#F3F6FC] border-background-dark-border dark:border-[#1F2E4A]'
                    : 'bg-background-dark-elevated/40 dark:bg-[#16243A]/40 text-text-dark-muted border-transparent hover:text-text-dark-primary'
                }`}
              >
                {tab.isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 text-accent-primary animate-spin shrink-0" />
                ) : tab.favicon ? (
                  <img
                    src={tab.favicon}
                    alt=""
                    className="w-3.5 h-3.5 rounded-sm shrink-0 object-contain"
                  />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-accent-primary shrink-0" />
                )}
                <span className="truncate flex-1">{tab.title || 'New Tab'}</span>
                <button
                  type="button"
                  aria-label={`Close tab ${tab.title || 'New Tab'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void closeTab(tab.id);
                  }}
                  className="p-0.5 rounded hover:bg-background-dark-elevated dark:hover:bg-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="New tab"
          onClick={() => void createTab()}
          className="p-1.5 mb-1 rounded-lg hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary shrink-0"
          title="New Tab"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Browser Toolbar & Address Bar */}
      <div className="relative flex items-center gap-2 px-3 py-2 bg-background-dark-secondary/60 dark:bg-[#111C32]/60 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Go back"
            disabled={!activeTab?.canGoBack}
            onClick={() => activeTab && void goBack(activeTab.id)}
            className="p-1.5 rounded-lg hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary disabled:opacity-40 disabled:pointer-events-none"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Go forward"
            disabled={!activeTab?.canGoForward}
            onClick={() => activeTab && void goForward(activeTab.id)}
            className="p-1.5 rounded-lg hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary disabled:opacity-40 disabled:pointer-events-none"
            title="Forward"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          {activeTab?.isLoading ? (
            <button
              type="button"
              aria-label="Stop loading"
              onClick={() => activeTab && void stop(activeTab.id)}
              className="p-1.5 rounded-lg hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-amber-400 hover:text-amber-300"
              title="Stop Loading"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Reload page"
              onClick={() => activeTab && void reload(activeTab.id)}
              className="p-1.5 rounded-lg hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary"
              title="Reload"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Home page"
            onClick={handleOpenHome}
            className="p-1.5 rounded-lg hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary"
            title={`Home (${homePageUrl})`}
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleAddressSubmit} className="flex-1 flex items-center gap-2 min-w-0">
          <div className="relative flex-1 flex items-center">
            <Lock className="w-3.5 h-3.5 text-emerald-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              aria-label="Address or search bar"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Enter URL or search web..."
              className="w-full pl-8 pr-20 py-1.5 rounded-xl bg-background-dark-elevated dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] placeholder-text-dark-muted focus:outline-none focus:border-accent-primary/60"
            />
            {activeTab &&
              (activeTab.url.startsWith('http://') || activeTab.url.startsWith('https://')) && (
                <button
                  type="button"
                  aria-label={isCurrentBookmarked ? 'Remove bookmark' : 'Add bookmark'}
                  onClick={() => void toggleBookmarkForTab(activeTab)}
                  className="absolute right-2 p-1 rounded-md hover:bg-background-dark-secondary dark:hover:bg-[#111C32]"
                  title={isCurrentBookmarked ? 'Bookmarked' : 'Bookmark this page'}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      isCurrentBookmarked
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-text-dark-muted hover:text-amber-400'
                    }`}
                  />
                </button>
              )}
          </div>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-xl bg-accent-primary hover:bg-accent-primary/90 text-xs font-medium text-white shrink-0"
          >
            Go
          </button>
        </form>

        <div className="flex items-center gap-1 border-l border-background-dark-border dark:border-[#1F2E4A] pl-2">
          <button
            type="button"
            aria-label="Bookmarks"
            onClick={() => handleOpenPanel('bookmarks')}
            className={`p-1.5 rounded-lg transition-colors ${
              activeDrawer === 'bookmarks'
                ? 'bg-accent-primary/20 text-accent-primary'
                : 'hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary'
            }`}
            title="Bookmarks"
          >
            <Bookmark className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="History"
            onClick={() => handleOpenPanel('history')}
            className={`p-1.5 rounded-lg transition-colors ${
              activeDrawer === 'history'
                ? 'bg-accent-primary/20 text-accent-primary'
                : 'hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary'
            }`}
            title="History"
          >
            <HistoryIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Browser menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="p-1.5 rounded-lg hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary"
            title="Browser Menu"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>

        {/* Browser Menu Popover */}
        {menuOpen && (
          <div className="absolute right-3 top-11 z-40 w-56 rounded-xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] shadow-xl py-1.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void createTab();
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-primary dark:text-[#F3F6FC]"
            >
              New Tab
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                if (activeTab) void navigate(activeTab.id, 'about:blank');
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-primary dark:text-[#F3F6FC]"
            >
              Open Start Page
            </button>
            <button
              type="button"
              onClick={() => handleOpenPanel('bookmarks')}
              className="w-full px-3.5 py-2 text-left hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-primary dark:text-[#F3F6FC]"
            >
              Bookmarks ({bookmarks.length})
            </button>
            <button
              type="button"
              onClick={() => handleOpenPanel('history')}
              className="w-full px-3.5 py-2 text-left hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-primary dark:text-[#F3F6FC]"
            >
              Browsing History
            </button>
            <div className="my-1 border-t border-background-dark-border dark:border-[#1F2E4A]" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setActiveSection('library');
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-accent-primary"
            >
              View DownloadHub Library
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setActiveSection('settings');
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-background-dark-elevated dark:hover:bg-[#16243A] text-text-dark-muted hover:text-text-dark-primary"
            >
              Browser Settings
            </button>
          </div>
        )}
      </div>

      {/* Download Interception Feedback Banner */}
      {downloadNotice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2 text-xs border-b ${
            downloadNotice.status === 'error' || downloadNotice.status === 'unsupported'
              ? 'bg-red-500/10 border-red-500/30 text-red-300'
              : downloadNotice.status === 'duplicate'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-medium">{downloadNotice.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(downloadNotice.status === 'started' || downloadNotice.status === 'saved') && (
              <button
                type="button"
                onClick={() => {
                  dismissDownloadNotice();
                  setActiveSection('library');
                }}
                className="px-2.5 py-1 rounded bg-background-dark-elevated/80 dark:bg-[#16243A] text-text-dark-primary hover:underline"
              >
                Open Library
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss download notification"
              onClick={dismissDownloadNotice}
              className="p-1 rounded hover:bg-black/20"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Browser Viewport Container */}
      <div
        ref={viewportRef}
        data-testid="browser-viewport"
        className="relative flex-1 overflow-auto bg-background-dark dark:bg-[#0B1326]"
      >
        {/* Bookmarks Drawer Overlay */}
        {activeDrawer === 'bookmarks' && (
          <div className="absolute inset-0 z-30 overflow-y-auto bg-background-dark dark:bg-[#0B1326] p-6">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="flex items-center justify-between border-b border-background-dark-border dark:border-[#1F2E4A] pb-3">
                <div className="flex items-center gap-2">
                  <Bookmark className="w-5 h-5 text-accent-primary" />
                  <h2 className="text-lg font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                    Saved Bookmarks
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  className="px-3 py-1.5 rounded-lg bg-background-dark-elevated dark:bg-[#16243A] text-xs text-text-dark-primary"
                >
                  Close
                </button>
              </div>

              {bookmarks.length === 0 ? (
                <div className="p-8 rounded-2xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-center text-xs text-text-dark-muted">
                  No bookmarks saved yet. Open any web page and click the star icon in the address bar.
                </div>
              ) : (
                <div className="space-y-2">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A]"
                    >
                      <button
                        type="button"
                        onClick={() => activeTab && void navigate(activeTab.id, bm.url)}
                        className="flex-1 min-w-0 text-left group"
                      >
                        <p className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] group-hover:text-accent-primary truncate">
                          {bm.title}
                        </p>
                        <p className="text-[11px] font-mono text-text-dark-muted truncate">
                          {bm.url}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove bookmark ${bm.title}`}
                        onClick={() => void removeBookmark(bm.id)}
                        className="p-1.5 rounded-lg hover:bg-red-500/15 text-text-dark-muted hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Browsing History Drawer Overlay */}
        {activeDrawer === 'history' && (
          <div className="absolute inset-0 z-30 overflow-y-auto bg-background-dark dark:bg-[#0B1326] p-6">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="flex items-center justify-between border-b border-background-dark-border dark:border-[#1F2E4A] pb-3">
                <div className="flex items-center gap-2">
                  <HistoryIcon className="w-5 h-5 text-accent-primary" />
                  <h2 className="text-lg font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                    Browsing History
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void clearHistory()}
                      className="px-3 py-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 text-xs font-medium"
                    >
                      Clear History
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveDrawer('none')}
                    className="px-3 py-1.5 rounded-lg bg-background-dark-elevated dark:bg-[#16243A] text-xs text-text-dark-primary"
                  >
                    Close
                  </button>
                </div>
              </div>

              {history.length === 0 ? (
                <div className="p-8 rounded-2xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-center text-xs text-text-dark-muted">
                  No browsing history recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {history.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => activeTab && void navigate(activeTab.id, entry.url)}
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] hover:border-accent-primary/40 text-left"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate">
                          {entry.title}
                        </p>
                        <p className="text-[11px] font-mono text-text-dark-muted truncate">
                          {entry.url}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-text-dark-muted">
                          {entry.visitCount} visit{entry.visitCount === 1 ? '' : 's'}
                        </p>
                        <p className="text-[10px] text-text-dark-muted">
                          {new Date(entry.visitedAt).toLocaleString()}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Error / Crash Recovery Screen */}
        {activeDrawer === 'none' && showErrorOrCrash && activeTab && (
          <div className="flex flex-col items-center justify-center h-full p-8">
            <div className="max-w-md w-full rounded-2xl bg-background-dark-secondary dark:bg-[#111C32] border border-red-500/30 p-6 space-y-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                {activeTab.crashed ? 'Web Page Process Stopped' : 'Unable to Load Page'}
              </h2>
              <p className="text-xs text-text-dark-muted break-words">{activeTab.error}</p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void reload(activeTab.id)}
                  className="px-4 py-2 rounded-xl bg-accent-primary hover:bg-accent-primary/90 text-xs font-medium text-white"
                >
                  Reload Page
                </button>
                {activeTab.canGoBack && (
                  <button
                    type="button"
                    onClick={() => void goBack(activeTab.id)}
                    className="px-4 py-2 rounded-xl bg-background-dark-elevated dark:bg-[#16243A] text-xs font-medium text-text-dark-primary"
                  >
                    Go Back
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void navigate(activeTab.id, 'about:blank')}
                  className="px-4 py-2 rounded-xl bg-background-dark-elevated dark:bg-[#16243A] text-xs font-medium text-text-dark-muted hover:text-text-dark-primary"
                >
                  Start Page
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Start Page (about:blank) */}
        {activeDrawer === 'none' && showStartPage && (
          <div className="flex flex-col items-center justify-center p-8 min-h-full">
            <div className="w-full max-w-3xl space-y-8">
              <div className="text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-accent-primary/20 to-accent-secondary/20 border border-accent-primary/30 flex items-center justify-center mx-auto">
                  <Globe className="w-7 h-7 text-accent-primary" />
                </div>
                <h1 className="text-2xl font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                  DownloadHub Embedded Browser
                </h1>
                <p className="text-xs text-text-dark-muted max-w-md mx-auto">
                  Browse directly with isolated session storage. File downloads and magnet links
                  are automatically captured into DownloadHub.
                </p>
              </div>

              <form onSubmit={handleStartSearchSubmit} className="max-w-xl mx-auto">
                <div className="relative">
                  <Search className="w-4 h-4 text-text-dark-muted absolute left-4 top-3.5" />
                  <input
                    type="text"
                    aria-label="Start page search or URL"
                    value={startSearchInput}
                    onChange={(e) => setStartSearchInput(e.target.value)}
                    placeholder="Search the web or enter https:// address..."
                    className="w-full pl-11 pr-24 py-3 rounded-2xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-sm text-text-dark-primary dark:text-[#F3F6FC] placeholder-text-dark-muted focus:outline-none focus:border-accent-primary/50 shadow-sm"
                  />
                  <button
                    type="submit"
                    className="absolute right-2 top-2 px-4 py-1.5 rounded-xl bg-accent-primary hover:bg-accent-primary/90 text-xs font-medium text-white"
                  >
                    Open
                  </button>
                </div>
              </form>

              {bookmarks.length > 0 && (
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-text-dark-muted mb-3">
                    Bookmarks
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {bookmarks.slice(0, 6).map((bm) => (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => activeTab && void navigate(activeTab.id, bm.url)}
                        className="p-3 rounded-xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] hover:border-accent-primary/40 text-left transition-all group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-text-dark-primary dark:text-[#F3F6FC] group-hover:text-accent-primary truncate">
                            {bm.title}
                          </span>
                          <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0 ml-2" />
                        </div>
                        <p className="text-[11px] font-mono text-text-dark-muted mt-1 truncate">
                          {bm.url}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-text-dark-muted mb-3">
                  Quick Access Sites
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {QUICK_LINKS.map((link) => (
                    <button
                      key={link.name}
                      type="button"
                      onClick={() => activeTab && void navigate(activeTab.id, link.url)}
                      className="p-4 rounded-xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] hover:border-accent-primary/40 text-left transition-all group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-text-dark-primary dark:text-[#F3F6FC] group-hover:text-accent-primary">
                          {link.name}
                        </span>
                        <ExternalLink className="w-3 h-3 text-text-dark-muted group-hover:text-accent-primary" />
                      </div>
                      <p className="text-[11px] text-text-dark-muted mt-1">{link.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-accent-secondary/5 border border-accent-secondary/20 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-accent-secondary shrink-0 mt-0.5" />
                <div className="text-xs text-text-dark-muted">
                  <strong className="text-text-dark-primary dark:text-[#F3F6FC]">
                    Download Capture Active:
                  </strong>{' '}
                  Isolated Electron WebContentsView session with sandboxed rendering. Direct file
                  downloads and magnet links are routed straight into aria2.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Fallback notice under live WebContentsView */}
        {activeDrawer === 'none' && !showStartPage && !showErrorOrCrash && activeTab && (
          <div className="flex items-center justify-center h-full text-xs text-text-dark-muted">
            {activeTab.isLoading ? `Loading ${activeTab.url}...` : `Active page: ${activeTab.url}`}
          </div>
        )}
      </div>
    </div>
  );
};
