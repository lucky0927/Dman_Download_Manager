import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SchedulerPage } from '../src/pages/Scheduler';
import { SettingsPage } from '../src/pages/Settings';
import { LibraryPage } from '../src/pages/Library';
import { useSchedulerStore } from '../src/store/useSchedulerStore';
import { useBandwidthStore } from '../src/store/useBandwidthStore';
import { useDownloadsStore } from '../src/store/useDownloadsStore';
import type { BandwidthStateSnapshot, DownloadRecord, ScheduledDownloadRecord } from '../electron/types/ipc';

function makeSchedule(overrides: Partial<ScheduledDownloadRecord> = {}): ScheduledDownloadRecord {
  const now = new Date().toISOString();
  return {
    id: 'sched-1',
    name: 'dataset.zip',
    sourceType: 'http',
    url: 'https://example.com/dataset.zip',
    filename: null,
    destination: '/home/test/Downloads',
    categoryId: null,
    maxConnections: 5,
    maxSpeedLimitKbps: 512,
    maxUploadLimitKbps: 0,
    maxRetries: 3,
    scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
    status: 'scheduled',
    downloadId: null,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeDownload(overrides: Partial<DownloadRecord> = {}): DownloadRecord {
  const now = new Date().toISOString();
  return {
    id: 'dl-1',
    gid: 'gid-1',
    url: 'https://example.com/distro.iso',
    name: 'distro.iso',
    fileName: 'distro.iso',
    destination: '/home/test/Downloads',
    filePath: '/home/test/Downloads/distro.iso',
    category: 'archives',
    categoryId: 'archives',
    status: 'active',
    totalSizeBytes: 100_000,
    totalLength: 100_000,
    downloadedSizeBytes: 25_000,
    completedLength: 25_000,
    speedBytesPerSec: 1024,
    downloadSpeed: 1024,
    uploadSpeed: 0,
    etaSeconds: 70,
    progressPercent: 25,
    maxConnections: 5,
    maxSpeedLimitKbps: 0,
    maxRetries: 3,
    createdAt: now,
    startedAt: now,
    completedAt: null,
    updatedAt: now,
    ...overrides,
  };
}

describe('Phase 03D - Scheduler, Bandwidth, Tray & Per-Download Limit UI', () => {
  beforeEach(() => {
    useSchedulerStore.setState({ schedules: [], isLoading: false, error: null });
    useBandwidthStore.setState({
      profiles: [],
      activeProfileId: 'unlimited',
      maxDownloadSpeedKbps: 0,
      maxUploadSpeedKbps: 0,
      trayStatus: {
        supported: true,
        active: true,
        minimizeToTray: false,
        closeToTrayConfirmed: false,
        error: null,
      },
      isLoading: false,
      error: null,
    });
    useDownloadsStore.setState({ downloads: [], initialized: true, isLoading: false, error: null });
  });

  it('SchedulerPage creates, displays countdown, edits, and cancels scheduled downloads', async () => {
    let serverSchedules: ScheduledDownloadRecord[] = [];
    window.electronAPI!.listSchedules = vi.fn(async () => [...serverSchedules]);
    window.electronAPI!.createSchedule = vi.fn(async (input) => {
      const created = makeSchedule({
        id: 'sched-created-1',
        name: input.name || 'release.iso',
        url: input.url,
        scheduledAt: input.scheduledAt,
      });
      serverSchedules = [created];
      return created;
    });
    window.electronAPI!.updateSchedule = vi.fn(async (id, input) => {
      serverSchedules = serverSchedules.map((s) =>
        s.id === id ? { ...s, ...input, name: input.name ?? s.name } : s
      );
      return serverSchedules[0];
    });
    window.electronAPI!.cancelSchedule = vi.fn(async (id) => {
      serverSchedules = serverSchedules.map((s) =>
        s.id === id ? { ...s, status: 'cancelled' } : s
      );
      return serverSchedules[0];
    });

    render(<SchedulerPage />);
    expect(await screen.findByText(/No scheduled downloads yet/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Download URL or Magnet URI/i), {
      target: { value: 'https://example.com/release.iso' },
    });
    fireEvent.change(screen.getByLabelText(/Label \/ Filename/i), {
      target: { value: 'Fedora Workstation' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Schedule Download/i }));

    expect(await screen.findByText('Fedora Workstation')).toBeInTheDocument();
    expect(screen.getByText(/Starts in/i)).toBeInTheDocument();

    // Edit pending schedule
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const editInput = await screen.findByLabelText('Name');
    fireEvent.change(editInput, { target: { value: 'Fedora KDE' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Schedule/i }));
    expect(await screen.findByText('Fedora KDE')).toBeInTheDocument();

    // Cancel pending schedule
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
  });

  it('SettingsPage manages Bandwidth profiles and Minimize to Tray toggle', async () => {
    let snapshot: BandwidthStateSnapshot = {
      activeProfileId: 'unlimited',
      maxDownloadSpeedKbps: 0,
      maxUploadSpeedKbps: 0,
      profiles: [
        {
          id: 'unlimited',
          name: 'Unlimited',
          isBuiltin: true,
          maxDownloadKbps: 0,
          maxUploadKbps: 0,
          maxConnections: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'normal',
          name: 'Normal',
          isBuiltin: true,
          maxDownloadKbps: 2048,
          maxUploadKbps: 512,
          maxConnections: 5,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    window.electronAPI!.listBandwidthProfiles = vi.fn(async () => snapshot);
    window.electronAPI!.createBandwidthProfile = vi.fn(async (input) => {
      snapshot = {
        ...snapshot,
        profiles: [
          ...snapshot.profiles,
          {
            id: 'custom-1',
            name: input.name,
            isBuiltin: false,
            maxDownloadKbps: input.maxDownloadKbps,
            maxUploadKbps: input.maxUploadKbps,
            maxConnections: input.maxConnections ?? 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      };
      return snapshot;
    });
    window.electronAPI!.activateBandwidthProfile = vi.fn(async (id) => {
      const target = snapshot.profiles.find((p) => p.id === id)!;
      snapshot = {
        ...snapshot,
        activeProfileId: id,
        maxDownloadSpeedKbps: target.maxDownloadKbps,
        maxUploadSpeedKbps: target.maxUploadKbps,
      };
      return snapshot;
    });
    window.electronAPI!.deleteBandwidthProfile = vi.fn(async (id) => {
      snapshot = {
        ...snapshot,
        profiles: snapshot.profiles.filter((p) => p.id !== id),
      };
      return snapshot;
    });
    const saveSettingsSpy = vi.fn(async () => true);
    window.electronAPI!.saveSettings = saveSettingsSpy;

    render(<SettingsPage />);

    // Open Bandwidth & Speed tab
    fireEvent.click(screen.getByRole('button', { name: /Bandwidth & Speed/i }));
    expect(await screen.findByText(/Active: Unlimited/i)).toBeInTheDocument();

    // Create custom profile
    fireEvent.change(screen.getByLabelText(/Profile Name/i), {
      target: { value: 'Workday Cap' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Profile/i }));
    expect(await screen.findByText('Workday Cap')).toBeInTheDocument();

    // Activate custom profile -> delete button becomes disabled for active profile
    const activateBtns = screen.getAllByRole('button', { name: 'Activate' });
    fireEvent.click(activateBtns[activateBtns.length - 1]);
    await waitFor(() => {
      expect(screen.getByText(/Active: Workday Cap/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Delete profile Workday Cap')).toBeDisabled();

    // Switch back to Normal then delete custom profile
    fireEvent.click(screen.getAllByRole('button', { name: 'Activate' })[1]);
    await waitFor(() => {
      expect(screen.getByText(/Active: Normal/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByLabelText('Delete profile Workday Cap'));
    await waitFor(() => {
      expect(screen.queryByText('Workday Cap')).not.toBeInTheDocument();
    });

    // Switch to Advanced & Tray tab and enable Minimize to Tray
    fireEvent.click(screen.getByRole('button', { name: /Advanced & Tray/i }));
    const trayCheckbox = screen.getByLabelText(/Minimize to system tray on window close/i);
    fireEvent.click(trayCheckbox);
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => {
      expect(saveSettingsSpy).toHaveBeenCalledWith(
        expect.objectContaining({ minimizeToTray: true })
      );
    });
  });

  it('LibraryPage allows editing per-download speed limits on active tasks', async () => {
    const activeDl = makeDownload({ id: 'dl-active-1', fileName: 'large-build.zip' });
    useDownloadsStore.setState({ downloads: [activeDl], initialized: true });
    const updateLimitsSpy = vi.fn(async () => ({ ...activeDl, maxSpeedLimitKbps: 1500 }));
    window.electronAPI!.updateDownloadLimits = updateLimitsSpy;

    render(<LibraryPage />);

    const limitBtn = screen.getByLabelText('Speed limits for large-build.zip');
    fireEvent.click(limitBtn);

    const dlInput = await screen.findByLabelText(/Max Download Speed/i);
    fireEvent.change(dlInput, { target: { value: '1500' } });
    fireEvent.click(screen.getByRole('button', { name: /Apply Limits/i }));

    await waitFor(() => {
      expect(updateLimitsSpy).toHaveBeenCalledWith('dl-active-1', {
        maxSpeedLimitKbps: 1500,
        maxUploadLimitKbps: 0,
        maxConnections: 5,
      });
    });
  });
});
