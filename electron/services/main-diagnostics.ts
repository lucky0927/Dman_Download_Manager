import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { format } from 'node:util';

interface OutputStream {
  on(event: 'error', listener: (error: NodeJS.ErrnoException) => void): unknown;
  removeListener(event: 'error', listener: (error: NodeJS.ErrnoException) => void): unknown;
}

/** Handle only a disappeared output consumer; unrelated stream failures stay fatal. */
export function guardOutputStream(stream: OutputStream, report: (error: NodeJS.ErrnoException) => void): () => void {
  const listener = (error: NodeJS.ErrnoException) => {
    report(error);
    if (error.code !== 'EPIPE') throw error;
  };
  stream.on('error', listener);
  return () => { stream.removeListener('error', listener); };
}

export function installMainDiagnostics(userData: string) {
  const directory = path.join(userData, 'logs');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const filename = path.join(directory, `main-${process.pid}-${crypto.randomUUID()}.jsonl`);
  fs.closeSync(fs.openSync(filename, 'wx', 0o600));
  const record = (event: string, details: Record<string, unknown> = {}) => {
    fs.appendFileSync(filename, JSON.stringify({ time: new Date().toISOString(), pid: process.pid, event, ...details }) + '\n');
  };
  const broken = new Set<string>();
  for (const [name, stream] of [['stdout', process.stdout], ['stderr', process.stderr]] as const) {
    guardOutputStream(stream, error => {
      if (error.code === 'EPIPE' && broken.has(name)) return;
      broken.add(name);
      record('output-error', { stream: name, code: error.code, message: error.message });
    });
  }
  // Monitor only: Electron's normal uncaught-exception behavior is preserved.
  process.on('uncaughtExceptionMonitor', error => record('uncaught-exception', { message: error.message, stack: error.stack }));
  process.on('warning', warning => record('warning', { message: warning.message, stack: warning.stack }));
  const error = (...args: unknown[]) => {
    record('error', { message: format(...args) });
    if (!broken.has('stderr')) console.error(...args);
  };
  record('startup', { parentPid: process.ppid, versions: process.versions });
  return { record, error, filename };
}
