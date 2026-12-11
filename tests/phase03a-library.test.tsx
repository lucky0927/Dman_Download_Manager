import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LibraryPage } from '../src/pages/Library';
import { useDownloadsStore } from '../src/store/useDownloadsStore';
import { useAppStatusStore } from '../src/store/useAppStatusStore';
import { filterAndSortDownloads } from '../src/utils/library';
import type { DownloadRecord } from '../electron/types/ipc';

function makeLibraryItem(overrides: Partial<DownloadRecord> = {}): DownloadRecord {
  const now = '2026-12-01T10:00:00.000Z';
  const fileName = overrides.fileName ?? overrides.name ?? 'file.zip';
  const category = overrides.categoryId ?? overrides.category ?? 'archives';
  return {
    id: 'dl-1',
    gid: null,
    url: `https://example.com/${fileName}`,
    name: fileName,
    fileName,
    destination: '/home/test/Downloads',
    filePath: `/home/test/Downloads/${fileName}`,
    category,
    categoryId: category,
    status: 'completed',
    totalSizeBytes: 1024,
    totalLength: 1024,
    downloadedSizeBytes: 1024,
    completedLength: 1024,
    speedBytesPerSec: 0,
    downloadSpeed: 0,
    uploadSpeed: 0,
    etaSeconds: 0,
    progressPercent: 100,
    maxConnections: 5,
    maxSpeedLimitKbps: 0,
    maxRetries: 3,
    errorCode: null,
    errorMessage: null,
    queuePosition: null,
    priority: 0,
    createdAt: now,
    startedAt: now,
    completedAt: now,
    updatedAt: now,
    ...overrides,
  };
}

const sampleItems: DownloadRecord[] = [
  makeLibraryItem({
    id: 'item-alpha',
    name: 'alpha-movie.mp4',
    fileName: 'alpha-movie.mp4',
    category: 'videos',
    categoryId: 'videos',
    status: 'completed',
    totalSizeBytes: 5000,
    totalLength: 5000,
    createdAt: '2026-12-01T08:00:00.000Z',
  }),
  makeLibraryItem({
    id: 'item-zebra',
    name: 'zebra-installer.deb',
    fileName: 'zebra-installer.deb',
    category: 'software',
    categoryId: 'software',
    status: 'failed',
    totalSizeBytes: 200,
    totalLength: 200,
    downloadedSizeBytes: 50,
    completedLength: 50,
    progressPercent: 25,
    createdAt: '2026-12-03T12:00:00.000Z',
  }),
  makeLibraryItem({
    id: 'item-beta',
    name: 'beta-stream.bin',
    fileName: 'beta-stream.bin',
    category: 'other',
    categoryId: 'other',
    status: 'active',
    totalSizeBytes: 0,
    totalLength: 0, // Unknown file size
    downloadedSizeBytes: 128,
    completedLength: 128,
    progressPercent: 0,
    createdAt: '2026-12-02T10:00:00.000Z',
  }),
  makeLibraryItem({
    id: 'item-unnamed',
    name: '',
    fileName: '',
    category: 'archives',
    categoryId: 'archives',
    status: 'paused',
    totalSizeBytes: 1200,
    totalLength: 1200,
    downloadedSizeBytes: 600,
    completedLength: 600,
    progressPercent: 50,
    createdAt: '', // Missing timestamp
    updatedAt: '',
  }),
];

