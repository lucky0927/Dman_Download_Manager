import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

let app, stopping = false, forced = false, requested = false;
let stdoutOpen = true, stderrOpen = true;
const send = message => { if (process.connected) process.send(message, error => {
  if (error && !['EPIPE', 'ERR_IPC_CHANNEL_CLOSED'].includes(error.code)) throw error;
}); };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function members(group) {
  if (process.platform !== 'linux') return [];
  const result = [];
  for (const entry of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = fs.readFileSync(path.join('/proc', entry, 'stat'), 'utf8');
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      if (Number(fields[2]) === group && fields[0] !== 'Z') result.push(Number(entry));
    } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error; }
  }
  return result;
}

async function stop() {
  requested = true;
  if (!app || stopping) return;
  stopping = true;
  // Signal only Electron first. Its display, renderer and aria2 stay available
  // while main drains work, stops aria2 and closes SQLite.
  if (app.exitCode === null && app.signalCode === null) app.kill('SIGTERM');
  const timer = setTimeout(() => {
    forced = true;
    try {
      if (process.platform === 'win32') app.kill('SIGKILL');
      else process.kill(-app.pid, 'SIGKILL');
    } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }, 15000);
  timer.unref();
  app.once('close', () => clearTimeout(timer));
}

process.on('disconnect', () => { void stop(); });
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { void stop(); });
for (const [name, stream] of [['stdout', process.stdout], ['stderr', process.stderr]]) {
  stream.on('error', error => {
    if (error.code !== 'EPIPE') throw error;
    if (name === 'stdout') stdoutOpen = false; else stderrOpen = false;
    void stop();
  });
}

process.on('message', message => {
  if (message.type === 'stop') { void stop(); return; }
  if (message.type !== 'start' || app) return;
  const env = { ...process.env, DOWNLOADHUB_VERIFICATION_PARENT_FD: '3' };
  for (const name of ['ELECTRON_RUN_AS_NODE', 'NODE_CHANNEL_FD', 'NODE_CHANNEL_SERIALIZATION_MODE']) delete env[name];
  // An inherited Wayland socket otherwise bypasses Xvfb and opens real desktop windows.
  if (process.platform === 'linux') { delete env.WAYLAND_DISPLAY; env.XDG_SESSION_TYPE = 'x11'; }
  app = spawn(message.binary, process.platform === 'linux' ? ['--ozone-platform=x11', ...message.args] : message.args,
    { cwd: message.cwd, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe', 'pipe'] });
  app.on('spawn', () => { send({ type: 'app-started', pid: app.pid }); if (requested) void stop(); });
  let spawnError;
  app.on('error', error => { spawnError = error.message; });
  app.stdout.on('data', data => { if (stdoutOpen) process.stdout.write(data); });
  app.stderr.on('data', data => { if (stderrOpen) process.stderr.write(data); });
  app.once('close', async (code, signal) => {
    app.stdio[3]?.destroy();
    let remaining = members(app.pid);
    if (remaining.length) {
      await sleep(300); remaining = members(app.pid);
      if (remaining.length) {
        forced = true;
        try { process.kill(-app.pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
        for (let attempt = 0; attempt < 30 && members(app.pid).length; attempt++) await sleep(50);
      }
    }
    send({ type: 'app-closed', pid: app.pid, code, signal, forced, remaining: members(app.pid), spawnError });
    if (process.connected) process.disconnect();
    process.exitCode = spawnError || forced ? 1 : (code ?? 1);
  });
});
send({ type: 'host-ready' });
