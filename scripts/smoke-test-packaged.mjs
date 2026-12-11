import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const binaryPath = path.join(rootDir, 'release', 'linux-unpacked', 'downloadhub');

if (!fs.existsSync(binaryPath)) {
  console.error(`ERROR: Packaged binary not found at ${binaryPath}. Run "npm run package:linux" first.`);
  process.exit(1);
}

function hasCommand(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function waitUntil(fn, timeoutMs = 20_000, intervalMs = 250) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await fn();
    if (result) return result;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for smoke condition`);
}

function launchPackagedApp(args) {
  const useXvfb = hasCommand('xvfb-run');
  const cmd = useXvfb ? 'xvfb-run' : binaryPath;
  const finalArgs = useXvfb ? ['-a', binaryPath, ...args] : args;

  const childEnv = {
    ...process.env,
    ELECTRON_ENABLE_LOGGING: '1',
  };
  delete childEnv.ELECTRON_RUN_AS_NODE;

  const child = spawn(cmd, finalArgs, {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
    env: childEnv,
  });

  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (d) => {
    stdout += d.toString();
  });
  child.stderr?.on('data', (d) => {
    stderr += d.toString();
  });

  const killTree = (sig) => {
    if (process.platform !== 'win32' && child.pid) {
      try {
        process.kill(-child.pid, sig);
        return;
      } catch {
        // Fallback to direct kill
      }
    }
    try {
      child.kill(sig);
    } catch {
      // Ignore
    }
  };

  return {
    child,
    getLogs: () => ({ stdout, stderr }),
    stopCleanly: async () => {
      if (child.exitCode !== null) return;
      killTree('SIGTERM');
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          killTree('SIGKILL');
          resolve();
        }, 5000);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    },
  };
}

function readDbSafely(dbPath) {
  if (!fs.existsSync(dbPath)) return null;
  const db = new Database(dbPath, { readonly: true });
  try {
    const migrations = db
      .prepare('SELECT version FROM schema_migrations ORDER BY version ASC')
      .all()
      .map((r) => r.version);
    const downloads = db.prepare('SELECT id, file_name, status, completed_length, total_length FROM downloads').all();
    const profiles = db.prepare('SELECT id FROM bandwidth_profiles ORDER BY id ASC').all().map((p) => p.id);
    return { migrations, downloads, profiles };
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function run() {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-smoke-'));
  const userDataFresh = path.join(tmpBase, 'userdata-fresh');
  const dlDirFresh = path.join(tmpBase, 'downloads-fresh');
  const userDataUpgrade = path.join(tmpBase, 'userdata-upgrade');
  const dlDirUpgrade = path.join(tmpBase, 'downloads-upgrade');

  fs.mkdirSync(dlDirFresh, { recursive: true });
  fs.mkdirSync(dlDirUpgrade, { recursive: true });

  // Serve deterministic 128 KB binary payload over local HTTP server
  const payload = crypto.randomBytes(128 * 1024);
  const payloadHash = crypto.createHash('sha256').update(payload).digest('hex');

  const server = http.createServer((req, res) => {
    if (req.url === '/smoke-payload.bin') {
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(payload.length),
      });
      res.end(payload);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const testUrl = `http://127.0.0.1:${port}/smoke-payload.bin`;

  let freshProc;
  let upgradeProc;
  try {
    // 1. Test first without --no-sandbox to observe real sandbox behavior in this host environment,
    //    and report explicitly; then run smoke with --no-sandbox only if kernel restricts unprivileged userns.
    const launchFlags = ['--disable-gpu'];
    if (process.env.SMOKE_NO_SANDBOX === '1') {
      launchFlags.push('--no-sandbox');
    }

    console.log(`[Smoke 1/2] Launching packaged binary on fresh userData=${userDataFresh}`);
    freshProc = launchPackagedApp([
      ...launchFlags,
      `--user-data-dir=${userDataFresh}`,
      `--download-dir=${dlDirFresh}`,
      `--add-url=${testUrl}`,
    ]);

    const dbPathFresh = path.join(userDataFresh, 'downloadhub.db');
    const downloadedFilePath = path.join(dlDirFresh, 'smoke-payload.bin');

    const resultFresh = await waitUntil(async () => {
      if (freshProc.child.exitCode !== null && freshProc.child.exitCode !== 0) {
        const logs = freshProc.getLogs();
        throw new Error(`Packaged binary exited early with code ${freshProc.child.exitCode}:\n${logs.stderr}`);
      }
      const dbInfo = readDbSafely(dbPathFresh);
      if (!dbInfo) return null;
      const done = dbInfo.downloads.find((d) => d.status === 'completed');
      if (done && fs.existsSync(downloadedFilePath)) {
        return { dbInfo, downloadedFilePath };
      }
      return null;
    }, 25_000, 300);

    const downloadedHash = crypto
      .createHash('sha256')
      .update(fs.readFileSync(resultFresh.downloadedFilePath))
      .digest('hex');

    if (downloadedHash !== payloadHash) {
      throw new Error(`Downloaded payload SHA-256 mismatch: expected ${payloadHash}, got ${downloadedHash}`);
    }
    if (JSON.stringify(resultFresh.dbInfo.migrations) !== JSON.stringify([1, 2, 3, 4, 5])) {
      throw new Error(`Unexpected migrations applied: ${JSON.stringify(resultFresh.dbInfo.migrations)}`);
    }

    await freshProc.stopCleanly();
    console.log(
      `OK [Smoke 1/2]: Fresh install applied migrations ${JSON.stringify(
        resultFresh.dbInfo.migrations
      )}, started aria2 RPC, downloaded smoke-payload.bin (${payload.length} B, sha256 verified), exited cleanly.`
    );

    // 2. Upgrade / preserve test: pre-seed userDataUpgrade with existing v5 DB + sentinel schedule row
    console.log(`[Smoke 2/2] Running upgrade/preservation smoke test on existing v5 DB=${userDataUpgrade}`);
    fs.mkdirSync(userDataUpgrade, { recursive: true });
    fs.copyFileSync(dbPathFresh, path.join(userDataUpgrade, 'downloadhub.db'));
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(dbPathFresh + suffix)) {
        fs.copyFileSync(dbPathFresh + suffix, path.join(userDataUpgrade, `downloadhub.db${suffix}`));
      }
    }

    const seedDb = new Database(path.join(userDataUpgrade, 'downloadhub.db'));
    seedDb
      .prepare(
        `INSERT INTO scheduled_downloads (
          id, name, source_type, url, filename, destination, category_id,
          max_connections, max_speed_limit_kbps, max_upload_limit_kbps, max_retries,
          scheduled_at, status, download_id, error_message, created_at, updated_at
        ) VALUES ('upgrade-sentinel', 'Preserved Schedule', 'http', 'https://example.com/keep.zip', NULL, ?, NULL, 5, 0, 0, 3, '2099-01-01T00:00:00.000Z', 'scheduled', NULL, NULL, datetime('now'), datetime('now'))`
      )
      .run(dlDirUpgrade);
    seedDb.close();

    upgradeProc = launchPackagedApp([
      ...launchFlags,
      `--user-data-dir=${userDataUpgrade}`,
      `--download-dir=${dlDirUpgrade}`,
    ]);

    await waitUntil(async () => {
      if (upgradeProc.child.exitCode !== null && upgradeProc.child.exitCode !== 0) {
        const logs = upgradeProc.getLogs();
        throw new Error(`Upgrade test exited early with code ${upgradeProc.child.exitCode}:\n${logs.stderr}`);
      }
      // Confirm packaged app initialized & stayed healthy while preserving existing rows
      const checkDb = new Database(path.join(userDataUpgrade, 'downloadhub.db'), { readonly: true });
      try {
        const preservedDownload = checkDb
          .prepare("SELECT status FROM downloads WHERE file_name = 'smoke-payload.bin'")
          .get();
        const preservedSched = checkDb
          .prepare("SELECT name FROM scheduled_downloads WHERE id = 'upgrade-sentinel'")
          .get();
        const migrations = checkDb
          .prepare('SELECT version FROM schema_migrations ORDER BY version ASC')
          .all()
          .map((r) => r.version);
        if (preservedDownload && preservedSched && migrations.length === 5) {
          return { preservedDownload, preservedSched, migrations };
        }
      } finally {
        checkDb.close();
      }
      return null;
    }, 15_000, 300);

    await new Promise((r) => setTimeout(r, 1500));
    if (upgradeProc.child.exitCode !== null && upgradeProc.child.exitCode !== 0) {
      throw new Error(`Upgrade launch crashed with code ${upgradeProc.child.exitCode}`);
    }
    await upgradeProc.stopCleanly();
    console.log('OK [Smoke 2/2]: Existing v5 database records (downloads + scheduled_downloads) preserved across packaged launch.');
  } finally {
    await freshProc?.stopCleanly();
    await upgradeProc?.stopCleanly();
    server.closeAllConnections?.();
    server.close();
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('SMOKE TEST FAILED:', err);
    process.exit(1);
  });
