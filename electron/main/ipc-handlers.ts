import type { IpcMain, IpcMainInvokeEvent, WebContents } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AppSettings,
  BrowserBounds,
  BrowserSearchEngine,
  CreateBandwidthProfileInput,
  CreateDownloadInput,
  CreateScheduleInput,
  CreateTorrentInput,
  LocalProfile,
  MediaCategory,
  SystemInfo,
  UpdateBandwidthProfileInput,
  UpdateDownloadLimitsInput,
  UpdateScheduleInput,
  UpdateTorrentOptionsInput,
} from '../types/ipc';
import type { DownloadService } from '../services/download/download-service';
import type { DatabaseService } from '../services/database';
import type { BrowserManager } from '../services/browser/browser-manager';
import type { DownloadSchedulerService } from '../services/scheduler/download-scheduler';
import type { BandwidthService } from '../services/bandwidth/bandwidth-service';
import type { TrayManager } from '../services/tray/tray-manager';
import { isAllowedBrowserNavigationUrl } from '../services/browser/browser-utils';

const VALID_CATEGORIES = new Set<MediaCategory>([
  'videos',
  'audio',
  'images',
  'documents',
  'software',
  'games',
  'archives',
  'other',
]);

const VALID_THEMES = new Set(['dark', 'light', 'system']);
const VALID_LANGUAGES = new Set(['en', 'si']);
const VALID_SEARCH_ENGINES = new Set<BrowserSearchEngine>(['duckduckgo', 'brave', 'google']);

export function validateId(id: unknown): string {
  if (typeof id !== 'string') {
    throw new Error('Invalid id: expected string');
  }
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    throw new Error('Invalid id format');
  }
  return trimmed;
}

export function validateCreateDownloadInput(input: unknown): CreateDownloadInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid download payload');
  }
  const raw = input as Record<string, unknown>;
  if (typeof raw.url !== 'string' || raw.url.trim().length === 0 || raw.url.length > 4096) {
    throw new Error('Invalid download URL');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(raw.url.trim());
  } catch {
    throw new Error('Malformed download URL');
  }

  if (!['http:', 'https:', 'ftp:'].includes(parsedUrl.protocol.toLowerCase())) {
    throw new Error(`Unsupported URL protocol: ${parsedUrl.protocol}`);
  }

  const sanitized: CreateDownloadInput = {
    url: raw.url.trim(),
  };

  if (raw.destination !== undefined) {
    if (typeof raw.destination !== 'string' || raw.destination.includes('\0')) {
      throw new Error('Invalid destination path');
    }
    sanitized.destination = raw.destination;
  }

  if (raw.filename !== undefined) {
    if (
      typeof raw.filename !== 'string' ||
      raw.filename.includes('\0') ||
      raw.filename.includes('/') ||
      raw.filename.includes('\\')
    ) {
      throw new Error('Invalid output filename');
    }
    sanitized.filename = raw.filename;
  }

  if (raw.category !== undefined) {
    if (typeof raw.category !== 'string' || !VALID_CATEGORIES.has(raw.category as MediaCategory)) {
      throw new Error('Invalid download category');
    }
    sanitized.category = raw.category as MediaCategory;
  }

  if (raw.maxConnections !== undefined) {
    if (typeof raw.maxConnections !== 'number' || !Number.isFinite(raw.maxConnections)) {
      throw new Error('Invalid maxConnections');
    }
    sanitized.maxConnections = Math.min(16, Math.max(1, Math.floor(raw.maxConnections)));
  }

  if (raw.maxSpeedLimitKbps !== undefined) {
    if (typeof raw.maxSpeedLimitKbps !== 'number' || !Number.isFinite(raw.maxSpeedLimitKbps)) {
      throw new Error('Invalid maxSpeedLimitKbps');
    }
    sanitized.maxSpeedLimitKbps = Math.max(0, Math.floor(raw.maxSpeedLimitKbps));
  }

  if (raw.maxRetries !== undefined) {
    if (typeof raw.maxRetries !== 'number' || !Number.isFinite(raw.maxRetries)) {
      throw new Error('Invalid maxRetries');
    }
    sanitized.maxRetries = Math.min(10, Math.max(1, Math.floor(raw.maxRetries)));
  }

  if (raw.priority !== undefined) {
    if (typeof raw.priority !== 'number' || !Number.isFinite(raw.priority)) {
      throw new Error('Invalid priority');
    }
    sanitized.priority = Math.floor(raw.priority);
  }

  if (raw.startImmediately !== undefined) {
    if (typeof raw.startImmediately !== 'boolean') {
      throw new Error('Invalid startImmediately flag');
    }
    sanitized.startImmediately = raw.startImmediately;
  }

  return sanitized;
}

export function validateOrderedIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) {
    throw new Error('Expected array of download IDs');
  }
  if (ids.length > 5000) {
    throw new Error('Too many download IDs in batch request');
  }
  return ids.map((item) => validateId(item));
}

export function validateBulkIds(ids: unknown): string[] {
  const validated = validateOrderedIds(ids);
  if (validated.length === 0) {
    throw new Error('At least one download ID is required');
  }
  return Array.from(new Set(validated));
}

