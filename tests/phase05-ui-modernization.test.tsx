import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import App from '../src/app/App';
import { NewDownloadPage } from '../src/pages/NewDownload';
import { LibraryPage } from '../src/pages/Library';
import { buildStorageSplit, buildCompletedWeek } from '../src/utils/dashboard';
import { Modal } from '../src/components/ui/Modal';
import { SiteIcon } from '../src/components/ui/SiteIcon';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { DashboardPage } from '../src/pages/Dashboard';
import { TorrentsPage } from '../src/pages/Torrents';
import { SchedulerPage } from '../src/pages/Scheduler';
import { BrowserPage } from '../src/pages/Browser';
import { SettingsPage } from '../src/pages/Settings';
import { useThemeStore } from '../src/store/useThemeStore';
import { useAppStatusStore } from '../src/store/useAppStatusStore';
import { useDownloadsStore } from '../src/store/useDownloadsStore';
import { useSchedulerStore } from '../src/store/useSchedulerStore';
import { useBrowserStore } from '../src/store/useBrowserStore';
import { useNavStore } from '../src/store/useNavStore';
import { useToastStore } from '../src/store/useToastStore';
import type { DownloadLifecycleEvent, DownloadRecord } from '../electron/types/ipc';

function makeDownload(overrides: Partial<DownloadRecord> = {}): DownloadRecord {
  const now = new Date().toISOString();
  const fileName = overrides.fileName ?? overrides.name ?? 'archive.zip';
  const category = overrides.categoryId ?? overrides.category ?? 'archives';
  return {
    id: 'dl-p5-1',
    gid: 'gid-p5-1',
    url: `https://example.com/${fileName}`,
    name: fileName,
    fileName,
    destination: '/home/test/Downloads',
    filePath: `/home/test/Downloads/${fileName}`,
    category,
    categoryId: category,
    status: 'active',
    totalSizeBytes: 10_000,
    totalLength: 10_000,
    downloadedSizeBytes: 5_000,
    completedLength: 5_000,
    speedBytesPerSec: 2048,
    downloadSpeed: 2048,
    uploadSpeed: 0,
    etaSeconds: 5,
    progressPercent: 50,
    maxConnections: 5,
    maxSpeedLimitKbps: 0,
    maxRetries: 3,
    errorCode: null,
    errorMessage: null,
    queuePosition: null,
    priority: 0,
    createdAt: now,
    startedAt: now,
    completedAt: null,
    updatedAt: now,
    ...overrides,
  };
}

