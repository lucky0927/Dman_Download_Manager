// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  REQUIRED_ARIA2_LICENSE_FILES,
  verifyBundledAssets,
} from '../scripts/verify-checksums.mjs';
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
    const legacy = new Database(path.join(legacyHome, '.downloadhub', 'downloadhub.db'));
    legacy.exec("CREATE TABLE sentinel (value TEXT); INSERT INTO sentinel VALUES ('preserved')");
    legacy.close();
    const migratedUserData = path.join(tmpDir, 'migrated-user-data');
    const resMigrated = resolveUserDataPaths({
      argv: ['downloadhub'],
      env: {},
      electronUserDataPath: migratedUserData,
      homeDir: legacyHome,
    });
    const migrated = new Database(resMigrated.dbFile, { readonly: true });
    expect(migrated.prepare('SELECT value FROM sentinel').pluck().get()).toBe('preserved');
    migrated.close();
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

    const silentLogger = { log: () => {}, error: () => {} };
    const hostResult = verifyBundledAssets({
      rootDir: process.cwd(),
      platform: process.platform,
      logger: silentLogger,
    });
    expect(hostResult).toEqual({ ok: true, verifiedCount: 3, errors: [] });

    const winCompatResult = verifyBundledAssets({
      rootDir: process.cwd(),
      platform: 'win32',
      logger: silentLogger,
    });
    expect(winCompatResult).toEqual({ ok: true, verifiedCount: 3, errors: [] });
  });

  function createChecksumBundleFixture(baseDir: string, options: { linuxMode?: number } = {}) {
    const binDir = path.join(baseDir, 'resources', 'bin');
    const licDir = path.join(baseDir, 'resources', 'licenses', 'aria2');
    fs.mkdirSync(path.join(binDir, 'linux'), { recursive: true });
    fs.mkdirSync(path.join(binDir, 'win32'), { recursive: true });
    fs.mkdirSync(licDir, { recursive: true });

    const fixtures: Record<string, Buffer> = {
      'linux/aria2c': Buffer.from('#!/bin/sh\necho aria2c-linux-test\n'),
      'linux/libaria2.so.0': Buffer.from('ELF-libaria2-test-payload'),
      'win32/aria2c.exe': Buffer.from('MZ-aria2c-win32-test-payload'),
    };

    const manifestFiles: Record<string, { sha256: string; sizeBytes: number }> = {};
    for (const [relPath, content] of Object.entries(fixtures)) {
      const target = path.join(binDir, relPath);
      fs.writeFileSync(target, content);
      manifestFiles[relPath] = {
        sha256: crypto.createHash('sha256').update(content).digest('hex'),
        sizeBytes: content.length,
      };
    }

    fs.chmodSync(path.join(binDir, 'linux', 'aria2c'), options.linuxMode ?? 0o755);
    fs.writeFileSync(
      path.join(binDir, 'checksums.json'),
      JSON.stringify({ aria2Version: '1.37.0', files: manifestFiles }, null, 2)
    );

    for (const lic of REQUIRED_ARIA2_LICENSE_FILES) {
      fs.writeFileSync(path.join(licDir, lic), `License fixture: ${lic}\n`);
    }

    return { binDir, licDir, manifestFiles };
  }

  function statWithLinuxBinaryMode(linuxBinaryPath: string, mode: number) {
    return (filePath: string) => {
      const realStat = fs.statSync(filePath);
      if (path.resolve(filePath) === path.resolve(linuxBinaryPath)) {
        return { size: realStat.size, mode };
      }
      return realStat;
    };
  }

  it('enforces Linux execute permission on linux/aria2c while allowing Windows non-POSIX mode checks', () => {
    const silentLogger = { log: () => {}, error: () => {} };
    const { binDir } = createChecksumBundleFixture(tmpDir, { linuxMode: 0o755 });
    const linuxAria2 = path.join(binDir, 'linux', 'aria2c');

    // Linux branch with executable mode passes regardless of host OS filesystem
    const linuxValid = verifyBundledAssets({
      rootDir: tmpDir,
      platform: 'linux',
      statFile: statWithLinuxBinaryMode(linuxAria2, 0o100755),
      logger: silentLogger,
    });
    expect(linuxValid).toEqual({ ok: true, verifiedCount: 3, errors: [] });

    // Linux branch strictly rejects non-executable mode (100644 / Windows-style 100666)
    for (const nonExecMode of [0o100644, 0o100666]) {
      const linuxNonExec = verifyBundledAssets({
        rootDir: tmpDir,
        platform: 'linux',
        statFile: statWithLinuxBinaryMode(linuxAria2, nonExecMode),
        logger: silentLogger,
      });
      expect(linuxNonExec.ok).toBe(false);
      expect(linuxNonExec.errors.some((e) => e.includes('PERMISSION ERROR: linux/aria2c is not executable'))).toBe(
        true
      );
    }

    // Windows branch skips only the POSIX execute-bit check on linux/aria2c while hashing all 3 files
    fs.chmodSync(linuxAria2, 0o644);
    const winResult = verifyBundledAssets({
      rootDir: tmpDir,
      platform: 'win32',
      statFile: statWithLinuxBinaryMode(linuxAria2, 0o100666),
      logger: silentLogger,
    });
    expect(winResult).toEqual({ ok: true, verifiedCount: 3, errors: [] });
  });

  it('detects genuinely corrupted SHA-256 checksums for aria2c.exe and linux/aria2c on both OSes', () => {
    const silentLogger = { log: () => {}, error: () => {} };
    const { binDir } = createChecksumBundleFixture(tmpDir, { linuxMode: 0o755 });

    // Mutate bytes keeping exact same length so SHA-256 verification itself catches tampering
    const winExe = path.join(binDir, 'win32', 'aria2c.exe');
    const winBytes = fs.readFileSync(winExe);
    winBytes[winBytes.length - 1] ^= 0xff;
    fs.writeFileSync(winExe, winBytes);

    const linuxBin = path.join(binDir, 'linux', 'aria2c');
    const linuxBytes = fs.readFileSync(linuxBin);
    linuxBytes[linuxBytes.length - 1] ^= 0xff;
    fs.writeFileSync(linuxBin, linuxBytes);

    const linuxRes = verifyBundledAssets({
      rootDir: tmpDir,
      platform: 'linux',
      statFile: statWithLinuxBinaryMode(linuxBin, 0o100755),
      logger: silentLogger,
    });
    expect(linuxRes.ok).toBe(false);
    expect(linuxRes.errors.some((e) => e.includes('CHECKSUM MISMATCH: win32/aria2c.exe'))).toBe(true);
    expect(linuxRes.errors.some((e) => e.includes('CHECKSUM MISMATCH: linux/aria2c'))).toBe(true);

    const winRes = verifyBundledAssets({
      rootDir: tmpDir,
      platform: 'win32',
      statFile: statWithLinuxBinaryMode(linuxBin, 0o100666),
      logger: silentLogger,
    });
    expect(winRes.ok).toBe(false);
    expect(winRes.errors.some((e) => e.includes('CHECKSUM MISMATCH: win32/aria2c.exe'))).toBe(true);
    expect(winRes.errors.some((e) => e.includes('CHECKSUM MISMATCH: linux/aria2c'))).toBe(true);
  });

  it('fails verification when any required aria2 GPL license file is missing', () => {
    const silentLogger = { log: () => {}, error: () => {} };
    const { binDir, licDir } = createChecksumBundleFixture(tmpDir, { linuxMode: 0o755 });
    const linuxBin = path.join(binDir, 'linux', 'aria2c');

    fs.rmSync(path.join(licDir, 'COPYING'));
    fs.rmSync(path.join(licDir, 'SOURCE_AVAILABILITY.txt'));

    for (const [platform, mode] of [
      ['linux', 0o100755],
      ['win32', 0o100666],
    ] as const) {
      const res = verifyBundledAssets({
        rootDir: tmpDir,
        platform,
        statFile: statWithLinuxBinaryMode(linuxBin, mode),
        logger: silentLogger,
      });
      expect(res.ok).toBe(false);
      expect(res.errors.some((e) => e.includes('MISSING LICENSE FILE') && e.includes('COPYING'))).toBe(true);
      expect(
        res.errors.some((e) => e.includes('MISSING LICENSE FILE') && e.includes('SOURCE_AVAILABILITY.txt'))
      ).toBe(true);
    }
  });
});