export function validateSettingsPatch(input: unknown): Partial<AppSettings> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid settings payload');
  }
  const raw = input as Record<string, unknown>;
  const patch: Partial<AppSettings> = {};

  if (raw.theme !== undefined) {
    if (typeof raw.theme !== 'string' || !VALID_THEMES.has(raw.theme)) {
      throw new Error('Invalid theme value');
    }
    patch.theme = raw.theme as AppSettings['theme'];
  }
  if (raw.language !== undefined) {
    if (typeof raw.language !== 'string' || !VALID_LANGUAGES.has(raw.language)) {
      throw new Error('Invalid language value');
    }
    patch.language = raw.language as AppSettings['language'];
  }
  if (raw.downloadDir !== undefined) {
    if (typeof raw.downloadDir !== 'string' || raw.downloadDir.trim().length === 0 || raw.downloadDir.includes('\0')) {
      throw new Error('Invalid download directory');
    }
    patch.downloadDir = raw.downloadDir.trim();
  }
  if (raw.maxConcurrentDownloads !== undefined) {
    if (typeof raw.maxConcurrentDownloads !== 'number' || !Number.isFinite(raw.maxConcurrentDownloads)) {
      throw new Error('Invalid maxConcurrentDownloads');
    }
    patch.maxConcurrentDownloads = Math.min(20, Math.max(1, Math.floor(raw.maxConcurrentDownloads)));
  }
  if (raw.maxDownloadSpeedKbps !== undefined) {
    if (typeof raw.maxDownloadSpeedKbps !== 'number' || !Number.isFinite(raw.maxDownloadSpeedKbps)) {
      throw new Error('Invalid maxDownloadSpeedKbps');
    }
    patch.maxDownloadSpeedKbps = Math.max(0, Math.floor(raw.maxDownloadSpeedKbps));
  }
  if (raw.maxUploadSpeedKbps !== undefined) {
    if (typeof raw.maxUploadSpeedKbps !== 'number' || !Number.isFinite(raw.maxUploadSpeedKbps)) {
      throw new Error('Invalid maxUploadSpeedKbps');
    }
    patch.maxUploadSpeedKbps = Math.max(0, Math.floor(raw.maxUploadSpeedKbps));
  }
  if (raw.activeBandwidthProfileId !== undefined) {
    if (typeof raw.activeBandwidthProfileId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(raw.activeBandwidthProfileId.trim())) {
      throw new Error('Invalid activeBandwidthProfileId');
    }
    patch.activeBandwidthProfileId = raw.activeBandwidthProfileId.trim();
  }
  if (raw.autoStartDownloads !== undefined) {
    if (typeof raw.autoStartDownloads !== 'boolean') {
      throw new Error('Invalid autoStartDownloads');
    }
    patch.autoStartDownloads = raw.autoStartDownloads;
  }
  if (raw.notifyOnComplete !== undefined) {
    if (typeof raw.notifyOnComplete !== 'boolean') {
      throw new Error('Invalid notifyOnComplete');
    }
    patch.notifyOnComplete = raw.notifyOnComplete;
  }
  if (raw.notifyOnFail !== undefined) {
    if (typeof raw.notifyOnFail !== 'boolean') {
      throw new Error('Invalid notifyOnFail');
    }
    patch.notifyOnFail = raw.notifyOnFail;
  }
  if (raw.minimizeToTray !== undefined) {
    if (typeof raw.minimizeToTray !== 'boolean') {
      throw new Error('Invalid minimizeToTray');
    }
    patch.minimizeToTray = raw.minimizeToTray;
  }
  if (raw.closeToTrayConfirmed !== undefined) {
    if (typeof raw.closeToTrayConfirmed !== 'boolean') {
      throw new Error('Invalid closeToTrayConfirmed');
    }
    patch.closeToTrayConfirmed = raw.closeToTrayConfirmed;
  }
  if (raw.aria2BinaryPath !== undefined) {
    if (typeof raw.aria2BinaryPath !== 'string' || raw.aria2BinaryPath.includes('\0')) {
      throw new Error('Invalid aria2BinaryPath');
    }
    patch.aria2BinaryPath = raw.aria2BinaryPath.trim();
  }
  if (raw.browserHomePage !== undefined) {
    if (typeof raw.browserHomePage !== 'string' || raw.browserHomePage.includes('\0') || raw.browserHomePage.length > 2048) {
      throw new Error('Invalid browserHomePage');
    }
    const home = raw.browserHomePage.trim();
    if (home && home !== 'about:blank' && !isAllowedBrowserNavigationUrl(home)) {
      throw new Error('browserHomePage must be about:blank or a valid http:// / https:// URL');
    }
    patch.browserHomePage = home || 'https://archive.org';
  }
  if (raw.browserSearchEngine !== undefined) {
    if (typeof raw.browserSearchEngine !== 'string' || !VALID_SEARCH_ENGINES.has(raw.browserSearchEngine as BrowserSearchEngine)) {
      throw new Error('Invalid browserSearchEngine value');
    }
    patch.browserSearchEngine = raw.browserSearchEngine as BrowserSearchEngine;
  }

  return patch;
}

export function validateBrowserBounds(bounds: unknown): BrowserBounds {
  if (!bounds || typeof bounds !== 'object' || Array.isArray(bounds)) {
    throw new Error('Invalid browser bounds payload');
  }
  const raw = bounds as Record<string, unknown>;
  const fields: (keyof BrowserBounds)[] = ['x', 'y', 'width', 'height'];
  const result: Record<string, number> = {};
  for (const key of fields) {
    const val = raw[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      throw new Error(`Invalid bounds.${key}`);
    }
    result[key] = Math.max(0, Math.round(val));
  }
  return result as unknown as BrowserBounds;
}