describe('Phase 03A Library Sorting & Filtering Helpers', () => {
  it('sorts by filename A-Z and Z-A safely including missing names', () => {
    const asc = filterAndSortDownloads(sampleItems, {
      category: 'all',
      status: 'all',
      searchQuery: '',
      sortBy: 'name-asc',
    });
    expect(asc.map((i) => i.id)).toEqual(['item-alpha', 'item-beta', 'item-zebra', 'item-unnamed']);

    const desc = filterAndSortDownloads(sampleItems, {
      category: 'all',
      status: 'all',
      searchQuery: '',
      sortBy: 'name-desc',
    });
    expect(desc.map((i) => i.id)).toEqual(['item-zebra', 'item-beta', 'item-alpha', 'item-unnamed']);
  });

  it('sorts by date newest-first and oldest-first safely including missing timestamps', () => {
    const newest = filterAndSortDownloads(sampleItems, {
      category: 'all',
      status: 'all',
      searchQuery: '',
      sortBy: 'date-desc',
    });
    expect(newest.map((i) => i.id)).toEqual(['item-zebra', 'item-beta', 'item-alpha', 'item-unnamed']);

    const oldest = filterAndSortDownloads(sampleItems, {
      category: 'all',
      status: 'all',
      searchQuery: '',
      sortBy: 'date-asc',
    });
    expect(oldest.map((i) => i.id)).toEqual(['item-alpha', 'item-beta', 'item-zebra', 'item-unnamed']);
  });

  it('sorts by file size largest-first and smallest-first placing unknown sizes safely at the end', () => {
    const largest = filterAndSortDownloads(sampleItems, {
      category: 'all',
      status: 'all',
      searchQuery: '',
      sortBy: 'size-desc',
    });
    expect(largest.map((i) => i.id)).toEqual(['item-alpha', 'item-unnamed', 'item-zebra', 'item-beta']);

    const smallest = filterAndSortDownloads(sampleItems, {
      category: 'all',
      status: 'all',
      searchQuery: '',
      sortBy: 'size-asc',
    });
    expect(smallest.map((i) => i.id)).toEqual(['item-zebra', 'item-unnamed', 'item-alpha', 'item-beta']);
  });

  it('groups by status and combines category, status, search, and sorting', () => {
    const byStatus = filterAndSortDownloads(sampleItems, {
      category: 'all',
      status: 'all',
      searchQuery: '',
      sortBy: 'status',
    });
    expect(byStatus.map((i) => i.status)).toEqual(['active', 'paused', 'completed', 'failed']);

    const combined = filterAndSortDownloads(sampleItems, {
      category: 'videos',
      status: 'completed',
      searchQuery: 'alpha',
      sortBy: 'name-asc',
    });
    expect(combined.map((i) => i.id)).toEqual(['item-alpha']);
  });
});

