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
  Unlock,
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
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { SiteIcon } from '../../components/ui/SiteIcon';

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
  const [drawerFilter, setDrawerFilter] = useState('');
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

  useEffect(() => {
    if (!activeTab) {
      setUrlInput('');
      return;
    }
    setUrlInput(activeTab.url === 'about:blank' ? '' : activeTab.url);
  }, [activeTab?.id, activeTab?.url]);

  useEffect(() => {
    if (!menuOpen && activeDrawer === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        else if (activeDrawer !== 'none') setActiveDrawer('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, activeDrawer, setActiveDrawer]);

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

  const isHttpsPage = Boolean(activeTab?.url.startsWith('https://'));

  const filteredBookmarks = useMemo(() => {
    const q = drawerFilter.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (bm) => bm.title.toLowerCase().includes(q) || bm.url.toLowerCase().includes(q)
    );
  }, [bookmarks, drawerFilter]);

  const filteredHistory = useMemo(() => {
    const q = drawerFilter.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) => h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q)
    );
  }, [history, drawerFilter]);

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
    setDrawerFilter('');
    if (panel === 'bookmarks') {
      void refreshBookmarks();
    } else {
      void refreshHistory();
    }
    setActiveDrawer(panel);
  };

  const showStartPage = Boolean(
    activeTab && activeTab.url === 'about:blank' && !activeTab.error && !activeTab.crashed
  );
  const showErrorOrCrash = Boolean(activeTab && (activeTab.error || activeTab.crashed));

  return (
    <div className="flex flex-col h-full bg-surface select-none">
      {/* Top Browser Tab Bar */}
      <div className="flex items-center gap-1.5 px-3 pt-2 bg-surface-secondary border-b border-surface-border shrink-0">
        <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => void switchTab(tab.id)}
                className={`group flex items-center gap-2 px-3 py-2 rounded-t-lg text-xs font-medium cursor-pointer border-t border-l border-r max-w-[230px] min-w-[130px] shrink-0 transition-colors ${
                  isActive
                    ? 'bg-surface text-content-primary border-surface-border shadow-sm'
                    : 'bg-surface-card/45 text-content-muted border-transparent hover:text-content-primary hover:bg-surface-hover/50'
                }`}
              >
                {tab.isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 text-accent-primary animate-spin shrink-0" />
                ) : <SiteIcon source={tab.favicon} />}
                <span className="truncate flex-1">{tab.title || 'New Tab'}</span>
                <button
                  type="button"
                  aria-label={`Close tab ${tab.title || 'New Tab'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void closeTab(tab.id);
                  }}
                  className="p-0.5 rounded hover:bg-surface-hover text-content-muted hover:text-content-primary transition-colors"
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
          className="p-1.5 mb-1 rounded-lg hover:bg-surface-hover text-content-muted hover:text-content-primary shrink-0 transition-colors dh-focus-ring"
          title="New Tab"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Browser Toolbar & Address Bar */}
      <div className="relative flex items-center gap-2 px-3 py-2 bg-surface-secondary/75 border-b border-surface-border shrink-0">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Go back"
            disabled={!activeTab?.canGoBack}
            onClick={() => activeTab && void goBack(activeTab.id)}
            className="p-1.5 rounded-lg hover:bg-surface-hover text-content-muted hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors dh-focus-ring"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Go forward"
            disabled={!activeTab?.canGoForward}
            onClick={() => activeTab && void goForward(activeTab.id)}
            className="p-1.5 rounded-lg hover:bg-surface-hover text-content-muted hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors dh-focus-ring"
            title="Forward"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          {activeTab?.isLoading ? (
            <button
              type="button"
              aria-label="Stop loading"
              onClick={() => activeTab && void stop(activeTab.id)}
              className="p-1.5 rounded-lg hover:bg-surface-hover text-status-warning transition-colors dh-focus-ring"
              title="Stop Loading"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Reload page"
              onClick={() => activeTab && void reload(activeTab.id)}
              className="p-1.5 rounded-lg hover:bg-surface-hover text-content-muted hover:text-content-primary transition-colors dh-focus-ring"
              title="Reload"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Home page"
            onClick={handleOpenHome}
            className="p-1.5 rounded-lg hover:bg-surface-hover text-content-muted hover:text-content-primary transition-colors dh-focus-ring"
            title={`Home (${homePageUrl})`}
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleAddressSubmit} className="flex-1 flex items-center gap-2 min-w-0">
          <div className="relative flex-1 flex items-center">
            {activeTab?.url.startsWith('http://') ? (
              <Unlock className="w-3.5 h-3.5 text-status-warning absolute left-3 pointer-events-none" />
            ) : (
              <Lock
                className={`w-3.5 h-3.5 absolute left-3 pointer-events-none ${
                  isHttpsPage ? 'text-accent-secondary' : 'text-content-muted'
                }`}
              />
            )}
            <input
              type="text"
              aria-label="Address or search bar"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Enter URL or search web..."
              className="w-full pl-8 pr-10 py-1.5 rounded-xl bg-surface-card border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary transition-colors"
            />
            {activeTab &&
              (activeTab.url.startsWith('http://') || activeTab.url.startsWith('https://')) && (
                <button
                  type="button"
                  aria-label={isCurrentBookmarked ? 'Remove bookmark' : 'Add bookmark'}
                  onClick={() => void toggleBookmarkForTab(activeTab)}
                  className="absolute right-2 p-1 rounded-md hover:bg-surface-hover transition-colors"
                  title={isCurrentBookmarked ? 'Bookmarked' : 'Bookmark this page'}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      isCurrentBookmarked
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-content-muted hover:text-amber-400'
                    }`}
                  />
                </button>
              )}
          </div>
          <Button type="submit" variant="primary" size="sm" className="rounded-xl shrink-0">
            Go
          </Button>
        </form>

        <div className="flex items-center gap-1 border-l border-surface-border pl-2">
          <button
            type="button"
            aria-label="Bookmarks"
            onClick={() => handleOpenPanel('bookmarks')}
            className={`p-1.5 rounded-lg transition-colors dh-focus-ring ${
              activeDrawer === 'bookmarks'
                ? 'bg-accent-primary/20 text-accent-primary'
                : 'hover:bg-surface-hover text-content-muted hover:text-content-primary'
            }`}
            title="Bookmarks"
          >
            <Bookmark className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="History"
            onClick={() => handleOpenPanel('history')}
            className={`p-1.5 rounded-lg transition-colors dh-focus-ring ${
              activeDrawer === 'history'
                ? 'bg-accent-primary/20 text-accent-primary'
                : 'hover:bg-surface-hover text-content-muted hover:text-content-primary'
            }`}
            title="History"
          >
            <HistoryIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Browser menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="p-1.5 rounded-lg hover:bg-surface-hover text-content-muted hover:text-content-primary transition-colors dh-focus-ring"
            title="Browser Menu"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>

        {/* Browser Menu Popover */}
        {menuOpen && (
          <div className="absolute right-3 top-11 z-40 w-56 rounded-xl bg-surface-card border border-surface-border shadow-elevated py-1.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void createTab();
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-hover text-content-primary transition-colors"
            >
              New Tab
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                if (activeTab) void navigate(activeTab.id, 'about:blank');
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-hover text-content-primary transition-colors"
            >
              Open Start Page
            </button>
            <button
              type="button"
              onClick={() => handleOpenPanel('bookmarks')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-hover text-content-primary transition-colors"
            >
              Bookmarks ({bookmarks.length})
            </button>
            <button
              type="button"
              onClick={() => handleOpenPanel('history')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-hover text-content-primary transition-colors"
            >
              Browsing History
            </button>
            <div className="my-1 border-t border-surface-border" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setActiveSection('library');
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-hover text-accent-primary font-medium transition-colors"
            >
              View DownloadHub Library
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setActiveSection('settings');
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-hover text-content-muted hover:text-content-primary transition-colors"
            >
              Browser Settings
            </button>
          </div>
        )}
      </div>

      {/* Download Interception Feedback Banner */}
      {downloadNotice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2 text-xs border-b shrink-0 ${
            downloadNotice.status === 'error' || downloadNotice.status === 'unsupported'
              ? 'bg-status-danger/12 border-status-danger/35 text-status-danger'
              : downloadNotice.status === 'duplicate'
              ? 'bg-status-warning/12 border-status-warning/35 text-status-warning'
              : 'bg-accent-secondary/12 border-accent-secondary/35 text-accent-secondary'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-medium">{downloadNotice.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(downloadNotice.status === 'started' || downloadNotice.status === 'saved') && (
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  dismissDownloadNotice();
                  setActiveSection('library');
                }}
              >
                Open Library
              </Button>
            )}
            <button
              type="button"
              aria-label="Dismiss download notification"
              onClick={dismissDownloadNotice}
              className="p-1 rounded hover:bg-surface-hover"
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
        className="relative flex-1 overflow-auto bg-surface"
      >
        {/* Bookmarks Drawer Overlay */}
        {activeDrawer === 'bookmarks' && (
          <div className="absolute inset-0 z-30 overflow-y-auto bg-surface p-6">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
                <div className="flex items-center gap-2">
                  <Bookmark className="w-5 h-5 text-accent-primary" />
                  <h2 className="text-lg font-bold text-content-primary">Saved Bookmarks</h2>
                </div>
                <div className="flex items-center gap-2">
                  {bookmarks.length > 0 && (
                    <input
                      type="text"
                      value={drawerFilter}
                      onChange={(e) => setDrawerFilter(e.target.value)}
                      placeholder="Filter bookmarks..."
                      aria-label="Filter bookmarks"
                      className="px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
                    />
                  )}
                  <Button variant="secondary" size="sm" onClick={() => setActiveDrawer('none')}>
                    Close
                  </Button>
                </div>
              </div>

              {filteredBookmarks.length === 0 ? (
                <Card variant="secondary">
                  <EmptyState
                    icon={<Bookmark size={20} />}
                    title={bookmarks.length === 0 ? 'No bookmarks saved yet' : 'No matching bookmarks'}
                    description={
                      bookmarks.length === 0
                        ? 'Open any web page and click the star icon in the address bar.'
                        : 'Try clearing your filter query.'
                    }
                  />
                </Card>
              ) : (
                <div className="space-y-2">
                  {filteredBookmarks.map((bm) => (
                    <Card
                      key={bm.id}
                      variant="secondary"
                      interactive
                      className="flex items-center justify-between gap-3 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => activeTab && void navigate(activeTab.id, bm.url)}
                        className="flex-1 min-w-0 text-left group"
                      >
                        <p className="text-xs font-semibold text-content-primary group-hover:text-accent-primary truncate">
                          {bm.title}
                        </p>
                        <p className="text-[11px] font-mono text-content-muted truncate">
                          {bm.url}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove bookmark ${bm.title}`}
                        onClick={() => void removeBookmark(bm.id)}
                        className="p-1.5 rounded-lg hover:bg-status-danger/15 text-content-muted hover:text-status-danger transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Browsing History Drawer Overlay */}
        {activeDrawer === 'history' && (
          <div className="absolute inset-0 z-30 overflow-y-auto bg-surface p-6">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
                <div className="flex items-center gap-2">
                  <HistoryIcon className="w-5 h-5 text-accent-primary" />
                  <h2 className="text-lg font-bold text-content-primary">Browsing History</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {history.length > 0 && (
                    <input
                      type="text"
                      value={drawerFilter}
                      onChange={(e) => setDrawerFilter(e.target.value)}
                      placeholder="Filter history..."
                      aria-label="Filter history"
                      className="px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
                    />
                  )}
                  {history.length > 0 && (
                    <Button variant="danger" size="sm" onClick={() => void clearHistory()}>
                      Clear History
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => setActiveDrawer('none')}>
                    Close
                  </Button>
                </div>
              </div>

              {filteredHistory.length === 0 ? (
                <Card variant="secondary">
                  <EmptyState
                    icon={<HistoryIcon size={20} />}
                    title={history.length === 0 ? 'No browsing history recorded yet' : 'No matching history entries'}
                    description={
                      history.length === 0
                        ? 'Pages you visit in the isolated browser will appear here.'
                        : 'Try clearing your filter query.'
                    }
                  />
                </Card>
              ) : (
                <div className="space-y-2">
                  {filteredHistory.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => activeTab && void navigate(activeTab.id, entry.url)}
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-secondary border border-surface-border hover:border-accent-primary/45 hover:bg-surface-hover/40 text-left transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-content-primary truncate">
                          {entry.title}
                        </p>
                        <p className="text-[11px] font-mono text-content-muted truncate">
                          {entry.url}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-content-muted">
                          {entry.visitCount} visit{entry.visitCount === 1 ? '' : 's'}
                        </p>
                        <p className="text-[10px] text-content-muted">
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
            <Card variant="secondary" className="max-w-md w-full border-status-danger/35 p-6 space-y-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-status-danger/15 text-status-danger flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-content-primary">
                {activeTab.crashed ? 'Web Page Process Stopped' : 'Unable to Load Page'}
              </h2>
              <p className="text-xs text-content-muted break-words">{activeTab.error}</p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <Button variant="primary" size="md" onClick={() => void reload(activeTab.id)}>
                  Reload Page
                </Button>
                {activeTab.canGoBack && (
                  <Button variant="secondary" size="md" onClick={() => void goBack(activeTab.id)}>
                    Go Back
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => void navigate(activeTab.id, 'about:blank')}
                >
                  Start Page
                </Button>
              </div>
            </Card>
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
                <h1 className="text-2xl font-bold text-content-primary">
                  DownloadHub Embedded Browser
                </h1>
                <p className="text-xs text-content-muted max-w-md mx-auto leading-relaxed">
                  Browse directly with isolated session storage. File downloads and magnet links
                  are automatically captured into DownloadHub.
                </p>
              </div>

              <form onSubmit={handleStartSearchSubmit} className="max-w-xl mx-auto">
                <div className="relative">
                  <Search className="w-4 h-4 text-content-muted absolute left-4 top-3.5" />
                  <input
                    type="text"
                    aria-label="Start page search or URL"
                    value={startSearchInput}
                    onChange={(e) => setStartSearchInput(e.target.value)}
                    placeholder="Search the web or enter https:// address..."
                    className="w-full pl-11 pr-24 py-3 rounded-2xl bg-surface-card border border-surface-border text-sm text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary shadow-card"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="absolute right-2 top-2 rounded-xl px-4"
                  >
                    Open
                  </Button>
                </div>
              </form>

              {bookmarks.length > 0 && (
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-content-muted mb-3">
                    Bookmarks
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {bookmarks.slice(0, 6).map((bm) => (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => activeTab && void navigate(activeTab.id, bm.url)}
                        className="p-3 rounded-xl bg-surface-card border border-surface-border hover:border-accent-primary/45 text-left transition-all group shadow-card"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-content-primary group-hover:text-accent-primary truncate">
                            {bm.title}
                          </span>
                          <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0 ml-2" />
                        </div>
                        <p className="text-[11px] font-mono text-content-muted mt-1 truncate">
                          {bm.url}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-content-muted mb-3">
                  Quick Access Sites
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {QUICK_LINKS.map((link) => (
                    <button
                      key={link.name}
                      type="button"
                      onClick={() => activeTab && void navigate(activeTab.id, link.url)}
                      className="p-4 rounded-xl bg-surface-card border border-surface-border hover:border-accent-primary/45 text-left transition-all group shadow-card"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-content-primary group-hover:text-accent-primary">
                          {link.name}
                        </span>
                        <ExternalLink className="w-3 h-3 text-content-muted group-hover:text-accent-primary" />
                      </div>
                      <p className="text-[11px] text-content-muted mt-1">{link.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-accent-secondary/8 border border-accent-secondary/25 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-accent-secondary shrink-0 mt-0.5" />
                <div className="text-xs text-content-muted leading-relaxed">
                  <strong className="text-content-primary">Download Capture Active:</strong> Isolated
                  Electron WebContentsView session with sandboxed rendering. Direct file downloads
                  and magnet links are routed straight into aria2.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Fallback notice under live WebContentsView */}
        {activeDrawer === 'none' && !showStartPage && !showErrorOrCrash && activeTab && (
          <div className="flex items-center justify-center h-full text-xs text-content-muted">
            {activeTab.isLoading ? `Loading ${activeTab.url}...` : `Active page: ${activeTab.url}`}
          </div>
        )}
      </div>
    </div>
  );
};