export function validateBookmarkInput(input: unknown): { url: string; title: string; favicon?: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid bookmark payload');
  }
  const raw = input as Record<string, unknown>;
  if (typeof raw.url !== 'string' || raw.url.length > 4096 || !isAllowedBrowserNavigationUrl(raw.url)) {
    throw new Error('Bookmarks must use a valid http:// or https:// URL');
  }
  if (raw.title !== undefined && (typeof raw.title !== 'string' || raw.title.length > 512)) {
    throw new Error('Invalid bookmark title');
  }
  if (raw.favicon !== undefined && (typeof raw.favicon !== 'string' || raw.favicon.length > 2048)) {
    throw new Error('Invalid bookmark favicon');
  }
  return {
    url: raw.url.trim(),
    title: (typeof raw.title === 'string' && raw.title.trim()) || raw.url.trim(),
    favicon: typeof raw.favicon === 'string' ? raw.favicon.trim() : '',
  };
}

export function validateCreateTorrentInput(input: unknown): CreateTorrentInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid torrent payload');
  }
  const raw = input as Record<string, unknown>;
  if (raw.sourceType !== 'magnet' && raw.sourceType !== 'torrent') {
    throw new Error('Invalid torrent sourceType');
  }

  const sanitized: CreateTorrentInput = {
    sourceType: raw.sourceType,
  };

  if (raw.sourceType === 'magnet') {
    if (
      typeof raw.magnetUri !== 'string' ||
      raw.magnetUri.trim().length === 0 ||
      raw.magnetUri.length > 8192
    ) {
      throw new Error('Invalid magnet URI');
    }
    sanitized.magnetUri = raw.magnetUri.trim();
  } else {
    if (
      typeof raw.torrentToken !== 'string' ||
      !/^[a-zA-Z0-9-]{8,128}$/.test(raw.torrentToken.trim())
    ) {
      throw new Error('Invalid torrent token');
    }
    sanitized.torrentToken = raw.torrentToken.trim();
  }

  if (raw.destination !== undefined) {
    if (typeof raw.destination !== 'string' || raw.destination.includes('\0')) {
      throw new Error('Invalid destination path');
    }
    sanitized.destination = raw.destination;
  }

  if (raw.maxSpeedLimitKbps !== undefined) {
    if (typeof raw.maxSpeedLimitKbps !== 'number' || !Number.isFinite(raw.maxSpeedLimitKbps)) {
      throw new Error('Invalid maxSpeedLimitKbps');
    }
    sanitized.maxSpeedLimitKbps = Math.max(0, Math.floor(raw.maxSpeedLimitKbps));
  }

  if (raw.maxUploadLimitKbps !== undefined) {
    if (typeof raw.maxUploadLimitKbps !== 'number' || !Number.isFinite(raw.maxUploadLimitKbps)) {
      throw new Error('Invalid maxUploadLimitKbps');
    }
    sanitized.maxUploadLimitKbps = Math.max(0, Math.floor(raw.maxUploadLimitKbps));
  }

  if (raw.seedRatio !== undefined) {
    if (typeof raw.seedRatio !== 'number' || !Number.isFinite(raw.seedRatio) || raw.seedRatio < 0) {
      throw new Error('Invalid seedRatio');
    }
    sanitized.seedRatio = raw.seedRatio;
  }

  if (raw.seedTimeMinutes !== undefined) {
    if (
      typeof raw.seedTimeMinutes !== 'number' ||
      !Number.isFinite(raw.seedTimeMinutes) ||
      raw.seedTimeMinutes < 0
    ) {
      throw new Error('Invalid seedTimeMinutes');
    }
    sanitized.seedTimeMinutes = Math.floor(raw.seedTimeMinutes);
  }

  if (raw.selectedFileIndices !== undefined) {
    if (!Array.isArray(raw.selectedFileIndices)) {
      throw new Error('Invalid selectedFileIndices');
    }
    sanitized.selectedFileIndices = raw.selectedFileIndices.map((idx) => {
      if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 1) {
        throw new Error('Invalid torrent file index');
      }
      return idx;
    });
  }

  if (raw.startImmediately !== undefined) {
    if (typeof raw.startImmediately !== 'boolean') {
      throw new Error('Invalid startImmediately flag');
    }
    sanitized.startImmediately = raw.startImmediately;
  }

  if (raw.priority !== undefined) {
    if (typeof raw.priority !== 'number' || !Number.isFinite(raw.priority)) {
      throw new Error('Invalid priority');
    }
    sanitized.priority = Math.floor(raw.priority);
  }

  return sanitized;
}

export function validateUpdateTorrentOptionsInput(input: unknown): UpdateTorrentOptionsInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid torrent options payload');
  }
  const raw = input as Record<string, unknown>;
  const patch: UpdateTorrentOptionsInput = {};

  if (raw.maxSpeedLimitKbps !== undefined) {
    if (typeof raw.maxSpeedLimitKbps !== 'number' || !Number.isFinite(raw.maxSpeedLimitKbps)) {
      throw new Error('Invalid maxSpeedLimitKbps');
    }
    patch.maxSpeedLimitKbps = Math.max(0, Math.floor(raw.maxSpeedLimitKbps));
  }
  if (raw.maxUploadLimitKbps !== undefined) {
    if (typeof raw.maxUploadLimitKbps !== 'number' || !Number.isFinite(raw.maxUploadLimitKbps)) {
      throw new Error('Invalid maxUploadLimitKbps');
    }
    patch.maxUploadLimitKbps = Math.max(0, Math.floor(raw.maxUploadLimitKbps));
  }
  if (raw.seedRatio !== undefined) {
    if (typeof raw.seedRatio !== 'number' || !Number.isFinite(raw.seedRatio) || raw.seedRatio < 0) {
      throw new Error('Invalid seedRatio');
    }
    patch.seedRatio = raw.seedRatio;
  }
  if (raw.seedTimeMinutes !== undefined) {
    if (
      typeof raw.seedTimeMinutes !== 'number' ||
      !Number.isFinite(raw.seedTimeMinutes) ||
      raw.seedTimeMinutes < 0
    ) {
      throw new Error('Invalid seedTimeMinutes');
    }
    patch.seedTimeMinutes = Math.floor(raw.seedTimeMinutes);
  }

  return patch;
}

