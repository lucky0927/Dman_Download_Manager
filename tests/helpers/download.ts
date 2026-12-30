import { vi } from 'vitest';
import { DatabaseService } from '../../electron/services/database';
import { DownloadService } from '../../electron/services/download/download-service';
import type { Aria2Manager } from '../../electron/services/download/aria2-manager';
import type { AppSettings } from '../../electron/types/ipc';

export function serviceFixture(directory: string, limit = 1) {
  const db = new DatabaseService(':memory:');
  let counter = 0;
  const rpc = {
    addUri: vi.fn(async () => { await new Promise(r => setTimeout(r, 10)); return `gid-${++counter}`; }),
    unpause: vi.fn(async () => 'OK'), forcePause: vi.fn(async () => 'OK'),
    changeOption: vi.fn(async () => 'OK'), changeGlobalOption: vi.fn(async () => 'OK'),
  };
  const manager = { isConnected: () => true, isFtpSupported: () => true, getRpcClient: () => rpc,
    getVersionString: () => 'test aria2', getLastError: () => null, stop: vi.fn(async () => {}), start: vi.fn(async () => true), updateOptions: vi.fn() };
  const settings: AppSettings = { theme: 'dark', language: 'en', downloadDir: directory, maxConcurrentDownloads: limit,
    maxDownloadSpeedKbps: 0, autoStartDownloads: true, notifyOnComplete: false, notifyOnFail: false, minimizeToTray: false };
  const service = new DownloadService(db, manager as unknown as Aria2Manager, () => settings);
  return { db, rpc, manager, settings, service };
}

