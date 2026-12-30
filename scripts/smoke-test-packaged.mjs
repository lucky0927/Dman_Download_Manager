import { spawnSync, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { launchVerificationProcess } from './verification-process.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const releaseDir = path.resolve(process.env.DOWNLOADHUB_RELEASE_DIR || path.join(rootDir, 'release'));
const binaryPath = path.join(releaseDir, 'linux-unpacked', 'downloadhub');
const sandboxHelperPath = path.join(releaseDir, 'linux-unpacked', 'chrome-sandbox');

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

function readOptionalSysctl(sysctlPath) {
  try {
    return fs.readFileSync(sysctlPath, 'utf8').trim();
  } catch {
    return 'unavailable';
  }
}

function collectEnvironmentDiagnostics() {
  let sandboxStat = 'missing';
  if (fs.existsSync(sandboxHelperPath)) {
    const st = fs.statSync(sandboxHelperPath);
    const modeOctal = (st.mode & 0o7777).toString(8).padStart(4, '0');
    sandboxStat = `mode=${modeOctal} uid=${st.uid} gid=${st.gid}`;
  }

  let unshareProbe = 'not-probed';
  if (process.platform === 'linux') {
    const probe = spawnSync('unshare', ['--user', 'true'], { encoding: 'utf8' });
    if (probe.error) {
      unshareProbe = `error=${probe.error.message}`;
    } else {
      const errText = (probe.stderr || '').trim();
      unshareProbe = `exit=${probe.status}${errText ? ` (${errText})` : ''}`;
    }
  }

  return {
    platform: `${process.platform}/${process.arch}`,
    kernel: os.release(),
    uid: process.getuid ? process.getuid() : 'n/a',
    gid: process.getgid ? process.getgid() : 'n/a',
    display: process.env.DISPLAY || '(unset)',
    sandboxHelper: sandboxStat,
    unshareProbe,
    apparmorRestrictUserns: readOptionalSysctl('/proc/sys/kernel/apparmor_restrict_unprivileged_userns'),
    unprivilegedUsernsClone: readOptionalSysctl('/proc/sys/kernel/unprivileged_userns_clone'),
  };
}

function formatEarlyExitDiagnostics(label, exitState, commandInfo, logs, envDiag) {
  const sections = [
    `${label} exited early (code=${exitState.code}, signal=${exitState.signal ?? 'none'})`,
    `Command: ${commandInfo.cmd} ${commandInfo.args.join(' ')}`,
    `Environment: platform=${envDiag.platform} kernel=${envDiag.kernel} uid=${envDiag.uid} gid=${envDiag.gid} DISPLAY=${envDiag.display}`,
    `Sandbox: chrome-sandbox=[${envDiag.sandboxHelper}] apparmor_restrict_unprivileged_userns=${envDiag.apparmorRestrictUserns} unprivileged_userns_clone=${envDiag.unprivilegedUsernsClone} util_linux_unshare_probe=[${envDiag.unshareProbe}]`,
  ];

  const combined = `${logs.stderr}\n${logs.stdout}`;
  if (
    exitState.code === 133 ||
    combined.includes('chrome-sandbox') ||
    combined.includes('No usable sandbox') ||
    combined.includes('setuid_sandbox_host')
  ) {
    sections.push(
      `Diagnosis: Chromium aborted with SIGTRAP (133) while initializing its sandbox (chrome-sandbox=${envDiag.sandboxHelper}, apparmor_restrict_unprivileged_userns=${envDiag.apparmorRestrictUserns}). Note: util-linux 'unshare --user' (${envDiag.unshareProbe}) does not prove an unprofiled Chromium binary can initialize its namespace sandbox; when Chromium falls back to SUID chrome-sandbox, it requires root ownership and mode 4755.`
    );
  }

  if (logs.xvfbErr.trim()) {
    sections.push(`--- xvfb stderr ---\n${logs.xvfbErr.trim()}`);
  }
  if (logs.stdout.trim()) {
    sections.push(`--- stdout ---\n${logs.stdout.trim()}`);
  }
  if (logs.stderr.trim()) {
    sections.push(`--- stderr ---\n${logs.stderr.trim()}`);
  }

  return sections.join('\n');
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

const processRecords = [];
function launchPackagedApp(args, label) {
  const managed = launchVerificationProcess(binaryPath, args, { cwd: rootDir });
  let completion;
  return { ...managed,
    stopCleanly: () => {
      if (!completion) completion = (async () => {
        const result = await managed.stop();
        const record = { pid: result.pid, code: result.code, signal: result.signal, forced: result.forced, remaining: result.remaining };
        processRecords.push(record);
        if (process.env.DOWNLOADHUB_VERIFICATION_OUTPUT) {
          fs.mkdirSync(process.env.DOWNLOADHUB_VERIFICATION_OUTPUT, { recursive: true });
          fs.writeFileSync(path.join(process.env.DOWNLOADHUB_VERIFICATION_OUTPUT, path.basename(label) + '.log'), result.stdout + result.stderr);
        }
        if (result.code !== 0 || result.signal) throw new Error('Packaged app did not exit cleanly: ' + JSON.stringify(record));
        if (/write EPIPE|Uncaught Exception|Failed to load settings|Render frame was disposed/i.test(result.stdout + result.stderr)) {
          throw new Error('Unexpected packaged main-process diagnostics: ' + result.stdout + result.stderr);
        }
        return result;
      })();
      return completion;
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
  const envDiag = collectEnvironmentDiagnostics();
  const xvfbFreshErr = path.join(tmpBase, 'xvfb-fresh.err');
  const xvfbUpgradeErr = path.join(tmpBase, 'xvfb-upgrade.err');
  try {
    // Preserve full Chromium OS sandboxing during packaged smoke verification (never pass --no-sandbox).
    const launchFlags = ['--disable-gpu'];

    console.log(
      `[Smoke] Environment: ${envDiag.platform} kernel=${envDiag.kernel} chrome-sandbox=[${envDiag.sandboxHelper}] apparmor_restrict_unprivileged_userns=${envDiag.apparmorRestrictUserns} unprivileged_userns_clone=${envDiag.unprivilegedUsernsClone} util_linux_unshare_probe=[${envDiag.unshareProbe}]`
    );
    console.log(`[Smoke 1/2] Launching packaged binary on fresh userData=${userDataFresh}`);
    freshProc = launchPackagedApp(
      [
        ...launchFlags,
        `--user-data-dir=${userDataFresh}`,
        `--download-dir=${dlDirFresh}`,
        `--add-url=${testUrl}`,
      ],
      xvfbFreshErr
    );

    const dbPathFresh = path.join(userDataFresh, 'downloadhub.db');
    const downloadedFilePath = path.join(dlDirFresh, 'smoke-payload.bin');

    const resultFresh = await waitUntil(async () => {
      if (freshProc.exitState.exited) {
        const logs = freshProc.getLogs();
        throw new Error(
          formatEarlyExitDiagnostics(
            'Packaged binary (fresh)',
            freshProc.exitState,
            freshProc.commandInfo,
            logs,
            envDiag
          )
        );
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
    // An optional generated baseline lets the packaged runtime exercise an actual
    // older-runtime fixture. The source is read-only and copied through SQLite.
    const upgradeFixture = process.env.DOWNLOADHUB_SMOKE_BASELINE_DB || dbPathFresh;
    const sourceDb = new Database(upgradeFixture, { readonly: true });
    const expectedDownload = sourceDb.prepare('SELECT id, file_name, status, completed_length, total_length FROM downloads ORDER BY id LIMIT 1').get();
    if (!expectedDownload) throw new Error('Upgrade fixture must contain a persisted download');
    try {
      await sourceDb.backup(path.join(userDataUpgrade, 'downloadhub.db'));
    } finally { sourceDb.close(); }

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

    upgradeProc = launchPackagedApp(
      [
        ...launchFlags,
        `--user-data-dir=${userDataUpgrade}`,
        `--download-dir=${dlDirUpgrade}`,
      ],
      xvfbUpgradeErr
    );

    await waitUntil(async () => {
      if (upgradeProc.exitState.exited) {
        const logs = upgradeProc.getLogs();
        throw new Error(
          formatEarlyExitDiagnostics(
            'Packaged binary (upgrade)',
            upgradeProc.exitState,
            upgradeProc.commandInfo,
            logs,
            envDiag
          )
        );
      }
      // Confirm packaged app initialized & stayed healthy while preserving existing rows
      const checkDb = new Database(path.join(userDataUpgrade, 'downloadhub.db'), { readonly: true });
      try {
        const preservedDownload = checkDb
          .prepare('SELECT id, file_name, status, completed_length, total_length FROM downloads WHERE id = ?')
          .get(expectedDownload.id);
        const preservedSched = checkDb
          .prepare("SELECT name FROM scheduled_downloads WHERE id = 'upgrade-sentinel'")
          .get();
        const migrations = checkDb
          .prepare('SELECT version FROM schema_migrations ORDER BY version ASC')
          .all()
          .map((r) => r.version);
        if (JSON.stringify(preservedDownload) === JSON.stringify(expectedDownload) && preservedSched && migrations.length === 5) {
          return { preservedDownload, preservedSched, migrations };
        }
      } finally {
        checkDb.close();
      }
      return null;
    }, 15_000, 300);

    await new Promise((r) => setTimeout(r, 1500));
    if (upgradeProc.exitState.exited) {
      throw new Error(
        formatEarlyExitDiagnostics(
          'Packaged binary (upgrade post-check)',
          upgradeProc.exitState,
          upgradeProc.commandInfo,
          upgradeProc.getLogs(),
          envDiag
        )
      );
    }
    await upgradeProc.stopCleanly();
    console.log('OK [Smoke 2/2]: Existing v5 database records (downloads + scheduled_downloads) preserved across packaged launch.');
  } finally {
    const cleanups = await Promise.allSettled([freshProc?.stopCleanly(), upgradeProc?.stopCleanly()]);
    server.closeAllConnections?.();
    server.close();
    if (process.env.DOWNLOADHUB_VERIFICATION_OUTPUT) {
      fs.writeFileSync(path.join(process.env.DOWNLOADHUB_VERIFICATION_OUTPUT, 'smoke-processes.json'), JSON.stringify(processRecords, null, 2));
    }
    const failures = cleanups.filter(result => result.status === 'rejected');
    if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'Packaged process cleanup failed; fixture retained at ' + tmpBase);
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('SMOKE TEST FAILED:', err);
    process.exit(1);
  });
