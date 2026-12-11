import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BrowserPage } from '../src/pages/Browser';
import { SettingsPage } from '../src/pages/Settings';
import { useBrowserStore } from '../src/store/useBrowserStore';
import { useNavStore } from '../src/store/useNavStore';
import type { BrowserBookmark, BrowserHistoryEntry, BrowserStateSnapshot } from '../electron/types/ipc';

describe('Phase 03C - BrowserPage UI & Settings Integration', () => {
  beforeEach(() => {
    useNavStore.setState({
      activeSection: 'browser',
      isAboutModalOpen: false,
      isSidebarCollapsed: false,
    });
    useBrowserStore.setState({
      tabs: [
        {
          id: 'tab-1',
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
      activeTabId: 'tab-1',
      visible: false,
      bookmarks: [],
      history: [],
      downloadNotice: null,
      activeDrawer: 'none',
      isInitialized: false,
    });
  });

  it('renders Start Page, submits address bar & quick links, and hides WebContentsView on AboutModal', async () => {
    const navigateSpy = vi.fn(
      async (tabId: string, urlOrQuery: string): Promise<BrowserStateSnapshot> => ({
        tabs: [
          {
            id: tabId,
            title: urlOrQuery,
            url: urlOrQuery.startsWith('http')
              ? urlOrQuery
              : `https://duckduckgo.com/?q=${encodeURIComponent(urlOrQuery)}`,
            favicon: '',
            isLoading: false,
            canGoBack: true,
            canGoForward: false,
            error: null,
            crashed: false,
          },
        ],
        activeTabId: tabId,
        visible: true,
      })
    );
    const setVisibleSpy = vi.fn(async () => {});

    window.electronAPI!.getBrowserState = async () => ({
      tabs: useBrowserStore.getState().tabs,
      activeTabId: 'tab-1',
      visible: false,
    });
    window.electronAPI!.navigateBrowser = navigateSpy;
    window.electronAPI!.setBrowserVisible = setVisibleSpy;

    render(<BrowserPage />);

    expect(await screen.findByText('DownloadHub Embedded Browser')).toBeInTheDocument();
    expect(screen.getByText('Internet Archive')).toBeInTheDocument();

    // About:blank Start Page keeps native WebContentsView hidden
    expect(setVisibleSpy).toHaveBeenCalledWith(false);

    // Navigate using address bar
    const addressInput = screen.getByLabelText('Address or search bar');
    fireEvent.change(addressInput, { target: { value: 'https://archive.org' } });
    fireEvent.submit(addressInput.closest('form')!);

    await waitFor(() => {
      expect(navigateSpy).toHaveBeenCalledWith('tab-1', 'https://archive.org');
    });

    // Once navigated to https:// URL, native view becomes visible
    await waitFor(() => {
      expect(setVisibleSpy).toHaveBeenCalledWith(true);
    });

    // Opening About Modal must immediately hide WebContentsView
    useNavStore.setState({ isAboutModalOpen: true });
    await waitFor(() => {
      expect(setVisibleSpy).toHaveBeenLastCalledWith(false);
    });
  });

  it('toggles bookmarks, displays History/Bookmarks drawers, and clears history', async () => {
    const bookmarks: BrowserBookmark[] = [
      {
        id: 'bm-1',
        url: 'https://github.com',
        title: 'GitHub',
        favicon: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    const history: BrowserHistoryEntry[] = [
      {
        id: 'hist-1',
        url: 'https://archive.org',
        title: 'Internet Archive',
        favicon: '',
        visitCount: 3,
        visitedAt: new Date().toISOString(),
      },
    ];

    window.electronAPI!.getBrowserState = async () => ({
      tabs: [
        {
          id: 'tab-1',
          title: 'Archive',
          url: 'https://archive.org',
          favicon: '',
          isLoading: false,
          canGoBack: true,
          canGoForward: false,
          error: null,
          crashed: false,
        },
      ],
      activeTabId: 'tab-1',
      visible: true,
    });
    window.electronAPI!.listBrowserBookmarks = async () => bookmarks;
    window.electronAPI!.listBrowserHistory = async () => history;
    const addBookmarkSpy = vi.fn(async (input) => ({
      id: 'bm-2',
      url: input.url,
      title: input.title,
      favicon: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
    const clearHistorySpy = vi.fn(async () => 1);
    const setVisibleSpy = vi.fn(async () => {});

    window.electronAPI!.addBrowserBookmark = addBookmarkSpy;
    window.electronAPI!.clearBrowserHistory = clearHistorySpy;
    window.electronAPI!.setBrowserVisible = setVisibleSpy;

    render(<BrowserPage />);

    // Click star to bookmark active https:// page
    const starButton = await screen.findByLabelText('Add bookmark');
    fireEvent.click(starButton);
    await waitFor(() => {
      expect(addBookmarkSpy).toHaveBeenCalledWith({
        url: 'https://archive.org',
        title: 'Archive',
        favicon: '',
      });
    });

    // Open Bookmarks panel -> hides WebContentsView
    fireEvent.click(screen.getByLabelText('Bookmarks'));
    expect(await screen.findByText('Saved Bookmarks')).toBeInTheDocument();
    expect(screen.getByText('GitHub')).toBeInTheDocument();
    await waitFor(() => {
      expect(setVisibleSpy).toHaveBeenLastCalledWith(false);
    });

    // Open History panel & Clear History
    fireEvent.click(screen.getByLabelText('History'));
    expect(await screen.findByText('Browsing History')).toBeInTheDocument();
    expect(screen.getByText('Internet Archive')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Clear History'));
    await waitFor(() => {
      expect(clearHistorySpy).toHaveBeenCalled();
    });
  });

  it('renders error and crash recovery UI and allows reload', async () => {
    const reloadSpy = vi.fn(async (tabId: string): Promise<BrowserStateSnapshot> => ({
      tabs: [
        {
          id: tabId,
          title: 'Recovered',
          url: 'https://example.com',
          favicon: '',
          isLoading: false,
          canGoBack: false,
          canGoForward: false,
          error: null,
          crashed: false,
        },
      ],
      activeTabId: tabId,
      visible: true,
    }));

    window.electronAPI!.getBrowserState = async () => ({
      tabs: [
        {
          id: 'tab-crash',
          title: 'Broken Tab',
          url: 'https://example.com',
          favicon: '',
          isLoading: false,
          canGoBack: true,
          canGoForward: false,
          error: 'Web page process stopped unexpectedly (crashed).',
          crashed: true,
        },
      ],
      activeTabId: 'tab-crash',
      visible: false,
    });
    window.electronAPI!.browserReload = reloadSpy;

    render(<BrowserPage />);

    expect(await screen.findByText('Web Page Process Stopped')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Reload Page'));

    await waitFor(() => {
      expect(reloadSpy).toHaveBeenCalledWith('tab-crash');
    });
  });

  it('persists browser settings (home page and search engine) from SettingsPage', async () => {
    const saveSettingsSpy = vi.fn(async () => true);
    window.electronAPI!.getSettings = async () => ({
      theme: 'dark',
      language: 'en',
      downloadDir: '/home/test/Downloads',
      maxConcurrentDownloads: 3,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
      aria2BinaryPath: '',
      browserHomePage: 'https://archive.org',
      browserSearchEngine: 'duckduckgo',
    });
    window.electronAPI!.saveSettings = saveSettingsSpy;

    render(<SettingsPage />);

    fireEvent.click(screen.getByText('Built-in Browser'));

    const homeInput = await screen.findByLabelText('Home Page');
    const engineSelect = screen.getByLabelText('Default Search Engine');

    fireEvent.change(homeInput, { target: { value: 'https://github.com' } });
    fireEvent.change(engineSelect, { target: { value: 'brave' } });
    fireEvent.click(screen.getByText('Save Changes'));

    await waitFor(() => {
      expect(saveSettingsSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          browserHomePage: 'https://github.com',
          browserSearchEngine: 'brave',
        })
      );
    });
  });
});