export function validateUpdateDownloadLimitsInput(input: unknown): UpdateDownloadLimitsInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid download limits payload');
  }
  const raw = input as Record<string, unknown>;
  const patch: UpdateDownloadLimitsInput = {};
  if (raw.maxSpeedLimitKbps !== undefined) {
    if (typeof raw.maxSpeedLimitKbps !== 'number' || !Number.isFinite(raw.maxSpeedLimitKbps) || raw.maxSpeedLimitKbps < 0) {
      throw new Error('Invalid maxSpeedLimitKbps');
    }
    patch.maxSpeedLimitKbps = Math.floor(raw.maxSpeedLimitKbps);
  }
  if (raw.maxUploadLimitKbps !== undefined) {
    if (typeof raw.maxUploadLimitKbps !== 'number' || !Number.isFinite(raw.maxUploadLimitKbps) || raw.maxUploadLimitKbps < 0) {
      throw new Error('Invalid maxUploadLimitKbps');
    }
    patch.maxUploadLimitKbps = Math.floor(raw.maxUploadLimitKbps);
  }
  if (raw.maxConnections !== undefined) {
    if (typeof raw.maxConnections !== 'number' || !Number.isFinite(raw.maxConnections) || raw.maxConnections < 1) {
      throw new Error('Invalid maxConnections');
    }
    patch.maxConnections = Math.min(16, Math.floor(raw.maxConnections));
  }
  return patch;
}

export function validateCreateScheduleInput(input: unknown): CreateScheduleInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid schedule payload');
  }
  const raw = input as Record<string, unknown>;
  if (typeof raw.url !== 'string' || !raw.url.trim() || raw.url.length > 8192) {
    throw new Error('Invalid scheduled URL or magnet URI');
  }
  if (typeof raw.scheduledAt !== 'string' || !raw.scheduledAt.trim()) {
    throw new Error('Invalid scheduledAt timestamp');
  }

  const sanitized: CreateScheduleInput = {
    url: raw.url.trim(),
    scheduledAt: raw.scheduledAt.trim(),
  };

  if (raw.name !== undefined) {
    if (typeof raw.name !== 'string' || raw.name.includes('\0')) throw new Error('Invalid schedule name');
    sanitized.name = raw.name.trim().slice(0, 256);
  }
  if (raw.filename !== undefined) {
    if (typeof raw.filename !== 'string' || raw.filename.includes('\0') || raw.filename.includes('..')) {
      throw new Error('Invalid filename');
    }
    sanitized.filename = raw.filename.trim();
  }
  if (raw.destination !== undefined) {
    if (typeof raw.destination !== 'string' || raw.destination.includes('\0')) {
      throw new Error('Invalid destination');
    }
    sanitized.destination = raw.destination.trim();
  }
  if (raw.category !== undefined) {
    if (typeof raw.category !== 'string' || !VALID_CATEGORIES.has(raw.category as MediaCategory)) {
      throw new Error('Invalid category');
    }
    sanitized.category = raw.category as MediaCategory;
  }
  if (raw.maxConnections !== undefined) {
    if (typeof raw.maxConnections !== 'number' || !Number.isFinite(raw.maxConnections)) {
      throw new Error('Invalid maxConnections');
    }
    sanitized.maxConnections = Math.min(16, Math.max(1, Math.floor(raw.maxConnections)));
  }
  if (raw.maxSpeedLimitKbps !== undefined) {
    if (typeof raw.maxSpeedLimitKbps !== 'number' || !Number.isFinite(raw.maxSpeedLimitKbps) || raw.maxSpeedLimitKbps < 0) {
      throw new Error('Invalid maxSpeedLimitKbps');
    }
    sanitized.maxSpeedLimitKbps = Math.floor(raw.maxSpeedLimitKbps);
  }
  if (raw.maxUploadLimitKbps !== undefined) {
    if (typeof raw.maxUploadLimitKbps !== 'number' || !Number.isFinite(raw.maxUploadLimitKbps) || raw.maxUploadLimitKbps < 0) {
      throw new Error('Invalid maxUploadLimitKbps');
    }
    sanitized.maxUploadLimitKbps = Math.floor(raw.maxUploadLimitKbps);
  }
  if (raw.maxRetries !== undefined) {
    if (typeof raw.maxRetries !== 'number' || !Number.isFinite(raw.maxRetries)) {
      throw new Error('Invalid maxRetries');
    }
    sanitized.maxRetries = Math.min(10, Math.max(0, Math.floor(raw.maxRetries)));
  }

  return sanitized;
}

