import { ipcAuthorization, trustedIpcEvent } from './helpers/ipc';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { IpcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { formatBytes } from '../src/utils/format';
import { SearchPage } from '../src/pages/Search';
import { AccountPage } from '../src/pages/Account';
import { HelpPage } from '../src/pages/Help';
import { GamesPage } from '../src/pages/Games';
import { AboutModal } from '../src/components/AboutModal';
import { useDownloadsStore } from '../src/store/useDownloadsStore';
import { useBrowserStore } from '../src/store/useBrowserStore';
import { useNavStore } from '../src/store/useNavStore';
import { useAppStatusStore } from '../src/store/useAppStatusStore';

describe('Phase 04 - Security, Stability & UI Polish Verification', () => {
  beforeEach(() => {
    useDownloadsStore.setState({ downloads: [], initialized: true, isLoading: false, error: null });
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
      isInitialized: true,
    });
    useNavStore.setState({
      activeSection: 'dashboard',
      isAboutModalOpen: false,
      isSidebarCollapsed: false,
    });
  });

  it('hardens formatBytes against NaN, Infinity, negative, and sub-1 values', () => {
    expect(formatBytes(NaN)).toBe('0 B');
    expect(formatBytes(Infinity)).toBe('0 B');
    expect(formatBytes(-1024)).toBe('0 B');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(0.4)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });

  it('enforces strict script-src CSP in index.html without unsafe-inline scripts', () => {
    const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain("script-src 'self'");
    expect(html).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(html).toContain("object-src 'none'");
  });

  it('enforces IPC sender origin checks, path traversal rejection, and history limit bounds', async () => {
    const {
      assertTrustedIpcSender,
      isTrustedIpcSenderUrl,
      registerIpcHandlers,
    } = await import('../electron/main/ipc-handlers');

    expect(isTrustedIpcSenderUrl(ipcAuthorization.rendererUrl, ipcAuthorization.rendererUrl, 'production')).toBe(true);
    expect(isTrustedIpcSenderUrl('http://localhost:5173/', 'http://localhost:5173/', 'development')).toBe(true);
    expect(isTrustedIpcSenderUrl('https://evil.example/payload.html', ipcAuthorization.rendererUrl, 'production')).toBe(false);
    expect(isTrustedIpcSenderUrl('javascript:alert(1)', ipcAuthorization.rendererUrl, 'production')).toBe(false);

    expect(() => assertTrustedIpcSender({ senderFrame: { url: 'https://untrusted.test' } }, ipcAuthorization)).toThrow(
      /Unauthorized IPC sender/i
    );
    expect(() => assertTrustedIpcSender(trustedIpcEvent, ipcAuthorization)).not.toThrow();

    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const listHistorySpy = vi.fn(() => []);
    const openPathSpy = vi.fn(async () => '');

    registerIpcHandlers({
      authorization: ipcAuthorization,
      ipcMain: {
        handle: (ch: string, fn: (...args: unknown[]) => unknown) => {
          handlers.set(ch, fn);
        },
      } as unknown as IpcMain,
      getDownloadService: () =>
        ({
          getDownloadById: () => ({
            id: 'dl-rel',
            filePath: '../../etc/passwd',
            destination: 'relative/dir',
          }),
        }) as never,
      getDb: () => ({ listHistory: listHistorySpy }) as never,
      loadSettings: () => ({ downloadDir: '/tmp' }) as never,
      saveSettings: () => true,
      windowControls: {
        minimize: () => {},
        maximize: () => {},
        close: () => {},
        isMaximized: () => false,
        selectDirectory: async () => null,
      },
      shellControls: {
        openExternal: async () => {},
        openPath: openPathSpy,
        showItemInFolder: () => {},
      },
    });

    // Rejects untrusted remote frame at IPC invoke boundary
    expect(() =>
      handlers.get('settings:get')!({ senderFrame: { url: 'https://malicious.site' } })
    ).toThrow(/Unauthorized IPC sender/i);

    // Relative path is blocked from reaching shellControls.openPath
    const openOk = await handlers.get('downloads:openFile')!(trustedIpcEvent, 'dl-rel');
    expect(openOk).toBe(false);
    expect(openPathSpy).not.toHaveBeenCalled();

    // History query clamps limit <= 1000
    handlers.get('browser:history:list')!(trustedIpcEvent, 999999);
    expect(listHistorySpy).toHaveBeenCalledWith(1000);
  });

  it('SearchPage filters local library/bookmarks/history and launches browser search', async () => {
    useDownloadsStore.setState({
      downloads: [
        {
          id: 'dl-search-1',
          gid: null,
          url: 'https://example.com/debian-12.iso',
          name: 'debian-12.iso',
          fileName: 'debian-12.iso',
          destination: '/tmp',
          filePath: '/tmp/debian-12.iso',
          category: 'software',
          categoryId: 'software',
          status: 'completed',
          totalSizeBytes: 524288,
          totalLength: 524288,
          downloadedSizeBytes: 524288,
          completedLength: 524288,
          speedBytesPerSec: 0,
          downloadSpeed: 0,
          uploadSpeed: 0,
          etaSeconds: 0,
          progressPercent: 100,
          maxConnections: 5,
          maxSpeedLimitKbps: 0,
          maxRetries: 3,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    });
    const createTabSpy = vi.fn(async () => ({
      tabs: [],
      activeTabId: 'tab-1',
      visible: true,
    }));
    window.electronAPI!.createBrowserTab = createTabSpy;

    render(<SearchPage />);
    expect(screen.getByText('debian-12.iso')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search query');
    fireEvent.change(searchInput, { target: { value: 'ubuntu linux' } });
    expect(screen.queryByText('debian-12.iso')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Search in Browser/i }));
    await waitFor(() => {
      expect(createTabSpy).toHaveBeenCalledWith('ubuntu linux');
      expect(useNavStore.getState().activeSection).toBe('browser');
    });
  });

  it('AccountPage validates displayName and saves profile to SQLite', async () => {
    const saveProfileSpy = vi.fn(async (patch) => ({
      id: 'default',
      username: 'local-user',
      displayName: patch.displayName || 'Local User',
      avatar: patch.avatarSeed || 'LU',
      avatarSeed: patch.avatarSeed || 'LU',
      joinedDate: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
    window.electronAPI!.saveProfile = saveProfileSpy;
    useAppStatusStore.setState({ totalDownloadedBytes: 2048, completedDownloadsCount: 2 });

    render(<AccountPage />);
    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[0], { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));
    expect(await screen.findByText(/Display name cannot be empty/i)).toBeInTheDocument();

    fireEvent.change(inputs[0], { target: { value: 'Alex Mercer' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));
    await waitFor(() => {
      expect(saveProfileSpy).toHaveBeenCalledWith(
        expect.objectContaining({ displayName: 'Alex Mercer' })
      );
    });
  });

  it('HelpPage shows accurate concurrency default and GamesPage / AboutModal support clear/Escape', () => {
    render(<HelpPage />);
    fireEvent.click(screen.getByText(/How does the download queue work/i));
    expect(screen.getByText(/default: 3 simultaneous tasks/i)).toBeInTheDocument();

    render(<GamesPage />);
    fireEvent.change(screen.getByPlaceholderText(/Search games/i), {
      target: { value: 'nonexistent-xyz' },
    });
    expect(screen.getByRole('button', { name: /Clear Filters/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Clear Filters/i }));
    expect(screen.getByText('0 A.D. Empires Ascendant')).toBeInTheDocument();

    useNavStore.setState({ isAboutModalOpen: true });
    render(<AboutModal />);
    expect(screen.getByRole('dialog', { name: /About DownloadHub/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useNavStore.getState().isAboutModalOpen).toBe(false);
  });
});
