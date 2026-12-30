import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const host = path.join(path.dirname(fileURLToPath(import.meta.url)), 'verification-host.mjs');
const active = new Set();
let stopping = false;
const send = (child, message) => {
  if (child.connected) child.send(message, error => {
    if (error && !['EPIPE', 'ERR_IPC_CHANNEL_CLOSED'].includes(error.code)) throw error;
  });
};
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
  process.on(signal, async () => {
    if (stopping) return;
    stopping = true;
    try { await Promise.all([...active].map(process => process.stop())); }
    finally { process.exit(code); }
  });
}
for (const stream of [process.stdout, process.stderr]) stream.on('error', async error => {
  if (error.code !== 'EPIPE') throw error;
  if (stopping) return;
  stopping = true;
  try { await Promise.all([...active].map(process => process.stop())); }
  finally { process.exitCode = 1; }
});

/** The host owns Electron separately from xvfb-run and watches its IPC parent. */
export function launchVerificationProcess(binary, args, { cwd, onOutput = () => {}, env = process.env } = {}) {
  const useXvfb = process.platform === 'linux';
  const hostEnv = { ...env };
  // The host uses the caller's Node executable, including Electron's Node mode.
  if (process.versions.electron) hostEnv.ELECTRON_RUN_AS_NODE = '1';
  const child = spawn(useXvfb ? 'xvfb-run' : process.execPath,
    useXvfb ? ['-a', process.execPath, host] : [host],
    // xvfb-run uses fd 3 internally while swapping its output streams.
    { cwd, env: hostEnv, stdio: ['ignore', 'pipe', 'pipe', 'ignore', 'ipc'] });
  let stdout = '', stderr = '', result, spawnError;
  let pid;
  const exitState = { exited: false, code: null, signal: null };
  for (const [name, stream] of [['stdout', child.stdout], ['stderr', child.stderr]]) {
    stream.on('data', data => {
      const text = data.toString();
      if (name === 'stdout') stdout = (stdout + text).slice(-1048576);
      else stderr = (stderr + text).slice(-1048576);
      onOutput(name, text);
    });
  }
  child.on('message', message => {
    if (message.type === 'host-ready') send(child, { type: 'start', binary, args, cwd });
    if (message.type === 'app-started') pid = message.pid;
    if (message.type === 'app-closed') result = message;
  });
  child.on('error', error => { spawnError = error; });
  const closed = new Promise((resolve, reject) => child.once('close', (code, signal) => {
    active.delete(handle);
    exitState.exited = true; exitState.code = result?.code ?? code; exitState.signal = result?.signal ?? signal;
    if (spawnError) reject(spawnError);
    else if (!result || result.forced || result.remaining.length || code !== 0) reject(new Error(`Verification child cleanup failed: ${JSON.stringify(result || { code, signal })}\n${stderr}`));
    else resolve({ ...result, wrapperCode: code, stdout, stderr });
  }));
  // A launcher may fail before the caller starts awaiting completion.
  void closed.catch(() => {});
  let stopPromise;
  const handle = {
    child, exitState, closed,
    get pid() { return pid; },
    getLogs: () => ({ stdout, stderr, xvfbErr: '' }),
    commandInfo: { cmd: binary, args },
    stop: () => {
      if (!stopPromise) stopPromise = (async () => {
        send(child, { type: 'stop' });
        return closed;
      })();
      return stopPromise;
    },
  };
  active.add(handle);
  return handle;
}