export function validateUpdateScheduleInput(input: unknown): UpdateScheduleInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid schedule update payload');
  }
  const raw = input as Record<string, unknown>;
  const patch: UpdateScheduleInput = {};

  if (raw.name !== undefined) {
    if (typeof raw.name !== 'string' || raw.name.includes('\0')) throw new Error('Invalid schedule name');
    patch.name = raw.name.trim().slice(0, 256);
  }
  if (raw.filename !== undefined) {
    if (typeof raw.filename !== 'string' || raw.filename.includes('\0') || raw.filename.includes('..')) {
      throw new Error('Invalid filename');
    }
    patch.filename = raw.filename.trim();
  }
  if (raw.destination !== undefined) {
    if (typeof raw.destination !== 'string' || raw.destination.includes('\0')) {
      throw new Error('Invalid destination');
    }
    patch.destination = raw.destination.trim();
  }
  if (raw.scheduledAt !== undefined) {
    if (typeof raw.scheduledAt !== 'string' || !raw.scheduledAt.trim()) {
      throw new Error('Invalid scheduledAt timestamp');
    }
    patch.scheduledAt = raw.scheduledAt.trim();
  }
  if (raw.maxConnections !== undefined) {
    if (typeof raw.maxConnections !== 'number' || !Number.isFinite(raw.maxConnections)) {
      throw new Error('Invalid maxConnections');
    }
    patch.maxConnections = Math.min(16, Math.max(1, Math.floor(raw.maxConnections)));
  }
  if (raw.maxSpeedLimitKbps !== undefined) {
    if (typeof raw.maxSpeedLimitKbps !== 'number' || !Number.isFinite(raw.maxSpeedLimitKbps) || raw.maxSpeedLimitKbps < 0) {
      throw new Error('Invalid maxSpeedLimitKbps');
    }
    patch.maxSpeedLimitKbps = Math.floor(raw.maxSpeedLimitKbps);
  }
  if (raw.maxUploadLimitKbps !== undefined) {
    if (typeof raw.maxUploadLimitKbps !== 'number' || !Number.isFinite(raw.maxUploadLimitKbps) || raw.maxUploadLimitKbps < 0) {
      throw new Error('Invalid maxUploadLimitKbps');
    }
    patch.maxUploadLimitKbps = Math.floor(raw.maxUploadLimitKbps);
  }
  return patch;
}

export function validateBandwidthProfileInput(
  input: unknown,
  requireName: true
): CreateBandwidthProfileInput;
export function validateBandwidthProfileInput(
  input: unknown,
  requireName: false
): UpdateBandwidthProfileInput;
export function validateBandwidthProfileInput(
  input: unknown,
  requireName: boolean
): CreateBandwidthProfileInput | UpdateBandwidthProfileInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid bandwidth profile payload');
  }
  const raw = input as Record<string, unknown>;
  const result: UpdateBandwidthProfileInput = {};

  if (requireName || raw.name !== undefined) {
    if (typeof raw.name !== 'string' || !raw.name.trim() || raw.name.trim().length > 64) {
      throw new Error('Bandwidth profile name must be between 1 and 64 characters');
    }
    result.name = raw.name.trim();
  }
  if (requireName || raw.maxDownloadKbps !== undefined) {
    if (typeof raw.maxDownloadKbps !== 'number' || !Number.isFinite(raw.maxDownloadKbps) || raw.maxDownloadKbps < 0) {
      throw new Error('Invalid maxDownloadKbps');
    }
    result.maxDownloadKbps = Math.floor(raw.maxDownloadKbps);
  }
  if (requireName || raw.maxUploadKbps !== undefined) {
    if (typeof raw.maxUploadKbps !== 'number' || !Number.isFinite(raw.maxUploadKbps) || raw.maxUploadKbps < 0) {
      throw new Error('Invalid maxUploadKbps');
    }
    result.maxUploadKbps = Math.floor(raw.maxUploadKbps);
  }
  if (raw.maxConnections !== undefined) {
    if (typeof raw.maxConnections !== 'number' || !Number.isFinite(raw.maxConnections) || raw.maxConnections < 0) {
      throw new Error('Invalid maxConnections');
    }
    result.maxConnections = Math.min(16, Math.floor(raw.maxConnections));
  }

  return result;
}

export interface IpcRegistrationDeps {
  authorization: IpcAuthorization;
  ipcMain: IpcMain;
  getDownloadService: () => DownloadService | null;
  getBrowserManager?: () => BrowserManager | null;
  getSchedulerService?: () => DownloadSchedulerService | null;
  getBandwidthService?: () => BandwidthService | null;
  getTrayManager?: () => TrayManager | null;
  getDb: () => DatabaseService;
  loadSettings: () => AppSettings;
  saveSettings: (settings: Partial<AppSettings>) => boolean | Promise<boolean>;
  windowControls: {
    minimize: () => void;
    maximize: () => void;
    close: () => void;
    isMaximized: () => boolean;
    selectDirectory: () => Promise<string | null>;
    selectTorrentFile?: () => Promise<string | null>;
  };
  shellControls: {
    openExternal: (url: string) => Promise<void>;
    openPath: (filePath: string) => Promise<string>;
    showItemInFolder: (filePath: string) => void;
  };
}

export interface IpcAuthorization {
  getTrustedWebContents: () => WebContents | null;
  rendererUrl: string;
  mode: 'production' | 'development';
}

export function isTrustedIpcSenderUrl(
  url: string, expectedUrl: string, mode: IpcAuthorization['mode']
): boolean {
  try {
    const parsed = new URL(url);
    const expected = new URL(expectedUrl);
    if (mode === 'production') {
      if (expected.protocol !== 'file:' || parsed.protocol !== 'file:') return false;
    } else if (
      !['http:', 'https:'].includes(expected.protocol) ||
      !['localhost', '127.0.0.1', '[::1]'].includes(expected.hostname)
    ) return false;
    // Hash-only app navigation is safe; path, host, port, query and credentials must match.
    parsed.hash = ''; expected.hash = '';
    return parsed.href === expected.href;
  } catch { return false; }
}

