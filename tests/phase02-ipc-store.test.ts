import { ipcAuthorization, trustedIpcEvent } from './helpers/ipc';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { IpcMain } from 'electron';
import {
  registerIpcHandlers,
  validateCreateDownloadInput,
  validateId,
  validateOrderedIds,
  validateSettingsPatch,
} from '../electron/main/ipc-handlers';
import { useDownloadsStore } from '../src/store/useDownloadsStore';
import { useAppStatusStore } from '../src/store/useAppStatusStore';
import type { DownloadRecord, DownloadUpdatePayload } from '../electron/types/ipc';

function createSampleDownload(overrides: Partial<DownloadRecord> = {}): DownloadRecord {
  const now = new Date().toISOString();
  const fileName = overrides.fileName || overrides.name || 'sample.zip';
  const cat = overrides.categoryId || overrides.category || 'archives';
  return {
    id: 'dl-100',
    gid: 'gid-100',
    url: 'https://example.com/sample.zip',
    name: fileName,
    fileName,
    destination: '/home/test/Downloads',
    filePath: `/home/test/Downloads/${fileName}`,
    category: cat,
    categoryId: cat,
    status: 'active',
    totalSizeBytes: 1000,
    totalLength: 1000,
    downloadedSizeBytes: 250,
    completedLength: 250,
    speedBytesPerSec: 500,
    downloadSpeed: 500,
    uploadSpeed: 0,
    etaSeconds: 2,
    progressPercent: 25,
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

describe('Phase 02 IPC Input Validation & Handler Security', () => {
  it('validates download IDs, URLs, filenames, and settings payloads', () => {
    expect(validateId('abc-123_def')).toBe('abc-123_def');
    expect(() => validateId('')).toThrow();
    expect(() => validateId(123)).toThrow();
    expect(() => validateId('../evil')).toThrow();

    expect(() => validateCreateDownloadInput(null)).toThrow();
    expect(() => validateCreateDownloadInput({ url: 'ftp://ok.example.com/a.zip' })).not.toThrow();
    expect(() => validateCreateDownloadInput({ url: 'javascript:alert(1)' })).toThrow();
    expect(() =>
      validateCreateDownloadInput({ url: 'https://example.com/a.zip', filename: '../escape.zip' })
    ).toThrow(/Invalid output filename/);

    expect(validateOrderedIds(['id-1', 'id-2'])).toEqual(['id-1', 'id-2']);
    expect(() => validateOrderedIds('not-array')).toThrow();

    const patch = validateSettingsPatch({ maxConcurrentDownloads: 50, theme: 'light' });
    expect(patch.maxConcurrentDownloads).toBe(20);
    expect(patch.theme).toBe('light');
    expect(() => validateSettingsPatch({ theme: 'neon' })).toThrow();
  });

  it('registers IPC handlers and rejects unauthorized/malformed payloads', async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const fakeIpcMain = {
      handle: (channel: string, listener: (...args: unknown[]) => unknown) => {
        handlers.set(channel, listener);
      },
    } as unknown as IpcMain;

    const fakeService = {
      getDownloads: vi.fn(() => []),
      addDownload: vi.fn(async () => createSampleDownload()),
      pauseDownload: vi.fn(async () => null),
      resumeDownload: vi.fn(async () => null),
      cancelDownload: vi.fn(async () => null),
      retryDownload: vi.fn(async () => null),
      pauseAllDownloads: vi.fn(async () => []),
      resumeAllDownloads: vi.fn(async () => []),
      removeDownloadRecord: vi.fn(async () => true),
      clearHistory: vi.fn(() => 0),
      getStats: vi.fn(() => ({
        activeCount: 0,
        waitingCount: 0,
        queuedCount: 0,
        pausedCount: 0,
        completedCount: 0,
        failedCount: 0,
        removedCount: 0,
        totalDownloadedBytes: 0,
        downloadSpeedBytes: 0,
        uploadSpeedBytes: 0,
      })),
      getEngineStatus: vi.fn(() => ({
        connected: true,
        version: 'aria2 1.37.0',
        downloadSpeedBytes: 0,
        uploadSpeedBytes: 0,
        activeDownloads: 0,
        queuedDownloads: 0,
        stoppedDownloads: 0,
      })),
      getDownloadById: vi.fn(() => null),
      getQueueState: vi.fn(() => ({ paused: false, maxConcurrentDownloads: 3, items: [] })),
      pauseQueue: vi.fn(() => ({ paused: true, maxConcurrentDownloads: 3, items: [] })),
      resumeQueue: vi.fn(async () => ({ paused: false, maxConcurrentDownloads: 3, items: [] })),
      reorderQueue: vi.fn(() => ({ paused: false, maxConcurrentDownloads: 3, items: [] })),
      setQueuePriority: vi.fn(() => ({ paused: false, maxConcurrentDownloads: 3, items: [] })),
    };

    registerIpcHandlers({
      authorization: ipcAuthorization,
      ipcMain: fakeIpcMain,
      getDownloadService: () => fakeService as never,
      getDb: () => ({ getProfile: vi.fn(), saveProfile: vi.fn() }) as never,
      loadSettings: () => ({
        theme: 'dark',
        language: 'en',
        downloadDir: '/tmp',
        maxConcurrentDownloads: 3,
        maxDownloadSpeedKbps: 0,
        autoStartDownloads: true,
        notifyOnComplete: true,
        notifyOnFail: true,
        minimizeToTray: false,
      }),
      saveSettings: () => true,
      windowControls: {
        minimize: vi.fn(),
        maximize: vi.fn(),
        close: vi.fn(),
        isMaximized: () => false,
        selectDirectory: async () => null,
      },
      shellControls: {
        openExternal: vi.fn(async () => {}),
        openPath: vi.fn(async () => ''),
        showItemInFolder: vi.fn(),
      },
    });

    await expect(handlers.get('shell:openExternal')!(trustedIpcEvent, 'file:///etc/passwd')).rejects.toThrow();
    await expect(handlers.get('downloads:pause')!(trustedIpcEvent, '../bad')).rejects.toThrow();
    await expect(
      handlers.get('downloads:add')!(trustedIpcEvent, { url: 'javascript:alert(1)' })
    ).rejects.toThrow();

    await handlers.get('downloads:add')!(trustedIpcEvent, { url: 'https://example.com/ok.zip' });
    expect(fakeService.addDownload).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 02 Zustand Store Reactivity & Deduplication', () => {
  beforeEach(() => {
    useDownloadsStore.setState({
      downloads: [],
      activeDownloads: [],
      queuedDownloads: [],
      completedDownloads: [],
      failedDownloads: [],
      globalDownloadSpeed: 0,
      globalUploadSpeed: 0,
      initialized: false,
      isLoading: false,
      error: null,
    });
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

  it('loads initial downloads, partitions by status, and avoids duplicate entries on updates', async () => {
    const initial = [
      createSampleDownload({ id: 'a1', status: 'active' }),
      createSampleDownload({ id: 'q1', status: 'queued' }),
      createSampleDownload({ id: 'c1', status: 'completed', progressPercent: 100 }),
      createSampleDownload({ id: 'f1', status: 'failed' }),
    ];

    const spy = vi.spyOn(window.electronAPI!, 'getDownloads').mockResolvedValueOnce(initial);
    await useDownloadsStore.getState().initializeDownloads();
    spy.mockRestore();

    const state = useDownloadsStore.getState();
    expect(state.initialized).toBe(true);
    expect(state.downloads).toHaveLength(4);
    expect(state.activeDownloads.map((d) => d.id)).toEqual(['a1']);
    expect(state.queuedDownloads.map((d) => d.id)).toEqual(['q1']);
    expect(state.completedDownloads.map((d) => d.id)).toEqual(['c1']);
    expect(state.failedDownloads.map((d) => d.id)).toEqual(['f1']);

    // Single record progress update must update in place without creating duplicates
    useDownloadsStore.getState().handleDownloadUpdate(
      createSampleDownload({
        id: 'a1',
        status: 'active',
        completedLength: 750,
        downloadedSizeBytes: 750,
        progressPercent: 75,
      })
    );
    expect(useDownloadsStore.getState().downloads).toHaveLength(4);
    expect(useDownloadsStore.getState().activeDownloads[0].progressPercent).toBe(75);

    // Full payload update with duplicate IDs gets deduplicated
    const payload: DownloadUpdatePayload = {
      downloads: [
        createSampleDownload({ id: 'a1', status: 'completed', progressPercent: 100 }),
        createSampleDownload({ id: 'a1', status: 'completed', progressPercent: 100 }),
      ],
      stats: {
        activeCount: 0,
        waitingCount: 0,
        queuedCount: 0,
        pausedCount: 0,
        completedCount: 1,
        failedCount: 0,
        removedCount: 0,
        totalDownloadedBytes: 1000,
        downloadSpeedBytes: 0,
        uploadSpeedBytes: 0,
      },
      queue: { paused: false, maxConcurrentDownloads: 3, items: [] },
      engineStatus: {
        connected: true,
        version: 'aria2 1.37.0',
        downloadSpeedBytes: 0,
        uploadSpeedBytes: 0,
        activeDownloads: 0,
        queuedDownloads: 0,
        stoppedDownloads: 1,
      },
    };
    useDownloadsStore.getState().handleDownloadUpdate(payload);
    expect(useDownloadsStore.getState().downloads).toHaveLength(1);
    expect(useDownloadsStore.getState().completedDownloads).toHaveLength(1);
    expect(useDownloadsStore.getState().activeDownloads).toHaveLength(0);
  });

  it('cleans up IPC event subscriptions on unsubscribe', () => {
    const unsubState = vi.fn();
    const unsubEngine = vi.fn();
    const unsubDownloads = vi.fn();

    const s1 = vi
      .spyOn(window.electronAPI!, 'subscribeToDownloadUpdates')
      .mockReturnValue(unsubState);
    const s2 = vi
      .spyOn(window.electronAPI!, 'onEngineStatusChange')
      .mockReturnValue(unsubEngine);
    const s3 = vi
      .spyOn(window.electronAPI!, 'onDownloadsUpdated')
      .mockReturnValue(unsubDownloads);

    const cleanup = useDownloadsStore.getState().subscribeToEngineEvents();
    cleanup();

    expect(unsubState).toHaveBeenCalledTimes(1);
    expect(unsubEngine).toHaveBeenCalledTimes(1);
    expect(unsubDownloads).toHaveBeenCalledTimes(1);

    s1.mockRestore();
    s2.mockRestore();
    s3.mockRestore();
  });
});
