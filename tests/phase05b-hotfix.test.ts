// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSync } from 'esbuild';
import { guardOutputStream } from '../electron/services/main-diagnostics';
import { readPersistedSettings, SettingsService } from '../electron/services/settings/settings-service';
import { DatabaseService } from '../electron/services/database';
import { DownloadMonitor } from '../electron/services/download/download-monitor';
import { DownloadSchedulerService } from '../electron/services/scheduler/download-scheduler';
import { launchVerificationProcess } from '../scripts/verification-process.mjs';
import { serviceFixture } from './helpers/download';

let directory: string;
beforeEach(() => { directory = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-hotfix-test-')); });
afterEach(() => { vi.restoreAllMocks(); fs.rmSync(directory, { recursive: true, force: true }); });
const waitFor = async (check: () => boolean, timeout = 10000) => {
  const deadline = Date.now() + timeout;
  while (!check()) { if (Date.now() > deadline) throw Error('Timed out waiting for process fixture'); await new Promise(r => setTimeout(r, 30)); }
};
const alive = (pid: number) => {
  try {
    if (process.platform === 'linux') return !/^\d+ \(.+\) Z /.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8'));
    process.kill(pid, 0); return true;
  } catch (error) { if (['ENOENT', 'ESRCH'].includes((error as NodeJS.ErrnoException).code!)) return false; throw error; }
};

describe('Output and settings diagnostics', () => {
  it('handles only EPIPE and leaves unrelated stream failures observable', () => {
    const stream = new EventEmitter(); const report = vi.fn();
    const remove = guardOutputStream(stream, report);
    expect(() => stream.emit('error', Object.assign(new Error('closed consumer'), { code: 'EPIPE' }))).not.toThrow();
    const unexpected = Object.assign(new Error('disk failure'), { code: 'EIO' });
    expect(() => stream.emit('error', unexpected)).toThrow(unexpected);
    expect(report).toHaveBeenCalledWith(unexpected); remove();
    expect(stream.listenerCount('error')).toBe(0);
  });

  it('survives real closed stdout/stderr pipes and retains warning/error context', async () => {
    const bundle = path.join(directory, 'diagnostics.cjs');
    buildSync({ entryPoints: ['electron/services/main-diagnostics.ts'], outfile: bundle, platform: 'node', format: 'cjs', bundle: true });
    const child = spawn(process.execPath, ['-e', `
      const {installMainDiagnostics}=require(${JSON.stringify(bundle)});
      const log=installMainDiagnostics(${JSON.stringify(directory)});
      process.send({ready:true});
      process.once('message',()=>{
        process.stdout.write('closed stdout'); process.stderr.write('closed stderr');
        log.error('Preserved underlying settings diagnostic');
        process.emitWarning('Preserved original warning');
        setTimeout(()=>process.send({log:log.filename},()=>process.exit(0)),100);
      });`], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let filename = '';
    const done = new Promise<number | null>((resolve, reject) => { child.once('close', resolve); child.once('error', reject); });
    child.on('message', (message: any) => {
      if (message.ready) { child.stdout!.destroy(); child.stderr!.destroy(); child.send('write'); }
      if (message.log) filename = message.log;
    });
    expect(await done).toBe(0);
    const entries = fs.readFileSync(filename, 'utf8').trim().split('\n').map(s => JSON.parse(s));
    expect(entries.filter(e => e.event === 'output-error').map(e => e.stream).sort()).toEqual(['stderr', 'stdout']);
    expect(entries.some(e => e.event === 'error' && e.message.includes('underlying settings'))).toBe(true);
    expect(entries.some(e => e.event === 'warning' && e.message.includes('original warning'))).toBe(true);
    expect(entries.some(e => e.event === 'uncaught-exception')).toBe(false);
  });

  it('persists settings across reopen and reports a failed read without returning defaults', () => {
    const file = path.join(directory, 'settings.db'); const fixture = serviceFixture(directory);
    let db = new DatabaseService(file); db.saveSettings({ theme: 'light', maxConcurrentDownloads: 7 }); db.close(); db = new DatabaseService(file);
    const report = vi.fn();
    expect(readPersistedSettings(() => db.getSettings(fixture.settings), report)).toMatchObject({ theme: 'light', maxConcurrentDownloads: 7 });
    db.close();
    expect(() => readPersistedSettings(() => db.getSettings(fixture.settings), report)).toThrow(/not open/i);
    expect(report).toHaveBeenCalledOnce(); fixture.db.close();
  });

  it('drains an outstanding settings decision before shutdown can close its database', async () => {
    const fixture = serviceFixture(directory); let release!: () => void;
    const engine = { applySettings: () => new Promise<void>(resolve => { release = resolve; }), stop: vi.fn() };
    const service = new SettingsService({ load: () => fixture.settings, persist: patch => fixture.db.saveSettings(patch), getEngine: () => engine });
    const saved = service.save({ maxDownloadSpeedKbps: 12 }); await waitFor(() => !!release);
    let settled = false; const drained = service.drain().then(() => { settled = true; });
    await new Promise(r => setTimeout(r, 20)); expect(settled).toBe(false);
    release(); await saved; await drained;
    expect(fixture.db.getSettings(fixture.settings).maxDownloadSpeedKbps).toBe(12); fixture.db.close();
  });

  it('waits for an in-flight aria2 monitor read before closing persistence', async () => {
    const fixture = serviceFixture(directory); let release!: (value: unknown) => void;
    const rpc = { getGlobalStat: () => new Promise(resolve => { release = resolve; }), tellActive: async () => [], tellWaiting: async () => [], tellStopped: async () => [] };
    const monitor = new DownloadMonitor(fixture.db, { isConnected: () => true, getRpcClient: () => rpc } as any,
      { onStateChanged: vi.fn(), onDownloadEvent: vi.fn(), onTaskTerminated: async () => {} });
    const sync = monitor.syncOnce(); monitor.stop(); let settled = false;
    const drained = monitor.drain().then(() => { settled = true; });
    await new Promise(r => setTimeout(r, 20)); expect(settled).toBe(false);
    release({ downloadSpeed: '0', uploadSpeed: '0' }); await sync; await drained; fixture.db.close();
  });

  it('drains a scheduled dispatch before the database is closed', async () => {
    const fixture = serviceFixture(directory); let release!: (value: string) => void;
    fixture.rpc.addUri.mockImplementationOnce(() => new Promise<string>(resolve => { release = resolve; }));
    const scheduler = new DownloadSchedulerService(fixture.db, fixture.service, directory, { getSettings: () => fixture.settings });
    scheduler.createSchedule({ url: 'https://example.test/scheduled.bin', destination: directory, scheduledAt: new Date(Date.now() - 1000).toISOString() }, false);
    const check = scheduler.checkDueSchedules(); await waitFor(() => !!release);
    let settled = false; const drained = scheduler.stopAndDrain().then(() => { settled = true; });
    await new Promise(r => setTimeout(r, 20)); expect(settled).toBe(false);
    release('scheduled-gid'); await check; await drained;
    expect(fixture.db.listSchedules()[0].status).toBe('downloading'); await fixture.service.stop(); fixture.db.close();
  });
});

describe.runIf(process.platform === 'linux')('Verification process ownership', () => {
  function fakeApplication(extra = '') {
    const executable = path.join(directory, 'application'); const code = path.join(directory, 'application.cjs');
    fs.writeFileSync(executable, '#!/bin/sh\nshift\nexec node "' + code + '" "$@"\n', { mode: 0o700 });
    fs.writeFileSync(code, `const fs=require('fs');process.on('SIGTERM',()=>setTimeout(()=>process.exit(0),100));
      ${extra}
      fs.writeFileSync(${JSON.stringify(path.join(directory, 'pid'))},String(process.pid));setInterval(()=>{},1000);`);
    return executable;
  }
  it('waits for the actual child and its wrapper on repeated launches', async () => {
    const binary = fakeApplication();
    for (let attempt = 0; attempt < 3; attempt++) {
      const child = launchVerificationProcess(binary, [], { cwd: process.cwd() });
      try {
        await waitFor(() => !!child.pid && fs.existsSync(path.join(directory, 'pid')) && Number(fs.readFileSync(path.join(directory, 'pid'), 'utf8')) === child.pid); const pid = child.pid!;
        const result = await child.stop();
        expect(result).toMatchObject({ code: 0, forced: false, remaining: [], wrapperCode: 0 });
        expect(alive(pid)).toBe(false); expect(alive(child.child.pid!)).toBe(false);
      } finally { await child.stop().catch(() => {}); }
    }
  }, 20000);

  for (const signal of ['SIGTERM', 'SIGKILL'] as const) it(`cleans the child when the verification parent receives ${signal}`, async () => {
    const binary = fakeApplication(); const module = path.join(process.cwd(), 'scripts/verification-process.mjs');
    const parent = spawn('node', ['--input-type=module', '-e', `
      import {launchVerificationProcess} from ${JSON.stringify(module)};
      const p=launchVerificationProcess(${JSON.stringify(binary)},[],{cwd:${JSON.stringify(process.cwd())}});await p.closed;`], { stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } });
    const exited = new Promise(resolve => parent.once('close', resolve));
    await waitFor(() => fs.existsSync(path.join(directory, 'pid')));
    const pid = Number(fs.readFileSync(path.join(directory, 'pid'), 'utf8'));
    parent.kill(signal); await exited; await waitFor(() => !alive(pid)); expect(alive(pid)).toBe(false);
  }, 20000);

  it('removes a surviving descendant and reports forced cleanup as failure', async () => {
    const pidFile = path.join(directory, 'descendant');
    const binary = fakeApplication(`const child=require('child_process').spawn('node',['-e',"process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"],{stdio:'ignore'});fs.writeFileSync(${JSON.stringify(pidFile)},String(child.pid));`);
    const child = launchVerificationProcess(binary, [], { cwd: process.cwd() });
    await waitFor(() => fs.existsSync(pidFile)); const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    await expect(child.stop()).rejects.toThrow(/cleanup failed/);
    await waitFor(() => !alive(pid)); expect(alive(pid)).toBe(false);
  }, 20000);
});