describe('Phase 05 - Reference-Based UI/UX Redesign Verification', () => {
  beforeEach(() => {
    localStorage.clear();
    useToastStore.setState({ toasts: [] });
    useNavStore.setState({
      activeSection: 'dashboard',
      isSidebarCollapsed: false,
      isAboutModalOpen: false,
      globalSearchQuery: '',
    });
    useThemeStore.setState({ mode: 'dark', effectiveTheme: 'dark' });
    useDownloadsStore.setState({
      downloads: [],
      activeDownloads: [],
      queuedDownloads: [],
      completedDownloads: [],
      failedDownloads: [],
      torrentDownloads: [],
      initialized: true,
      isLoading: false,
      error: null,
    });
    useSchedulerStore.setState({ schedules: [], isLoading: false, error: null });
    useAppStatusStore.setState({
      activeDownloadsCount: 0,
      completedDownloadsCount: 0,
      queuedDownloadsCount: 0,
      failedDownloadsCount: 0,
      totalDownloadedBytes: 0,
      currentDownloadSpeedBytes: 0,
      currentUploadSpeedBytes: 0,
      speedHistory: [],
      maxConcurrentDownloads: 3,
      profile: null,
      storageInfo: {
        downloadDir: '/home/test/Downloads',
        freeSpaceBytes: 150 * 1024 * 1024 * 1024,
        totalSpaceBytes: 500 * 1024 * 1024 * 1024,
      },
    });
  });

  it('switches document light and dark theme classes cleanly from SettingsPage and Layout toggle', () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByText('Light Theme'));
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('light');

    fireEvent.click(screen.getByText('Dark Theme'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('light')).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('dark');

    // Storage & DB tab surfaces real storage path and capacity
    fireEvent.click(screen.getByRole('button', { name: /Storage & DB/i }));
    expect(screen.getByText('/home/test/Downloads')).toBeInTheDocument();
  });

  it('renders reference-style Dashboard KPIs, Storage Split donut, Bandwidth chart, and activity filter pills', () => {
    const activeDl = makeDownload({
      id: 'dl-act',
      fileName: 'ubuntu.iso',
      category: 'software',
      categoryId: 'software',
      status: 'active',
    });
    const completedDl = makeDownload({
      id: 'dl-done',
      fileName: 'lecture.mp4',
      category: 'videos',
      categoryId: 'videos',
      status: 'completed',
      progressPercent: 100,
    });

    useDownloadsStore.setState({
      downloads: [activeDl, completedDl],
      activeDownloads: [activeDl],
      completedDownloads: [completedDl],
    });
    useAppStatusStore.setState({
      activeDownloadsCount: 1,
      completedDownloadsCount: 1,
      currentDownloadSpeedBytes: 2048,
      speedHistory: [
        { dl: 1024, ul: 0, timestamp: 1 },
        { dl: 2048, ul: 0, timestamp: 2 },
      ],
    });

    render(<DashboardPage />);

    expect(screen.getByText('DownloadHub Overview')).toBeInTheDocument();
    expect(screen.getByText('Live Speed')).toBeInTheDocument();
    expect(screen.getByText('1 Running')).toBeInTheDocument();
    expect(screen.getByText('Storage Split')).toBeInTheDocument();
    expect(screen.getByLabelText('Storage breakdown donut chart')).toBeInTheDocument();
    expect(screen.getByLabelText('7-day downloaded volume chart')).toBeInTheDocument();
    expect(screen.getByText('Recent Download Tasks')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Done \(1\)/i }));
    expect(screen.getByText('lecture.mp4')).toBeInTheDocument();
    expect(screen.queryByText('ubuntu.iso')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Active \(1\)/i }));
    expect(screen.getByText('ubuntu.iso')).toBeInTheDocument();
    expect(screen.queryByText('lecture.mp4')).not.toBeInTheDocument();
  });

  it('toggles theme from top workspace bar and displays/dismisses toast notifications', async () => {
    let listener: ((event: DownloadLifecycleEvent) => void) | null = null;
    const origOnDownloadEvent = window.electronAPI!.onDownloadEvent;
    window.electronAPI!.onDownloadEvent = (cb) => {
      listener = cb;
      return () => {
        listener = null;
      };
    };

    render(<App />);
    expect(listener).not.toBeNull();

    // Header theme toggle
    const themeToggleBtn = screen.getByLabelText('Toggle dark and light mode');
    fireEvent.click(themeToggleBtn);
    expect(useThemeStore.getState().effectiveTheme).toBe('light');

    listener!({
      type: 'completed',
      download: makeDownload({ id: 'dl-toast', fileName: 'release-v2.tar.gz', status: 'completed' }),
    });

    expect(await screen.findByText('Download Complete')).toBeInTheDocument();
    expect(screen.getByText('release-v2.tar.gz')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Dismiss notification'));
    await waitFor(() => {
      expect(screen.queryByText('Download Complete')).not.toBeInTheDocument();
    });

    window.electronAPI!.onDownloadEvent = origOnDownloadEvent;
  });

  it('renders Torrents swarm telemetry & status filters and Scheduler quick presets', () => {
    const torrent = makeDownload({
      id: 'tor-p5',
      fileName: 'debian.iso',
      sourceType: 'torrent',
      status: 'active',
      peersCount: 9,
      seedersCount: 4,
      downloadSpeed: 4096,
      uploadSpeed: 1024,
    });
    useDownloadsStore.setState({
      downloads: [torrent],
      torrentDownloads: [torrent],
      activeDownloads: [torrent],
    });

    render(<TorrentsPage />);
    expect(screen.getByText('Active: 1')).toBeInTheDocument();
    expect(screen.getByText('Peers: 9')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    expect(screen.getByText('No torrents match this status')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show All Torrents' }));
    expect(screen.getByText('debian.iso')).toBeInTheDocument();

    render(<SchedulerPage />);
    const dateInput = screen.getByLabelText('Scheduled Date') as HTMLInputElement;
    const timeInput = screen.getByLabelText('Scheduled Time') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Tomorrow 09:00' }));
    expect(timeInput.value).toBe('09:00');
    expect(dateInput.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('supports filtering bookmarks and Escape closing in BrowserPage drawers', async () => {
    useNavStore.setState({ activeSection: 'browser' });
    useBrowserStore.setState({
      tabs: [
        {
          id: 'tab-b1',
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
      activeTabId: 'tab-b1',
      bookmarks: [],
      history: [],
      activeDrawer: 'none',
    });

    const origListBookmarks = window.electronAPI!.listBrowserBookmarks;
    window.electronAPI!.listBrowserBookmarks = vi.fn(async () => [
      {
        id: 'bm-1',
        title: 'Internet Archive',
        url: 'https://archive.org',
        favicon: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'bm-2',
        title: 'GitHub',
        url: 'https://github.com',
        favicon: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);

    render(<BrowserPage />);
    fireEvent.click(screen.getByLabelText('Bookmarks'));
    expect(await screen.findByText('Saved Bookmarks')).toBeInTheDocument();

    const filterInput = screen.getByLabelText('Filter bookmarks');
    fireEvent.change(filterInput, { target: { value: 'GitHub' } });
    expect(screen.queryByText('Internet Archive')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText('Saved Bookmarks')).not.toBeInTheDocument();
    });

    window.electronAPI!.listBrowserBookmarks = origListBookmarks;
  });

  it('creates a persistent schedule from the populated New Download form without losing options', async () => {
    const create = vi.spyOn(useSchedulerStore.getState(), 'createSchedule').mockResolvedValue({ id: 'scheduled' } as never);
    render(<NewDownloadPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Later' }));
    expect(screen.getByRole('alert')).toHaveTextContent('URL cannot be empty');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Download Source URL *'), { target: { value: 'https://example.com/release.zip' } });
    fireEvent.change(screen.getByLabelText('Custom Filename (Optional)'), { target: { value: 'custom.zip' } });
    fireEvent.change(screen.getByLabelText('Save Destination'), { target: { value: '/custom/downloads' } });
    fireEvent.click(screen.getByRole('button', { name: 'Software' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show Advanced Options' }));
    fireEvent.change(screen.getByLabelText('Max Connections / Streams'), { target: { value: '16' } });
    fireEvent.change(screen.getByLabelText('Max Speed Limit'), { target: { value: '5120' } });
    fireEvent.change(screen.getByLabelText('Retry Attempts'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Later' }));
    const dialog = screen.getByRole('dialog', { name: 'Schedule Download' });
    fireEvent.change(within(dialog).getByLabelText('Start date and time'), { target: { value: '2000-01-01T12:00' } });
    fireEvent.submit(within(dialog).getByRole('button', { name: 'Save Schedule' }).closest('form')!);
    expect(within(dialog).getByRole('alert')).toHaveTextContent('future');
    expect(create).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Start date and time'), { target: { value: '2099-01-01T12:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Schedule' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({
      url: 'https://example.com/release.zip', filename: 'custom.zip', destination: '/custom/downloads',
      category: 'software', maxConnections: 16, maxSpeedLimitKbps: 5120, maxRetries: 5,
      scheduledAt: new Date('2099-01-01T12:00').toISOString(),
    }));
    await waitFor(() => expect(useNavStore.getState().activeSection).toBe('scheduler'));
    create.mockRestore();
  });

  it('keeps scheduling errors visible and supports clipboard and queue submission', async () => {
    const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => ' https://example.com/pasted.zip ' } });
    const create = vi.spyOn(useSchedulerStore.getState(), 'createSchedule').mockRejectedValue(new Error('Cannot save schedule'));
    const add = vi.spyOn(useDownloadsStore.getState(), 'addDownload').mockResolvedValue(makeDownload({ status: 'queued' }));
    render(<NewDownloadPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));
    await waitFor(() => expect(screen.getByLabelText('Download Source URL *')).toHaveValue('https://example.com/pasted.zip'));
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Later' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Schedule' }));
    expect(await screen.findByText('Cannot save schedule')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to Queue' }));
    await waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://example.com/pasted.zip', startImmediately: false })));
    expect(await screen.findByRole('status')).toHaveTextContent('queued and waiting to start');
    create.mockRestore();
    add.mockRestore();
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
    else Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('uses received bytes for storage fractions and excludes unfinished files from completed volume', () => {
    const date = new Date(2026, 11, 28, 12);
    const active = makeDownload({ totalSizeBytes: 1_000_000, completedLength: 100, downloadedSizeBytes: 100, category: 'software' });
    const done = makeDownload({ status: 'completed', completedAt: date.toISOString(), completedLength: 300, downloadedSizeBytes: 300 });
    const queued = makeDownload({ status: 'queued', completedLength: 0, downloadedSizeBytes: 0 });
    const split = buildStorageSplit([active, done, queued]);
    expect(split.total).toBe(400);
    expect(split.arcs).toHaveLength(2);
    const arcTotal = split.arcs.reduce((sum, arc) => sum + Number(arc.dashArray.split(' ')[0]), 0);
    expect(arcTotal).toBeCloseTo(2 * Math.PI * 46);
    const days = buildCompletedWeek([active, done, queued], date);
    expect(days.slice(0, 6).every((day) => day.bytes === 0 && day.heightPercent === 0)).toBe(true);
    expect(days[6].bytes).toBe(300);
    expect(buildStorageSplit([]).arcs).toEqual([]);
  });

  it('shows live bandwidth only from session telemetry', () => {
    useAppStatusStore.setState({ speedHistory: [{ dl: 0, ul: 0, timestamp: 1 }, { dl: 2048, ul: 0, timestamp: 2 }] });
    render(<DashboardPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Live session' }));
    expect(screen.getByRole('img', { name: 'Live session download speed history' })).toBeInTheDocument();
    expect(screen.queryByLabelText('7-day downloaded volume chart')).not.toBeInTheDocument();
  });

  it('applies cached themes before renderer startup including invalid cache fallback', () => {
    const script = readFileSync('public/theme-init.js', 'utf8');
    for (const [mode, systemDark, expected] of [['light', false, 'light'], ['dark', false, 'dark'], ['system', true, 'dark'], ['corrupt', false, 'dark']] as const) {
      const classes = new Set(['dark']);
      const root = { classList: { remove: (...items: string[]) => items.forEach((item) => classes.delete(item)), add: (item: string) => classes.add(item) }, dataset: {} as Record<string, string>, style: {} as Record<string, string> };
      runInNewContext(script, { localStorage: { getItem: () => mode }, matchMedia: () => ({ matches: systemDark }), document: { documentElement: root } });
      expect([...classes]).toEqual([expected]);
      expect(root.dataset.theme).toBe(expected);
    }
  });

  it('does not let a late SQLite theme response overwrite a user theme choice', async () => {
    let resolveSettings!: (value: Awaited<ReturnType<NonNullable<typeof window.electronAPI>['getSettings']>>) => void;
    const settings = await window.electronAPI!.getSettings();
    const spy = vi.spyOn(window.electronAPI!, 'getSettings').mockImplementation(() => new Promise((resolve) => { resolveSettings = resolve; }));
    useThemeStore.getState().initTheme();
    useThemeStore.getState().setMode('light');
    resolveSettings({ ...settings, theme: 'dark' });
    await Promise.resolve();
    expect(useThemeStore.getState().effectiveTheme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    spy.mockRestore();
  });

  it('names dialogs, traps keyboard focus and restores focus to the opener', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const close = vi.fn();
    const view = render(<Modal isOpen title="Keyboard test" onClose={close}><button>Last action</button></Modal>);
    const first = screen.getByRole('button', { name: 'Close Keyboard test' });
    const last = screen.getByRole('button', { name: 'Last action' });
    expect(screen.getByRole('dialog', { name: 'Keyboard test' })).toBeInTheDocument();
    expect(first).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
    view.unmount();
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('uses a local favicon fallback for HTTP sources and failed images without weakening CSP', () => {
    const view = render(<SiteIcon source="http://127.0.0.1/favicon.ico" />);
    expect(view.container.querySelector('img')).toBeNull();
    view.rerender(<SiteIcon source="https://example.com/favicon.ico" />);
    const image = view.container.querySelector('img')!;
    expect(image).toHaveAttribute('src', 'https://example.com/favicon.ico');
    fireEvent.error(image);
    expect(view.container.querySelector('img')).toBeNull();
    expect(view.container.querySelector('svg')).toBeInTheDocument();
  });

  it('reports failed settings persistence without showing a success notice', async () => {
    const save = vi.spyOn(window.electronAPI!, 'saveSettings').mockRejectedValue(new Error('Settings could not be written'));
    render(<SettingsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Save/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Settings could not be written');
    expect(screen.queryByText(/Preferences saved successfully/)).not.toBeInTheDocument();
    save.mockRestore();
  });

  it('confirms individual Library cancellation and surfaces failed task actions', async () => {
    const active = makeDownload();
    useDownloadsStore.setState({ downloads: [active], activeDownloads: [active] });
    const cancel = vi.spyOn(useDownloadsStore.getState(), 'bulkCancelDownloads').mockResolvedValue({ success: true, affectedCount: 1 });
    const pause = vi.spyOn(useDownloadsStore.getState(), 'pauseDownload').mockRejectedValue(new Error('Engine unavailable'));
    render(<LibraryPage />);
    fireEvent.click(screen.getByTitle('Pause Download'));
    expect(await screen.findByText('Engine unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Cancel Download'));
    const dialog = screen.getByRole('dialog');
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel 1 Download(s)' }));
    await waitFor(() => expect(cancel).toHaveBeenCalledWith([active.id]));
    cancel.mockRestore();
    pause.mockRestore();
  });

});
