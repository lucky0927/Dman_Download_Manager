import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import App from '../src/app/App';
import { useNavStore } from '../src/store/useNavStore';
import { useThemeStore } from '../src/store/useThemeStore';
import { useDownloadsStore } from '../src/store/useDownloadsStore';
import { useAppStatusStore } from '../src/store/useAppStatusStore';

describe('DownloadHub Phase 01 & 02 UI Tests', () => {
  beforeEach(() => {
    useNavStore.setState({
      activeSection: 'dashboard',
      isSidebarCollapsed: false,
      isAboutModalOpen: false,
    });
    useThemeStore.setState({ mode: 'dark', effectiveTheme: 'dark' });
    useDownloadsStore.setState({ downloads: [], isLoading: false, error: null });
    useAppStatusStore.setState({
      activeDownloadsCount: 0,
      completedDownloadsCount: 0,
      queuedDownloadsCount: 0,
      failedDownloadsCount: 0,
      totalDownloadedBytes: 0,
      currentDownloadSpeedBytes: 0,
      currentUploadSpeedBytes: 0,
    });
  });

  it('renders application brand and header correctly', async () => {
    render(<App />);
    expect(screen.getAllByText('DownloadHub').length).toBeGreaterThan(0);
    expect(screen.getByText('Universal Engine')).toBeInTheDocument();
  });

  it('contains all 12 navigation sections specified in master specification', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: /^Dashboard$/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /New Download/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^Library$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Browser$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Search$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Torrents$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Games$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Software$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Get Help$/i })).toBeInTheDocument();
    expect(screen.getByText('Local Account')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Supported Sites$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Settings$/i })).toBeInTheDocument();
  });

  it('navigates to New Download page and dispatches a download', async () => {
    const createSpy = vi.spyOn(window.electronAPI!, 'addDownload');
    render(<App />);
    const newDownloadBtns = screen.getAllByRole('button', { name: /New Download/i });
    fireEvent.click(newDownloadBtns[0]);
    expect(screen.getByText('Download Source URL *')).toBeInTheDocument();

    const urlInput = screen.getByPlaceholderText('https://example.com/software-release.zip');
    fireEvent.change(urlInput, { target: { value: 'https://example.com/archive.zip' } });

    const startBtn = screen.getByRole('button', { name: /Start Download/i });
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://example.com/archive.zip',
          startImmediately: true,
        })
      );
    });
    createSpy.mockRestore();
  });

  it('renders live download tasks on Dashboard and filters them in Library', () => {
    const now = new Date().toISOString();
    useDownloadsStore.setState({
      downloads: [
        {
          id: 'task-1',
          gid: 'gid-1',
          name: 'linux-distro.iso',
          fileName: 'linux-distro.iso',
          url: 'https://releases.example.org/linux-distro.iso',
          destination: '/home/test/Downloads',
          filePath: '/home/test/Downloads/linux-distro.iso',
          category: 'software',
          categoryId: 'software',
          status: 'active',
          totalSizeBytes: 1024 * 1024 * 100,
          totalLength: 1024 * 1024 * 100,
          downloadedSizeBytes: 1024 * 1024 * 50,
          completedLength: 1024 * 1024 * 50,
          speedBytesPerSec: 1024 * 1024 * 5,
          downloadSpeed: 1024 * 1024 * 5,
          uploadSpeed: 0,
          etaSeconds: 10,
          progressPercent: 50,
          maxConnections: 8,
          maxSpeedLimitKbps: 0,
          maxRetries: 3,
          createdAt: now,
          updatedAt: now,
          completedAt: null,
        },
      ],
    });
    useAppStatusStore.setState({ activeDownloadsCount: 1 });

    render(<App />);
    expect(screen.getByText('linux-distro.iso')).toBeInTheDocument();
    expect(screen.getByText('Downloading')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Library$/i }));
    expect(screen.getByText('Download Library')).toBeInTheDocument();
    expect(screen.getByText('linux-distro.iso')).toBeInTheDocument();
  });

  it('navigates to Settings and toggles light and dark themes', () => {
    render(<App />);
    const settingsBtn = screen.getByRole('button', { name: /^Settings$/i });
    fireEvent.click(settingsBtn);

    expect(screen.getByText('Appearance & Theme')).toBeInTheDocument();

    const lightThemeBtn = screen.getByText('Light Theme');
    fireEvent.click(lightThemeBtn);
    expect(useThemeStore.getState().effectiveTheme).toBe('light');

    const darkThemeBtn = screen.getByText('Dark Theme');
    fireEvent.click(darkThemeBtn);
    expect(useThemeStore.getState().effectiveTheme).toBe('dark');
  });

  it('navigates to Games Catalogue and lists legal games', () => {
    render(<App />);
    const gamesBtn = screen.getByRole('button', { name: /^Games$/i });
    fireEvent.click(gamesBtn);

    expect(screen.getByText('Games Catalogue')).toBeInTheDocument();
    expect(screen.getByText('0 A.D. Empires Ascendant')).toBeInTheDocument();
    expect(screen.getByText('SuperTuxKart')).toBeInTheDocument();
  });

  it('navigates to Supported Sites and verifies transparent status', () => {
    render(<App />);
    const supportedSitesBtn = screen.getByRole('button', { name: /^Supported Sites$/i });
    fireEvent.click(supportedSitesBtn);

    expect(screen.getByText('Supported Sites & Directory')).toBeInTheDocument();
    expect(screen.getByText('Direct HTTP/HTTPS File Downloads')).toBeInTheDocument();
    expect(screen.getAllByText('Fully Integrated').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Browser Only').length).toBeGreaterThan(0);
  });

  it('displays real storage and engine indicators in status bar', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Engine Ready')).toBeInTheDocument();
    });
    expect(screen.getByText('Active Tasks:')).toBeInTheDocument();
    expect(screen.getAllByText(/v1.0.0/).length).toBeGreaterThan(0);
  });
});
