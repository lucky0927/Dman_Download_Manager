import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { launchVerificationProcess } from './verification-process.mjs';
import { FixtureDatabaseService } from './sqlite-fixture.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const binary = process.env.DOWNLOADHUB_LIFECYCLE_BINARY || require('electron');
const applicationArgs = process.env.DOWNLOADHUB_LIFECYCLE_BINARY ? [] : [root];
const evidence = path.resolve(process.env.DOWNLOADHUB_VERIFICATION_OUTPUT || path.join(root, 'docs/phase05b-hotfix/lifecycle'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(check, label) {
  const deadline = Date.now() + 20000;
  while (!await check()) { if (Date.now() > deadline) throw Error('Timed out: ' + label); await sleep(50); }
}
function alive(pid) {
  try {
    if (process.platform === 'linux') {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[0] !== 'Z';
    }
    process.kill(pid, 0); return true;
  } catch (error) { if (['ENOENT', 'ESRCH'].includes(error.code)) return false; throw error; }
}
function logs(profile) {
  const directory = path.join(profile, 'logs');
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory).filter(name => name.endsWith('.jsonl')).flatMap(name =>
    fs.readFileSync(path.join(directory, name), 'utf8').trim().split('\n').filter(Boolean).map(row => JSON.parse(row)));
}
function seed(profile) {
  fs.mkdirSync(path.join(profile, 'downloads'), { recursive: true });
  const db = new FixtureDatabaseService(path.join(profile, 'downloadhub.db'));
  try { db.saveSettings({ theme: 'light', downloadDir: path.join(profile, 'downloads'),
    minimizeToTray: false, notifyOnComplete: false, notifyOnFail: false, maxConcurrentDownloads: 4 }); }
  finally { db.close(); }
}
function launch(profile) {
  return launchVerificationProcess(binary, [...applicationArgs, '--disable-gpu', `--user-data-dir=${profile}`], { cwd: root });
}
function verifyDatabase(profile) {
  const db = new Database(path.join(profile, 'downloadhub.db'), { readonly: true });
  try {
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
    assert.deepEqual(db.prepare('SELECT version FROM schema_migrations ORDER BY version').pluck().all(), [1,2,3,4,5]);
    const setting = key => JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').pluck().get(key));
    assert.equal(setting('theme'), 'light'); assert.equal(setting('maxConcurrentDownloads'), 4);
    assert.equal(setting('downloadDir'), path.join(profile, 'downloads'));
  } finally { db.close(); }
}
function verifyLog(profile, pid, label) {
  const records = logs(profile).filter(entry => entry.pid === pid);
  assert.ok(records.some(entry => entry.event === 'shutdown-complete' && entry.exitCode === 0), label + ' graceful shutdown');
  assert.ok(records.some(entry => entry.event === 'shutdown-step' && entry.name === 'sqlite-closed'));
  assert.ok(records.some(entry => entry.event === 'shutdown-step' && entry.name === 'downloads-and-aria2-stopped'));
  assert.equal(records.filter(entry => ['error', 'uncaught-exception', 'warning', 'output-error'].includes(entry.event)).length, 0,
    label + ' unexpected diagnostics: ' + JSON.stringify(records));
  fs.writeFileSync(path.join(evidence, label + '.json'), JSON.stringify(records, null, 2));
  return records.find(entry => entry.event === 'ready');
}

if (process.argv.includes('--verification-parent')) {
  const profile = process.env.DOWNLOADHUB_LIFECYCLE_PROFILE;
  const child = launch(profile);
  await waitFor(() => child.pid, 'parent app spawn');
  fs.writeFileSync(path.join(profile, 'parent-processes.json'), JSON.stringify({ wrapper: child.child.pid, app: child.pid }));
  await child.closed;
} else {
  fs.mkdirSync(evidence, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-hotfix-lifecycle-'));
  const results = [];
  try {
    const profile = path.join(temporary, 'repeated'); seed(profile);
    for (let attempt = 0; attempt < 3; attempt++) {
      const child = launch(profile);
      try {
        await waitFor(() => logs(profile).some(e => e.pid === child.pid && e.event === 'ready' && e.aria2Connected), 'aria2 ready');
        const ready = logs(profile).find(e => e.pid === child.pid && e.event === 'ready');
        const result = await child.stop(); assert.equal(result.code, 0); assert.equal(result.forced, false);
        assert.equal(alive(result.pid), false); assert.equal(alive(ready.aria2Pid), false); assert.equal(alive(child.child.pid), false);
        verifyLog(profile, result.pid, 'repeat-' + attempt); verifyDatabase(profile);
        results.push({ case: 'repeat-' + attempt, app: result.pid, aria2: ready.aria2Pid, wrapper: child.child.pid, forced: false, remaining: result.remaining });
      } finally { await child.stop(); }
    }
    for (const signal of ['SIGTERM', 'SIGKILL']) {
      const profile = path.join(temporary, signal); seed(profile);
      const env = { ...process.env, DOWNLOADHUB_LIFECYCLE_PROFILE: profile };
      const parent = spawn(process.execPath, [fileURLToPath(import.meta.url), '--verification-parent'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = ''; parent.stdout.on('data', data => { output += data; }); parent.stderr.on('data', data => { output += data; });
      const closed = new Promise(resolve => parent.once('close', (code, signal) => resolve({ code, signal })));
      let owned;
      try {
        await waitFor(() => logs(profile).some(e => e.event === 'ready' && e.aria2Connected), signal + ' ready');
        owned = JSON.parse(fs.readFileSync(path.join(profile, 'parent-processes.json'), 'utf8'));
        const ready = logs(profile).find(e => e.event === 'ready');
        parent.kill(signal); const parentExit = await closed;
        await waitFor(() => !alive(owned.app) && !alive(owned.wrapper) && !alive(ready.aria2Pid), signal + ' all children gone');
        verifyLog(profile, owned.app, 'parent-' + signal); verifyDatabase(profile);
        fs.writeFileSync(path.join(evidence, 'parent-' + signal + '.log'), output);
        results.push({ case: 'parent-' + signal, parent: parent.pid, parentExit, app: owned.app, aria2: ready.aria2Pid, wrapper: owned.wrapper, remaining: [] });
      } finally {
        if (alive(parent.pid)) { parent.kill('SIGTERM'); await closed; }
      }
    }
    const report = { binary, results, remaining: results.flatMap(r => [r.app, r.aria2, r.wrapper]).filter(alive), profilesRemovedAfterExit: true };
    assert.deepEqual(report.remaining, []);
    fs.writeFileSync(path.join(evidence, 'results.json'), JSON.stringify(report, null, 2));
    console.log(`PASS ${results.length} actual Electron/aria2 lifecycle cases; zero remaining processes`);
  } finally {
    // Preserve failed fixtures for diagnosis; delete successful fixtures only after all exits.
    if (results.length === 5) fs.rmSync(temporary, { recursive: true, force: true });
  }
}
