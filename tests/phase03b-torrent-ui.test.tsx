import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TorrentsPage } from '../src/pages/Torrents';
import { useDownloadsStore } from '../src/store/useDownloadsStore';
import { useAppStatusStore } from '../src/store/useAppStatusStore';
import type { DownloadRecord, TorrentPreviewMetadata } from '../electron/types/ipc';

function makeTorrentRecord(overrides: Partial<DownloadRecord> = {}): DownloadRecord {
  const now = new Date().toISOString();
  const fileName = overrides.fileName || overrides.name || 'ubuntu-24.04.iso';
  return {
    id: 'tor-1',
    gid: 'gid-tor-1',
    url: `magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567`,
    name: fileName,
    fileName,
    destination: '/home/test/Downloads',
    filePath: `/home/test/Downloads/${fileName}`,
    category: 'games',
    categoryId: 'games',
    status: 'active',
    totalSizeBytes: 1024 * 1024 * 100,
    totalLength: 1024 * 1024 * 100,
    downloadedSizeBytes: 1024 * 1024 * 40,
    completedLength: 1024 * 1024 * 40,
    speedBytesPerSec: 1024 * 512,
    downloadSpeed: 1024 * 512,
    uploadSpeed: 1024 * 64,
    etaSeconds: 120,
    progressPercent: 40,
    maxConnections: 5,
    maxSpeedLimitKbps: 0,
    maxRetries: 3,
    sourceType: 'magnet',
    infoHash: '0123456789abcdef0123456789abcdef01234567',
    peersCount: 12,
    seedersCount: 5,
    isSeeding: false,
    maxUploadLimitKbps: 256,
    seedRatio: 0,
    seedTimeMinutes: 0,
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

describe('Phase 03B TorrentsPage UI & Confirmation Flow', () => {
  beforeEach(() => {
    useDownloadsStore.setState({
      downloads: [],
      torrentDownloads: [],
      activeDownloads: [],
      queuedDownloads: [],
      completedDownloads: [],
      failedDownloads: [],
      initialized: true,
      isLoading: false,
      error: null,
    });
    useAppStatusStore.setState({
      maxConcurrentDownloads: 3,
      storageInfo: {
        downloadDir: '/home/test/Downloads',
        freeSpaceBytes: 100 * 1024 * 1024 * 1024,
        totalSpaceBytes: 500 * 1024 * 1024 * 1024,
      },
    });
  });

  it('validates magnet input, previews metadata, confirms addition, and handles invalid input', async () => {
    const previewSpy = vi
      .spyOn(window.electronAPI!, 'previewMagnetUri')
      .mockRejectedValueOnce(new Error('Invalid magnet URI: must start with "magnet:?".'))
      .mockResolvedValueOnce({
        sourceType: 'magnet',
        magnetUri: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Fedora%20ISO',
        name: 'Fedora ISO',
        infoHash: '0123456789abcdef0123456789abcdef01234567',
        totalSizeBytes: 0,
        files: [],
        trackers: ['https://tracker.example.org/announce'],
      });
    const addSpy = vi
      .spyOn(window.electronAPI!, 'addTorrentDownload')
      .mockResolvedValueOnce(makeTorrentRecord({ id: 'tor-fed', fileName: 'Fedora ISO', name: 'Fedora ISO' }));
    const listSpy = vi.spyOn(window.electronAPI!, 'getDownloads').mockResolvedValue([]);

    render(<TorrentsPage />);

    const input = screen.getByLabelText('Magnet URI input');
    fireEvent.change(input, { target: { value: 'https://not-a-magnet' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Torrent/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/must start with "magnet:\?"/);
    });

    fireEvent.change(input, {
      target: { value: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Fedora%20ISO' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Torrent/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Fedora ISO')).toBeInTheDocument();
    expect(within(dialog).getByText(/Trackers: 1/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Start Torrent/i }));
    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceType: 'magnet',
          startImmediately: true,
        })
      );
    });

    previewSpy.mockRestore();
    addSpy.mockRestore();
    listSpy.mockRestore();
  });

  it('opens .torrent file dialog, lets user select files, and submits to queue', async () => {
    const multiPreview: TorrentPreviewMetadata = {
      sourceType: 'torrent',
      torrentToken: 'token-12345678',
      name: 'Debian Bundle',
      infoHash: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      totalSizeBytes: 12288,
      files: [
        { index: 1, path: 'README.txt', length: 4096, selected: true },
        { index: 2, path: 'debian.iso', length: 8192, selected: true },
      ],
      trackers: ['http://tracker.local/announce'],
    };

    const openSpy = vi
      .spyOn(window.electronAPI!, 'openTorrentFileDialog')
      .mockResolvedValueOnce(multiPreview);
    const addSpy = vi
      .spyOn(window.electronAPI!, 'addTorrentDownload')
      .mockResolvedValueOnce(makeTorrentRecord({ id: 'tor-deb', sourceType: 'torrent', status: 'queued' }));

    render(<TorrentsPage />);

    fireEvent.click(screen.getByRole('button', { name: /Open \.torrent File/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Debian Bundle')).toBeInTheDocument();

    // Deselect README.txt, keeping only debian.iso
    fireEvent.click(within(dialog).getByLabelText('Select torrent file README.txt'));
    fireEvent.click(within(dialog).getByRole('button', { name: /Add to Queue/i }));

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceType: 'torrent',
          torrentToken: 'token-12345678',
          selectedFileIndices: [2],
          startImmediately: false,
        })
      );
    });

    openSpy.mockRestore();
    addSpy.mockRestore();
  });

  it('renders live torrent metrics, pause/resume controls, and real files/peers inspector', async () => {
    const activeTorrent = makeTorrentRecord();
    useDownloadsStore.setState({
      downloads: [activeTorrent],
      torrentDownloads: [activeTorrent],
      activeDownloads: [activeTorrent],
    });

    const pauseSpy = vi.spyOn(window.electronAPI!, 'pauseDownload').mockResolvedValue(null);
    const getSpy = vi
      .spyOn(window.electronAPI!, 'getDownloads')
      .mockResolvedValue([activeTorrent]);
    const detailsSpy = vi.spyOn(window.electronAPI!, 'getTorrentDetails').mockResolvedValue({
      downloadId: activeTorrent.id,
      files: [{ index: 1, path: 'ubuntu-24.04.iso', length: 1024 * 1024 * 100, completedLength: 1024 * 1024 * 40, selected: true }],
      peers: [{ peerId: 'p1', ip: '192.0.2.10', port: 51413, amChoking: false, peerChoking: false, downloadSpeed: 524288, uploadSpeed: 65536, seeder: true }],
      serversCount: 0,
    });

    render(<TorrentsPage />);

    expect(screen.getByText('ubuntu-24.04.iso')).toBeInTheDocument();
    expect(screen.getByText('Downloading')).toBeInTheDocument();
    expect(screen.getByText(/Peers: 12 \(5 seeders\)/)).toBeInTheDocument();
    expect(screen.getByText('512 KB/s')).toBeInTheDocument();
    expect(screen.getByText('64 KB/s')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Pause Torrent'));
    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledWith('tor-1');
    });

    fireEvent.click(screen.getByLabelText('Inspect ubuntu-24.04.iso'));
    await waitFor(() => {
      expect(screen.getByText(/192\.0\.2\.10:51413/)).toBeInTheDocument();
    });

    pauseSpy.mockRestore();
    getSpy.mockRestore();
    detailsSpy.mockRestore();
  });

  it('shows Fetching Metadata state cleanly until payload totalLength resolves to Downloading', async () => {
    const metaMagnet = makeTorrentRecord({
      id: 'tor-meta-1',
      fileName: '[METADATA]Sample+Release',
      name: '[METADATA]Sample+Release',
      totalLength: 0,
      totalSizeBytes: 0,
      completedLength: 0,
      downloadedSizeBytes: 0,
      progressPercent: 0,
      peersCount: 8,
      seedersCount: 2,
      status: 'active',
    });

    useDownloadsStore.setState({
      downloads: [metaMagnet],
      torrentDownloads: [metaMagnet],
      activeDownloads: [metaMagnet],
    });

    const { rerender } = render(<TorrentsPage />);

    expect(screen.getByText('Sample+Release')).toBeInTheDocument();
    expect(screen.queryByText(/\[METADATA\]/)).not.toBeInTheDocument();
    expect(screen.getByText('Fetching Metadata')).toBeInTheDocument();
    expect(screen.getByText(/Fetching metadata \(8 peers connected\)\.\.\./)).toBeInTheDocument();

    const payloadActive = makeTorrentRecord({
      id: 'tor-meta-1',
      fileName: 'sample-release.iso',
      name: 'sample-release.iso',
      totalLength: 1024 * 1024 * 50,
      totalSizeBytes: 1024 * 1024 * 50,
      completedLength: 1024 * 1024 * 10,
      downloadedSizeBytes: 1024 * 1024 * 10,
      progressPercent: 20,
      peersCount: 10,
      seedersCount: 4,
      status: 'active',
    });

    useDownloadsStore.setState({
      downloads: [payloadActive],
      torrentDownloads: [payloadActive],
      activeDownloads: [payloadActive],
    });

    rerender(<TorrentsPage />);
    expect(screen.getByText('sample-release.iso')).toBeInTheDocument();
    expect(screen.getByText('Downloading')).toBeInTheDocument();
    expect(screen.queryByText('Fetching Metadata')).not.toBeInTheDocument();
  });
});
