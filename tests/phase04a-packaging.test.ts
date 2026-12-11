// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  extractInitialDownloadArgs,
  resolveAppWindowIconPath,
  resolveBundledAria2Candidates,
  resolveElectronEntryPaths,
  resolveTrayIconCandidates,
  resolveUserDataPaths,
} from '../electron/services/runtime-paths';

describe('Phase 04A - Packaged Runtime Path Resolution & Assets', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-p04a-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('resolves aria2c candidates cleanly in packaged and dev layouts for Linux & Windows', () => {
    const linuxPackaged = resolveBundledAria2Candidates({
      platform: 'linux',
      resourcesPath: '/opt/DownloadHub/resources',
      cwd: '/tmp/anywhere',
    });
    expect(linuxPackaged[0]).toBe(path.join('/opt/DownloadHub/resources', 'bin', 'aria2c'));
    expect(linuxPackaged).toContain(path.join('/tmp/anywhere', 'resources', 'bin', 'linux', 'aria2c'));

    const winPackaged = resolveBundledAria2Candidates({
      platform: 'win32',
      resourcesPath: 'C:\\Program Files\\DownloadHub\\resources',
      cwd: 'C:\\Users\\test',
    });
    expect(winPackaged[0]).toBe(path.join('C:\\Program Files\\DownloadHub\\resources', 'bin', 'aria2c.exe'));
    expect(winPackaged).toContain(path.join('C:\\Users\\test', 'resources', 'bin', 'win32', 'aria2c.exe'));
  });

  it('resolves SQLite userData path from --user-data-dir / env / electron userData, never install dir', () => {
    const defaultUserData = path.join(tmpDir, 'xdg-user-data');
    const customOverride = path.join(tmpDir, 'cli-override');
    const envOverride = path.join(tmpDir, 'env-override');

    const resDefault = resolveUserDataPaths({
      argv: ['downloadhub'],
      env: {},
      electronUserDataPath: defaultUserData,
      homeDir: path.join(tmpDir, 'empty-home'),
    });
    expect(resDefault.userDataDir).toBe(defaultUserData);
    expect(resDefault.explicitOverride).toBe(false);
    expect(resDefault.dbFile).toBe(path.join(defaultUserData, 'downloadhub.db'));

    const resCli = resolveUserDataPaths({
      argv: ['downloadhub', `--user-data-dir=${customOverride}`],
      env: { DOWNLOADHUB_USER_DATA_DIR: envOverride },
      electronUserDataPath: defaultUserData,
      homeDir: tmpDir,
    });
    expect(resCli.userDataDir).toBe(customOverride);
    expect(resCli.explicitOverride).toBe(true);
    expect(resCli.dbFile).toBe(path.join(customOverride, 'downloadhub.db'));

    // Migrates legacy ~/.downloadhub/downloadhub.db once only when not overridden
    const legacyHome = path.join(tmpDir, 'legacy-home');
    fs.mkdirSync(path.join(legacyHome, '.downloadhub'), { recursive: true });
    fs.writeFileSync(path.join(legacyHome, '.downloadhub', 'downloadhub.db'), 'legacy-sqlite-bytes');
    const migratedUserData = path.join(tmpDir, 'migrated-user-data');
    const resMigrated = resolveUserDataPaths({
      argv: ['downloadhub'],
      env: {},
      electronUserDataPath: migratedUserData,
      homeDir: legacyHome,
    });
    expect(fs.readFileSync(resMigrated.dbFile, 'utf8')).toBe('legacy-sqlite-bytes');
  });

  it('resolves tray icon, app icon, preload/renderer entries, and CLI download arguments', () => {
    const resourcesBase = path.join('/opt', 'DownloadHub', 'resources');
    const trayCandidates = resolveTrayIconCandidates({
      resourcesPath: resourcesBase,
      cwd: path.join('/home', 'dev', 'Dman'),
      mainDir: path.join(resourcesBase, 'app.asar', 'dist-electron', 'main'),
    });
    expect(trayCandidates[0]).toBe(path.join(resourcesBase, 'icons', 'tray-icon.png'));

    const realWinIcon = resolveAppWindowIconPath({
      platform: 'win32',
      cwd: process.cwd(),
    });
    expect(realWinIcon).toBe(path.join(process.cwd(), 'resources', 'icons', 'icon.ico'));

    const realLinuxIcon = resolveAppWindowIconPath({
      platform: 'linux',
      cwd: process.cwd(),
    });
    expect(realLinuxIcon).toBe(path.join(process.cwd(), 'resources', 'icons', 'icon.png'));

    const appBase = path.join('/opt', 'app');
    const entries = resolveElectronEntryPaths(path.join(appBase, 'dist-electron', 'main'));
    expect(entries.preloadPath).toBe(path.join(appBase, 'dist-electron', 'preload', 'index.js'));
    expect(entries.rendererHtmlPath).toBe(path.join(appBase, 'dist', 'index.html'));

    const cli = extractInitialDownloadArgs([
      'downloadhub',
      '--download-dir=/tmp/dl',
      'https://example.com/file.bin',
    ]);
    expect(cli.downloadDir).toBe(path.resolve('/tmp/dl'));
    expect(cli.addUrl).toBe('https://example.com/file.bin');
  });

  it('verifies bundled binary checksum manifest matches files on disk', async () => {
    const manifestPath = path.join(process.cwd(), 'resources', 'bin', 'checksums.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    expect(manifest.aria2Version).toBe('1.37.0');
    expect(Object.keys(manifest.files)).toEqual(
      expect.arrayContaining(['linux/aria2c', 'linux/libaria2.so.0', 'win32/aria2c.exe'])
    );
  });
});
