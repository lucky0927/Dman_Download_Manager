import fs from 'node:fs';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import os from 'node:os';
import path from 'node:path';

export interface UserDataResolutionInput {
  argv?: string[];
  env?: NodeJS.ProcessEnv;
  electronUserDataPath: string;
  homeDir?: string;
}

export interface UserDataResolutionResult {
  userDataDir: string;
  explicitOverride: boolean;
  dbFile: string;
  legacySettingsFile: string;
}

export interface PackagedPathContext {
  platform?: NodeJS.Platform;
  isPackaged?: boolean;
  resourcesPath?: string;
  cwd?: string;
  mainDir?: string;
}

export function extractCliFlagValue(argv: string[], flagName: string): string | null {
  const prefix = `${flagName}=`;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith(prefix)) {
      const val = arg.slice(prefix.length).trim();
      return val || null;
    }
    if (arg === flagName && i + 1 < argv.length) {
      const next = argv[i + 1]?.trim();
      if (next && !next.startsWith('--')) {
        return next;
      }
    }
  }
  return null;
}

export function extractInitialDownloadArgs(argv: string[]): {
  addUrl: string | null;
  downloadDir: string | null;
} {
  const flagUrl = extractCliFlagValue(argv, '--add-url');
  const flagDir = extractCliFlagValue(argv, '--download-dir');

  let positionalUrl: string | null = flagUrl;
  if (!positionalUrl) {
    for (const arg of argv.slice(1)) {
      const trimmed = arg.trim();
      if (!trimmed || trimmed.startsWith('-')) continue;
      if (/^(https?:|ftp:|magnet:)/i.test(trimmed)) {
        positionalUrl = trimmed;
        break;
      }
    }
  }

  return {
    addUrl: positionalUrl,
    downloadDir: flagDir ? path.resolve(flagDir) : null,
  };
}

/**
 * Resolves DownloadHub's persistent SQLite & userData directory.
 * Always honors `--user-data-dir` / `DOWNLOADHUB_USER_DATA_DIR`, otherwise uses
 * Electron's `app.getPath('userData')` (never install dir / app.asar).
 * When no explicit override is set and an older `~/.downloadhub/downloadhub.db`
 * exists while the new `userData` DB does not, publishes a validated SQLite snapshot once.
 */
export function resolveUserDataPaths(input: UserDataResolutionInput): UserDataResolutionResult {
  const argv = input.argv ?? process.argv;
  const env = input.env ?? process.env;
  const homeDir = input.homeDir ?? os.homedir();

  const cliUserData = extractCliFlagValue(argv, '--user-data-dir');
  const envUserData = env.DOWNLOADHUB_USER_DATA_DIR?.trim() || null;
  const explicitOverride = Boolean(cliUserData || envUserData);

  const chosenDir = path.resolve(cliUserData || envUserData || input.electronUserDataPath);

  if (!fs.existsSync(chosenDir)) {
    fs.mkdirSync(chosenDir, { recursive: true });
  }

  const dbFile = path.join(chosenDir, 'downloadhub.db');
  const legacyDir = path.join(homeDir, '.downloadhub');
  const legacyDb = path.join(legacyDir, 'downloadhub.db');
  const legacySettingsFile = path.join(legacyDir, 'settings.json');

  if (!explicitOverride && !fs.existsSync(dbFile) && fs.existsSync(legacyDb)) {
    migrateLegacyDatabase(legacyDb, dbFile);
  }

  return {
    userDataDir: chosenDir,
    explicitOverride,
    dbFile,
    legacySettingsFile,
  };
}

/** Take a consistent read transaction, including committed WAL pages. No writes to the source. */
export function migrateLegacyDatabase(sourcePath: string, destinationPath: string): void {
  const temporaryPath = `${destinationPath}.migration-${crypto.randomUUID()}`;
  let source: Database.Database | undefined;
  let check: Database.Database | undefined;
  try {
    source = new Database(sourcePath, { readonly: true, fileMustExist: true });
    source.exec('BEGIN');
    // serialize() reads through SQLite's pager; copying the .db file would omit WAL pages.
    const snapshot = source.serialize();
    source.exec('ROLLBACK');
    source.close();
    source = undefined;
    const fd = fs.openSync(temporaryPath, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, snapshot);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    check = new Database(temporaryPath, { readonly: true, fileMustExist: true });
    if (check.pragma('integrity_check', { simple: true }) !== 'ok') {
      throw new Error('SQLite integrity check failed');
    }
    if ((check.pragma('foreign_key_check') as unknown[]).length > 0) {
      throw new Error('SQLite foreign key check failed');
    }
    check.close();
    check = undefined;
    // A hard link publishes the complete snapshot atomically and cannot replace an existing DB.
    // If another startup won the race, retain its database and discard only our private snapshot.
    try {
      fs.linkSync(temporaryPath, destinationPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  } catch (error) {
    throw new Error(`Legacy database migration failed; the original database is unchanged: ${(error as Error).message}`);
  } finally {
    check?.close();
    source?.close();
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
  }
}

export function resolveBundledAria2Candidates(ctx: PackagedPathContext = {}): string[] {
  const platform = ctx.platform ?? process.platform;
  const cwd = ctx.cwd ?? process.cwd();
  const exeName = platform === 'win32' ? 'aria2c.exe' : 'aria2c';
  const candidates: string[] = [];

  if (ctx.resourcesPath) {
    candidates.push(path.join(ctx.resourcesPath, 'bin', exeName));
    candidates.push(path.join(ctx.resourcesPath, 'aria2', exeName));
  }

  candidates.push(path.join(cwd, 'resources', 'bin', platform, exeName));
  candidates.push(path.join(cwd, 'resources', 'bin', exeName));
  return candidates;
}

export function resolveTrayIconCandidates(ctx: PackagedPathContext = {}): string[] {
  const cwd = ctx.cwd ?? process.cwd();
  const mainDir = ctx.mainDir ?? __dirname;
  const candidates: string[] = [];

  if (ctx.resourcesPath) {
    candidates.push(path.join(ctx.resourcesPath, 'icons', 'tray-icon.png'));
  }
  candidates.push(path.join(cwd, 'resources', 'icons', 'tray-icon.png'));
  candidates.push(path.join(mainDir, '../../../resources/icons/tray-icon.png'));
  return candidates;
}

export function resolveAppWindowIconPath(ctx: PackagedPathContext = {}): string | null {
  const platform = ctx.platform ?? process.platform;
  const cwd = ctx.cwd ?? process.cwd();
  const mainDir = ctx.mainDir ?? __dirname;
  const iconFile = platform === 'win32' ? 'icon.ico' : 'icon.png';

  const candidates = [
    ctx.resourcesPath ? path.join(ctx.resourcesPath, 'icons', iconFile) : '',
    path.join(cwd, 'resources', 'icons', iconFile),
    path.join(mainDir, '../../../resources/icons', iconFile),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function resolveElectronEntryPaths(mainDir: string): {
  preloadPath: string;
  rendererHtmlPath: string;
} {
  return {
    preloadPath: path.join(mainDir, '../preload/index.js'),
    rendererHtmlPath: path.join(mainDir, '../../dist/index.html'),
  };
}