describe('Phase 03A Library UI Batch Selection, Confirmation & Filtering', () => {
  beforeEach(() => {
    useDownloadsStore.setState({
      downloads: sampleItems,
      activeDownloads: [sampleItems[2]],
      queuedDownloads: [],
      completedDownloads: [sampleItems[0]],
      failedDownloads: [sampleItems[1]],
      initialized: true,
      isLoading: false,
      error: null,
    });
    useAppStatusStore.setState({
      activeDownloadsCount: 1,
      completedDownloadsCount: 1,
      queuedDownloadsCount: 0,
      failedDownloadsCount: 1,
    });
  });

  it('supports individual selection, Select All, Deselect All, selection count, and view-mode persistence', () => {
    render(<LibraryPage />);

    const alphaCheckbox = screen.getByRole('checkbox', { name: 'Select alpha-movie.mp4' });
    fireEvent.click(alphaCheckbox);
    expect(screen.getByText('1 selected')).toBeInTheDocument();

    // Switch to Grid view and verify selection persists
    fireEvent.click(screen.getByRole('button', { name: 'Grid View' }));
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Select alpha-movie.mp4' })).toBeChecked();

    // Select All selects all 4 visible items
    fireEvent.click(screen.getByRole('button', { name: 'Select All' }));
    expect(screen.getByText('4 selected')).toBeInTheDocument();

    // Deselect All clears selection
    fireEvent.click(screen.getByRole('button', { name: 'Deselect' }));
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
  });

  it('prunes hidden selections when filters change and handles empty state + Clear Filters', () => {
    render(<LibraryPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Select All' }));
    expect(screen.getByText('4 selected')).toBeInTheDocument();

    // Filter to Videos -> only alpha-movie.mp4 stays selected (unrelated records pruned!)
    fireEvent.click(screen.getByRole('button', { name: 'Videos' }));
    expect(screen.getByText('1 selected')).toBeInTheDocument();

    // Search for non-existent file -> informative empty state + Clear All Filters
    const searchInput = screen.getByLabelText('Search library');
    fireEvent.change(searchInput, { target: { value: 'does-not-exist' } });
    expect(screen.getByText('No downloads match your current filters')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear All Filters' }));
    expect(screen.getByText('alpha-movie.mp4')).toBeInTheDocument();
    expect(screen.getByText('zebra-installer.deb')).toBeInTheDocument();
  });

  it('displays unknown file size safely and applies interactive sorting via dropdown', () => {
    render(<LibraryPage />);

    expect(screen.getByText('Unknown size')).toBeInTheDocument();
    expect(screen.getByText('Unnamed file')).toBeInTheDocument();

    const sortSelect = screen.getByLabelText('Sort downloads');
    fireEvent.change(sortSelect, { target: { value: 'name-asc' } });
    expect(screen.getByText('Sorted: Name: A–Z')).toBeInTheDocument();
  });

  it('requires confirmation before bulk deletion and cancels cleanly on Cancel', async () => {
    const bulkDeleteSpy = vi
      .spyOn(window.electronAPI!, 'bulkDeleteDownloads')
      .mockResolvedValue({ success: true, affectedCount: 2 });
    const listSpy = vi
      .spyOn(window.electronAPI!, 'getDownloads')
      .mockResolvedValue(sampleItems.slice(2));

    render(<LibraryPage />);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select alpha-movie.mp4' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select zebra-installer.deb' }));
    expect(screen.getByText('2 selected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected \(2\)/i }));
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText(/remove 2 selected download record\(s\)/i)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Downloaded files on disk will not be deleted/i)
    ).toBeInTheDocument();

    // Cancel confirmation -> does not invoke IPC
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(bulkDeleteSpy).not.toHaveBeenCalled();

    // Confirm deletion -> invokes IPC and updates renderer store
    fireEvent.click(screen.getByRole('button', { name: /Delete Selected \(2\)/i }));
    const dialog2 = screen.getByRole('dialog');
    fireEvent.click(within(dialog2).getByRole('button', { name: /Remove 2 Record\(s\)/i }));

    await waitFor(() => {
      expect(bulkDeleteSpy).toHaveBeenCalledTimes(1);
    });
    expect(new Set(bulkDeleteSpy.mock.calls[0][0])).toEqual(new Set(['item-alpha', 'item-zebra']));
    await waitFor(() => {
      expect(useDownloadsStore.getState().downloads).toHaveLength(2);
    });

    bulkDeleteSpy.mockRestore();
    listSpy.mockRestore();
  });

  it('supports bulk active cancellation and clearing completed/failed records via confirmation', async () => {
    const bulkCancelSpy = vi
      .spyOn(window.electronAPI!, 'bulkCancelDownloads')
      .mockResolvedValue({ success: true, affectedCount: 1 });
    const clearCompletedSpy = vi
      .spyOn(window.electronAPI!, 'clearCompletedDownloads')
      .mockResolvedValue({ success: true, affectedCount: 1 });
    const clearFailedSpy = vi
      .spyOn(window.electronAPI!, 'clearFailedDownloads')
      .mockResolvedValue({ success: true, affectedCount: 1 });
    const listSpy = vi
      .spyOn(window.electronAPI!, 'getDownloads')
      .mockResolvedValue(sampleItems);

    render(<LibraryPage />);

    // Bulk cancel active download
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select beta-stream.bin' }));
    fireEvent.click(screen.getByRole('button', { name: /Cancel Selected \(1\)/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Cancel 1 Download\(s\)/i }));

    await waitFor(() => {
      expect(bulkCancelSpy).toHaveBeenCalledWith(['item-beta']);
    });

    // Clear completed
    fireEvent.click(screen.getByRole('button', { name: /Clear Completed \(1\)/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Clear 1 Completed/i }));

    await waitFor(() => {
      expect(clearCompletedSpy).toHaveBeenCalledTimes(1);
    });

    // Clear failed
    fireEvent.click(screen.getByRole('button', { name: /Clear Failed \(1\)/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Clear 1 Failed/i }));

    await waitFor(() => {
      expect(clearFailedSpy).toHaveBeenCalledTimes(1);
    });

    bulkCancelSpy.mockRestore();
    clearCompletedSpy.mockRestore();
    clearFailedSpy.mockRestore();
    listSpy.mockRestore();
  });
});
