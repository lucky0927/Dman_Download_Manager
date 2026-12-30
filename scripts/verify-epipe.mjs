// Run under xvfb-run with host Node. The display stays alive until Electron exits.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { FixtureDatabaseService } from './sqlite-fixture.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-epipe-probe-'));
fs.mkdirSync(path.join(profile, 'downloads'));
const fixture = new FixtureDatabaseService(path.join(profile, 'downloadhub.db'));
fixture.saveSettings({ theme: 'light', downloadDir: path.join(profile, 'downloads'), notifyOnComplete: false, notifyOnFail: false });
fixture.close();
const report = path.join(profile, 'probe.jsonl');
const env = { ...process.env, DOWNLOADHUB_PROBE_PROFILE: profile, DOWNLOADHUB_PROBE_REPORT: report, XDG_SESSION_TYPE: 'x11' };
delete env.WAYLAND_DISPLAY; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), ['--ozone-platform=x11', '--disable-gpu', path.join(root, 'tests/fixtures/epipe-main.cjs')],
  { cwd: root, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
const closed = new Promise((resolve, reject) => { child.once('close', (code, signal) => resolve({ code, signal })); child.once('error', reject); });
let logs = ''; child.stdout.on('data', data => { logs += data; }); child.stderr.on('data', data => { logs += data; });
const events = () => fs.existsSync(report) ? fs.readFileSync(report, 'utf8').trim().split('\n').filter(Boolean).map(row => JSON.parse(row)) : [];
async function waitFor(check) {
  const deadline = Date.now() + 15000;
  while (!check()) { if (Date.now() > deadline) throw Error('EPIPE probe timed out; fixture: ' + profile + '\n' + logs); await new Promise(r => setTimeout(r, 50)); }
}
try {
  await waitFor(() => events().some(e => e.event === 'window-ready'));
  child.stdout.destroy(); child.stderr.destroy();
  fs.writeFileSync(path.join(profile, 'trigger'), 'close output, then warn and request persisted settings');
  await waitFor(() => events().some(e => e.event === 'settings-result'));
  await new Promise(r => setTimeout(r, 300));
  child.kill('SIGTERM'); const exit = await closed;
  const records = events(); const errors = records.filter(e => e.event === 'uncaught' && e.code === 'EPIPE');
  const before = process.env.DOWNLOADHUB_EXPECT_EPIPE === '1';
  if (before) assert.ok(errors.length > 0, 'Baseline did not reproduce EPIPE');
  else {
    assert.equal(exit.code, 0); assert.equal(errors.length, 0);
    assert.equal(records.filter(e => e.event === 'dialog').length, 0);
    assert.ok(records.some(e => e.event === 'settings-result' && !e.accepted && e.message.includes('Injected isolated settings read failure')));
    const diagnostics = fs.readdirSync(path.join(profile, 'logs')).flatMap(name => fs.readFileSync(path.join(profile, 'logs', name), 'utf8').trim().split('\n').map(row => JSON.parse(row)));
    assert.ok(diagnostics.some(e => e.event === 'error' && e.message.includes('Injected isolated settings read failure')));
    assert.ok(diagnostics.some(e => e.event === 'warning' && e.message.includes('Isolated warning retained')));
    assert.deepEqual(diagnostics.filter(e => e.event === 'output-error').map(e => e.stream).sort(), ['stderr', 'stdout']);
    assert.ok(diagnostics.some(e => e.event === 'shutdown-complete' && e.exitCode === 0));
    records.push({ event: 'diagnostic-log', entries: diagnostics });
  }
  const output = process.env.DOWNLOADHUB_PROBE_OUTPUT || path.join(root, 'docs/phase05b-hotfix/epipe-after.json');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify({ baseline: before, appPid: child.pid, exit, uncaughtEpipeCount: errors.length, records }, null, 2));
  console.log(`PASS ${before ? 'baseline reproduced' : 'hotfix resolved'} EPIPE: ${errors.length} uncaught EPIPE; PID ${child.pid}`);
} finally {
  if (child.exitCode === null && child.signalCode === null) { child.kill('SIGTERM'); await closed; }
  // Only this probe's dedicated group is eligible for cleanup.
  try { process.kill(-child.pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
}