export function assertTrustedIpcSender(event: unknown, authorization: IpcAuthorization): void {
  const evt = event as Partial<IpcMainInvokeEvent> | undefined;
  const trusted = authorization.getTrustedWebContents();
  if (!trusted || trusted.isDestroyed() || evt?.sender !== trusted ||
      !evt.senderFrame || evt.senderFrame !== trusted.mainFrame ||
      !isTrustedIpcSenderUrl(evt.senderFrame.url, authorization.rendererUrl, authorization.mode)) {
    throw new Error('Unauthorized IPC sender: expected application window and trusted main frame');
  }
}

export function registerIpcHandlers(deps: IpcRegistrationDeps): void {
  const ipcMain: IpcMain = {
    ...deps.ipcMain,
    handle: (channel, listener) =>
      deps.ipcMain.handle(channel, (event, ...args) => {
        assertTrustedIpcSender(event, deps.authorization);
        return listener(event, ...args);
      }),
  } as IpcMain;

  // Window IPC
  ipcMain.handle('window:minimize', () => deps.windowControls.minimize());
  ipcMain.handle('window:maximize', () => deps.windowControls.maximize());
  ipcMain.handle('window:close', () => deps.windowControls.close());
  ipcMain.handle('window:isMaximized', () => deps.windowControls.isMaximized());

  // Shell & System IPC
  ipcMain.handle('shell:openExternal', async (_event, url: unknown) => {
    if (typeof url !== 'string') throw new Error('Invalid URL');
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Only HTTP/HTTPS external links are allowed');
    }
    await deps.shellControls.openExternal(parsed.toString());
  });

  ipcMain.handle('system:getInfo', (): SystemInfo => ({
    platform: process.platform as 'linux' | 'win32' | 'darwin',
    arch: process.arch,
    version: os.release(),
    hostname: os.hostname(),
  }));

  ipcMain.handle('system:getStorageInfo', async () => {
    const currentSettings = deps.loadSettings();
    const targetDir = currentSettings.downloadDir;
    let freeSpaceBytes = 0;
    let totalSpaceBytes = 0;

    try {
      if (fs.existsSync(targetDir) && fs.statfsSync) {
        const stats = fs.statfsSync(targetDir);
        freeSpaceBytes = stats.bavail * stats.bsize;
        totalSpaceBytes = stats.blocks * stats.bsize;
      }
    } catch {
      // Fallback gracefully
    }

    return {
      downloadDir: targetDir,
      freeSpaceBytes,
      totalSpaceBytes,
    };
  });

  ipcMain.handle('system:selectDirectory', () => deps.windowControls.selectDirectory());

  // Settings & Profile IPC
  ipcMain.handle('settings:get', () => deps.loadSettings());
  ipcMain.handle('settings:save', (_event, settings: unknown) => {
    const patch = validateSettingsPatch(settings);
    return deps.saveSettings(patch);
  });

  ipcMain.handle('profile:get', (): LocalProfile => deps.getDb().getProfile());
  ipcMain.handle('profile:save', (_event, profile: unknown): LocalProfile => {
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
      throw new Error('Invalid profile payload');
    }
    const raw = profile as Record<string, unknown>;
    const patch: Partial<Pick<LocalProfile, 'displayName' | 'avatarSeed' | 'avatar'>> = {};
    if (raw.displayName !== undefined) {
      if (typeof raw.displayName !== 'string') throw new Error('Invalid displayName');
      patch.displayName = raw.displayName.slice(0, 64);
    }
    if (raw.avatarSeed !== undefined) {
      if (typeof raw.avatarSeed !== 'string') throw new Error('Invalid avatarSeed');
      patch.avatarSeed = raw.avatarSeed.slice(0, 2);
    }
    if (raw.avatar !== undefined) {
      if (typeof raw.avatar !== 'string') throw new Error('Invalid avatar');
      patch.avatar = raw.avatar.slice(0, 2);
    }
    return deps.getDb().saveProfile(patch);
  });

  // Engine & Downloads IPC
  ipcMain.handle('engine:getStatus', () => {
    return (
      deps.getDownloadService()?.getEngineStatus() ?? {
        connected: false,
        version: 'aria2 (Not Initialized)',
        downloadSpeedBytes: 0,
        uploadSpeedBytes: 0,
        activeDownloads: 0,
        queuedDownloads: 0,
        stoppedDownloads: 0,
      }
    );
  });

  const requireService = (): DownloadService => {
    const svc = deps.getDownloadService();
    if (!svc) throw new Error('Download engine is not initialized');
    return svc;
  };

  ipcMain.handle('downloads:get', () => deps.getDownloadService()?.getDownloads() ?? []);
  ipcMain.handle('downloads:list', () => deps.getDownloadService()?.getDownloads() ?? []);

  ipcMain.handle('downloads:add', async (_event, input: unknown) => {
    const validated = validateCreateDownloadInput(input);
    return requireService().addDownload(validated);
  });
  ipcMain.handle('downloads:create', async (_event, input: unknown) => {
    const validated = validateCreateDownloadInput(input);
    return requireService().addDownload(validated);
  });

  ipcMain.handle('downloads:stats', () => {
    return (
      deps.getDownloadService()?.getStats() ?? {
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
      }
    );
  });

  ipcMain.handle('downloads:pause', async (_event, id: unknown) => {
    return requireService().pauseDownload(validateId(id));
  });

  ipcMain.handle('downloads:resume', async (_event, id: unknown) => {
    return requireService().resumeDownload(validateId(id));
  });

  ipcMain.handle('downloads:cancel', async (_event, id: unknown) => {
    return requireService().cancelDownload(validateId(id));
  });

  ipcMain.handle('downloads:retry', async (_event, id: unknown) => {
    return requireService().retryDownload(validateId(id));
  });

  ipcMain.handle('downloads:pauseAll', async () => {
    return requireService().pauseAllDownloads();
  });

  ipcMain.handle('downloads:resumeAll', async () => {
    return requireService().resumeAllDownloads();
  });

  ipcMain.handle('downloads:delete', async (_event, id: unknown, deleteFile = false) => {
    if (typeof deleteFile !== 'boolean') throw new Error('Invalid deleteFile flag');
    return requireService().removeDownloadRecord(validateId(id), deleteFile);
  });

  ipcMain.handle('downloads:bulkDelete', async (_event, ids: unknown) => {
    const validatedIds = validateBulkIds(ids);
    return requireService().bulkDeleteDownloads(validatedIds);
  });

  ipcMain.handle('downloads:bulkCancel', async (_event, ids: unknown) => {
    const validatedIds = validateBulkIds(ids);
    return requireService().bulkCancelDownloads(validatedIds);
  });

  ipcMain.handle('downloads:clearCompleted', () => {
    return requireService().clearCompletedDownloads();
  });

  ipcMain.handle('downloads:clearFailed', () => {
    return requireService().clearFailedDownloads();
  });

  ipcMain.handle('downloads:clearHistory', () => {
    return deps.getDownloadService()?.clearHistory() ?? 0;
  });

  ipcMain.handle('downloads:openFile', async (_event, id: unknown) => {
    const validId = validateId(id);
    const svc = deps.getDownloadService();
    if (!svc) return false;
    const item = svc.getDownloadById(validId);
    if (!item?.filePath || !path.isAbsolute(item.filePath) || !fs.existsSync(item.filePath)) {
      return false;
    }
    const errMsg = await deps.shellControls.openPath(item.filePath);
    return errMsg === '';
  });

  ipcMain.handle('downloads:revealInFolder', async (_event, id: unknown) => {
    const validId = validateId(id);
    const svc = deps.getDownloadService();
    if (!svc) return false;
    const item = svc.getDownloadById(validId);
    if (!item) return false;
    if (item.filePath && path.isAbsolute(item.filePath) && fs.existsSync(item.filePath)) {
      deps.shellControls.showItemInFolder(item.filePath);
      return true;
    }
    if (path.isAbsolute(item.destination) && fs.existsSync(item.destination)) {
      void deps.shellControls.openPath(item.destination);
      return true;
    }
    return false;
  });

  // Queue IPC
  ipcMain.handle('queue:getState', () => {
    return requireService().getQueueState();
  });

  ipcMain.handle('queue:pause', () => {
    return requireService().pauseQueue();
  });

  ipcMain.handle('queue:resume', async () => {
    return requireService().resumeQueue();
  });

  ipcMain.handle('queue:reorder', async (_event, orderedIds: unknown) => {
    return requireService().reorderQueue(validateOrderedIds(orderedIds));
  });

  ipcMain.handle('queue:setPriority', async (_event, id: unknown, priority: unknown) => {
    if (typeof priority !== 'number' || !Number.isFinite(priority)) {
      throw new Error('Invalid priority value');
    }
    return requireService().setQueuePriority(validateId(id), Math.floor(priority));
  });

  // Torrent IPC (Phase 03B)
  ipcMain.handle('torrent:previewMagnet', async (_event, magnetUri: unknown) => {
    if (typeof magnetUri !== 'string' || magnetUri.length > 8192) {
      throw new Error('Invalid magnet URI payload');
    }
    return requireService().previewMagnetUri(magnetUri);
  });

  ipcMain.handle('torrent:openFileDialog', async () => {
    const svc = requireService();
    if (!deps.windowControls.selectTorrentFile) {
      throw new Error('Torrent file picker is not available');
    }
    const selectedPath = await deps.windowControls.selectTorrentFile();
    if (!selectedPath) return null;
    return svc.previewTorrentFilePath(selectedPath);
  });

  ipcMain.handle('torrent:add', async (_event, input: unknown) => {
    const validated = validateCreateTorrentInput(input);
    return requireService().addTorrentDownload(validated);
  });

  ipcMain.handle('torrent:getDetails', async (_event, id: unknown) => {
    return requireService().getTorrentDetails(validateId(id));
  });

  ipcMain.handle('torrent:updateOptions', async (_event, id: unknown, options: unknown) => {
    const validId = validateId(id);
    const validOptions = validateUpdateTorrentOptionsInput(options);
    return requireService().updateTorrentOptions(validId, validOptions);
  });

  // Embedded Browser IPC (Phase 03C)
  const requireBrowser = (): BrowserManager => {
    const bm = deps.getBrowserManager?.();
    if (!bm) {
      throw new Error('Embedded browser manager is not initialized');
    }
    return bm;
  };

  ipcMain.handle('browser:getState', () => {
    return requireBrowser().getState();
  });

  ipcMain.handle('browser:createTab', async (_event, initialUrl?: unknown) => {
    if (initialUrl !== undefined && (typeof initialUrl !== 'string' || initialUrl.length > 4096)) {
      throw new Error('Invalid initialUrl');
    }
    return requireBrowser().createTab(initialUrl);
  });

  ipcMain.handle('browser:switchTab', (_event, tabId: unknown) => {
    return requireBrowser().switchTab(validateId(tabId));
  });

  ipcMain.handle('browser:closeTab', (_event, tabId: unknown) => {
    return requireBrowser().closeTab(validateId(tabId));
  });

  ipcMain.handle('browser:navigate', async (_event, tabId: unknown, urlOrQuery: unknown) => {
    const validTabId = validateId(tabId);
    if (typeof urlOrQuery !== 'string' || urlOrQuery.includes('\0') || urlOrQuery.length > 4096) {
      throw new Error('Invalid URL or search query');
    }
    return requireBrowser().navigate(validTabId, urlOrQuery);
  });

  ipcMain.handle('browser:goBack', (_event, tabId: unknown) => {
    return requireBrowser().goBack(validateId(tabId));
  });

  ipcMain.handle('browser:goForward', (_event, tabId: unknown) => {
    return requireBrowser().goForward(validateId(tabId));
  });

  ipcMain.handle('browser:reload', async (_event, tabId: unknown) => {
    return requireBrowser().reload(validateId(tabId));
  });

  ipcMain.handle('browser:stop', (_event, tabId: unknown) => {
    return requireBrowser().stop(validateId(tabId));
  });

  ipcMain.handle('browser:setBounds', (_event, bounds: unknown) => {
    requireBrowser().setBounds(validateBrowserBounds(bounds));
  });

  ipcMain.handle('browser:setVisible', (_event, visible: unknown) => {
    if (typeof visible !== 'boolean') {
      throw new Error('Invalid visible flag');
    }
    requireBrowser().setVisible(visible);
  });

  ipcMain.handle('browser:bookmarks:list', () => {
    return deps.getDb().listBookmarks();
  });

  ipcMain.handle('browser:bookmarks:add', (_event, input: unknown) => {
    const valid = validateBookmarkInput(input);
    return deps.getDb().addBookmark(valid);
  });

  ipcMain.handle('browser:bookmarks:remove', (_event, idOrUrl: unknown) => {
    if (typeof idOrUrl !== 'string' || !idOrUrl.trim() || idOrUrl.length > 4096) {
      throw new Error('Invalid bookmark identifier');
    }
    return deps.getDb().removeBookmark(idOrUrl);
  });

  ipcMain.handle('browser:history:list', (_event, limit?: unknown) => {
    const rawLimit =
      typeof limit === 'number' && Number.isFinite(limit) ? Math.floor(limit) : 200;
    const safeLimit = Math.max(1, Math.min(1000, rawLimit));
    return deps.getDb().listHistory(safeLimit);
  });

  ipcMain.handle('browser:history:clear', () => {
    return deps.getDb().clearBrowserHistory();
  });

  // Phase 03D Per-Download Limits, Scheduler, Bandwidth & Tray IPC
  ipcMain.handle('downloads:updateLimits', async (_event, id: unknown, limits: unknown) => {
    const validId = validateId(id);
    const validLimits = validateUpdateDownloadLimitsInput(limits);
    return requireService().updateDownloadLimits(validId, validLimits);
  });

  const requireScheduler = (): DownloadSchedulerService => {
    const svc = deps.getSchedulerService?.();
    if (!svc) throw new Error('Download scheduler is not initialized');
    return svc;
  };

  ipcMain.handle('scheduler:list', () => {
    return deps.getSchedulerService?.()?.listSchedules() ?? deps.getDb().listSchedules();
  });

  ipcMain.handle('scheduler:create', (_event, input: unknown) => {
    return requireScheduler().createSchedule(validateCreateScheduleInput(input));
  });

  ipcMain.handle('scheduler:update', (_event, id: unknown, input: unknown) => {
    return requireScheduler().updateSchedule(validateId(id), validateUpdateScheduleInput(input));
  });

  ipcMain.handle('scheduler:cancel', (_event, id: unknown) => {
    return requireScheduler().cancelSchedule(validateId(id));
  });

  const requireBandwidth = (): BandwidthService => {
    const svc = deps.getBandwidthService?.();
    if (!svc) throw new Error('Bandwidth service is not initialized');
    return svc;
  };

  ipcMain.handle('bandwidth:list', () => {
    return requireBandwidth().getSnapshot();
  });

  ipcMain.handle('bandwidth:create', (_event, input: unknown) => {
    return requireBandwidth().createProfile(validateBandwidthProfileInput(input, true));
  });

  ipcMain.handle('bandwidth:update', (_event, id: unknown, input: unknown) => {
    return requireBandwidth().updateProfile(validateId(id), validateBandwidthProfileInput(input, false));
  });

  ipcMain.handle('bandwidth:delete', (_event, id: unknown) => {
    return requireBandwidth().deleteProfile(validateId(id));
  });

  ipcMain.handle('bandwidth:activate', (_event, id: unknown) => {
    return requireBandwidth().activateProfile(validateId(id));
  });

  ipcMain.handle('tray:getStatus', () => {
    const settings = deps.loadSettings();
    return (
      deps.getTrayManager?.()?.getStatus() ?? {
        supported: false,
        active: false,
        minimizeToTray: Boolean(settings.minimizeToTray),
        closeToTrayConfirmed: Boolean(settings.closeToTrayConfirmed),
        error: null,
      }
    );
  });
}
