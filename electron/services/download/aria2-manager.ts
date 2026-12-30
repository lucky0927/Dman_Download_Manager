import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { resolveBundledAria2Candidates } from '../runtime-paths';
import { Aria2RpcClient } from './aria2-rpc-client';
import type {
  Aria2ManagerOptions,
  Aria2RpcClientInterface,
  BinaryResolutionResult,
} from './download-types';

function isExecutableFile(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    if (process.platform === 'win32') return true;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findInSystemPath(exeName: string): string | null {
  const rawPath = process.env.PATH || '';
  const segments = rawPath.split(path.delimiter).filter(Boolean);
  for (const dir of segments) {
    const candidate = path.join(dir, exeName);
    if (isExecutableFile(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function resolveAria2Binary(
  customPath?: string,
  options: { skipBundled?: boolean } = {}
): BinaryResolutionResult {
  if (customPath && customPath.trim().length > 0 && !customPath.includes('\0')) {
    const resolvedCustom = path.resolve(customPath.trim());
    if (isExecutableFile(resolvedCustom)) {
      return {
        found: true,
        binaryPath: resolvedCustom,
        source: 'configured',
        diagnosticMessage: `Using configured aria2 binary at ${resolvedCustom}`,
      };
    }
    return {
      found: false,
      binaryPath: null,
      source: 'missing',
      diagnosticMessage: `Configured aria2 binary was not found or is not executable: ${resolvedCustom}`,
    };
  }

  const exeName = process.platform === 'win32' ? 'aria2c.exe' : 'aria2c';

  if (!options.skipBundled) {
    // 1. Check packaged resources/bin (release build) or local resources/bin/<platform>
    const bundledCandidates = resolveBundledAria2Candidates({
      platform: process.platform,
      resourcesPath: process.resourcesPath,
      cwd: process.cwd(),
    });

    for (const bundled of bundledCandidates) {
      if (isExecutableFile(bundled)) {
        return {
          found: true,
          binaryPath: bundled,
          source: 'bundled',
          diagnosticMessage: `Using bundled aria2 binary at ${bundled}`,
        };
      }
    }
  }

  // 2. Check standard OS locations
  const systemCandidates =
    process.platform === 'win32'
      ? [
          path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'aria2', exeName),
          path.join(
            process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
            'aria2',
            exeName
          ),
          path.join(process.env['LOCALAPPDATA'] || '', 'aria2', exeName),
        ]
      : ['/usr/bin/aria2c', '/usr/local/bin/aria2c', '/opt/homebrew/bin/aria2c', '/snap/bin/aria2c'];

  for (const candidate of systemCandidates) {
    if (candidate && isExecutableFile(candidate)) {
      return {
        found: true,
        binaryPath: candidate,
        source: 'system',
        diagnosticMessage: `Using system aria2 binary at ${candidate}`,
      };
    }
  }

  // 3. Explicit PATH search
  const fromPath = findInSystemPath(exeName);
  if (fromPath) {
    return {
      found: true,
      binaryPath: fromPath,
      source: 'path',
      diagnosticMessage: `Using PATH aria2 binary at ${fromPath}`,
    };
  }

  const installHint =
    process.platform === 'win32'
      ? 'Install aria2 and add aria2c.exe to PATH, or configure its path in Settings.'
      : 'Install aria2 (e.g., sudo apt install aria2) or configure its binary path in Settings.';

  return {
    found: false,
    binaryPath: null,
    source: 'missing',
    diagnosticMessage: `aria2 binary (${exeName}) not found in bundled resources, standard directories, or PATH. ${installHint}`,
  };
}

function findFreeLoopbackPort(preferredPort = process.env.VITEST ? 0 : 6800): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      const fallback = net.createServer();
      fallback.unref();
      fallback.on('error', reject);
      fallback.listen(0, '127.0.0.1', () => {
        const addr = fallback.address();
        const port = typeof addr === 'object' && addr ? addr.port : 6800;
        fallback.close(() => resolve(port));
      });
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : preferredPort;
      server.close(() => resolve(port));
    });
  });
}

export interface Aria2ManagerEvents {
  onStatusChanged?: () => void;
  onUnexpectedExit?: (code: number | null, signal: NodeJS.Signals | null) => void;
  onRestarted?: () => void;
}

export class Aria2Manager {
  private process: ChildProcess | null = null;
  private rpcClient: Aria2RpcClient | null = null;
  private port: number | null = null;
  private secret: string;
  private connected = false;
  private stopping = false;
  private version = 'aria2 (Not Running)';
  private enabledFeatures: string[] = [];
  private lastError: string | null = null;
  private startingPromise: Promise<boolean> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  private restartTimestamps: number[] = [];
  private readonly closedProcesses = new WeakSet<ChildProcess>();

  constructor(
    private options: Aria2ManagerOptions,
    private events: Aria2ManagerEvents = {}
  ) {
    this.secret = options.secret ?? crypto.randomBytes(24).toString('hex');
  }

  isConnected(): boolean {
    return this.connected && this.rpcClient !== null;
  }

  getVersionString(): string {
    return this.version;
  }

  getEnabledFeatures(): string[] {
    return [...this.enabledFeatures];
  }

  isFtpSupported(): boolean {
    if (this.enabledFeatures.length === 0) return true;
    // aria2 supports FTP by default unless compiled out; report true if present or standard build
    return !this.enabledFeatures.some((f) => f.toLowerCase() === 'no-ftp');
  }

  isBitTorrentSupported(): boolean {
    if (this.enabledFeatures.length === 0) return true;
    return this.enabledFeatures.some((f) => f.toLowerCase() === 'bittorrent');
  }

  getLastError(): string | null {
    return this.lastError;
  }

  getRpcPort(): number | null {
    return this.port;
  }

  getProcessId(): number | null { return this.process?.pid ?? null; }

  getRpcClient(): Aria2RpcClientInterface {
    if (!this.rpcClient || !this.connected) {
      throw new Error(this.lastError || 'aria2 RPC client is not connected');
    }
    return this.rpcClient;
  }

  updateOptions(partial: Partial<Aria2ManagerOptions>): void {
    this.options = { ...this.options, ...partial };
  }

  async start(): Promise<boolean> {
    if (this.connected && this.process && this.rpcClient) {
      return true;
    }
    if (this.startingPromise) {
      return this.startingPromise;
    }

    this.stopping = false;
    this.startingPromise = this.doStart();
    try {
      return await this.startingPromise;
    } finally {
      this.startingPromise = null;
    }
  }

  private async doStart(skipBundledFallback = false): Promise<boolean> {
    // Prevent duplicate processes if a leftover handle exists
    if (this.process) {
      await this.terminateProcess();
    }

    const resolution = resolveAria2Binary(this.options.binaryPath, {
      skipBundled: skipBundledFallback,
    });
    if (!resolution.found || !resolution.binaryPath) {
      this.lastError = resolution.diagnosticMessage;
      this.version = 'aria2 (Unavailable)';
      this.connected = false;
      this.rpcClient = null;
      this.events.onStatusChanged?.();
      return false;
    }

    try {
      this.port = this.options.port ?? (await findFreeLoopbackPort(6800));
    } catch (err) {
      this.lastError = `Failed to allocate local RPC port: ${(err as Error).message}`;
      this.connected = false;
      this.events.onStatusChanged?.();
      return false;
    }

    // Rotate secret on fresh spawn unless caller explicitly provided one (e.g., tests)
    if (!this.options.secret) {
      this.secret = crypto.randomBytes(24).toString('hex');
    }

    if (!fs.existsSync(this.options.downloadDir)) {
      try {
        fs.mkdirSync(this.options.downloadDir, { recursive: true });
      } catch {
        // Ignore; per-task validation handles directory creation errors cleanly
      }
    }

    const args = [
      '--enable-rpc=true',
      '--rpc-listen-all=false',
      `--rpc-listen-port=${this.port}`,
      `--rpc-secret=${this.secret}`,
      '--continue=true',
      '--auto-file-renaming=true',
      '--allow-overwrite=false',
      '--file-allocation=none',
      `--dir=${this.options.downloadDir}`,
      `--max-concurrent-downloads=${Math.max(1, this.options.maxConcurrentDownloads ?? 3)}`,
      `--max-overall-download-limit=${
        this.options.maxOverallDownloadLimitKbps && this.options.maxOverallDownloadLimitKbps > 0
          ? `${this.options.maxOverallDownloadLimitKbps}K`
          : '0'
      }`,
      `--max-overall-upload-limit=${
        this.options.maxOverallUploadLimitKbps && this.options.maxOverallUploadLimitKbps > 0
          ? `${this.options.maxOverallUploadLimitKbps}K`
          : '0'
      }`,
      '--listen-port=51413-52413',
      '--dht-listen-port=51413-52413',
      '--enable-dht=true',
      '--dht-entry-point=router.bittorrent.com:6881',
      '--enable-peer-exchange=true',
      '--bt-enable-lpd=true',
      '--bt-min-crypto-level=arc4',
      '--bt-require-crypto=false',
      '--follow-torrent=true',
      '--seed-time=0',
      '--seed-ratio=0.0',
      '--bt-max-peers=55',
      '--quiet=true',
    ];

    try {
      const spawnEnv: NodeJS.ProcessEnv = { ...process.env };
      if (process.platform === 'linux') {
        const binDir = path.dirname(resolution.binaryPath);
        spawnEnv.LD_LIBRARY_PATH = spawnEnv.LD_LIBRARY_PATH
          ? `${binDir}${path.delimiter}${spawnEnv.LD_LIBRARY_PATH}`
          : binDir;
      }

      this.process = spawn(resolution.binaryPath, args, {
        stdio: ['ignore', 'ignore', 'pipe'],
        windowsHide: true,
        shell: false,
        env: spawnEnv,
      });
    } catch (err) {
      this.lastError = `Failed to spawn aria2c: ${(err as Error).message}`;
      this.connected = false;
      this.version = 'aria2 (Spawn Failed)';
      this.events.onStatusChanged?.();
      return false;
    }

    let stderrBuffer = '';
    const child = this.process;
    child.once('close', () => this.closedProcesses.add(child));
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrBuffer += chunk.toString();
      if (stderrBuffer.length > 2048) {
        stderrBuffer = stderrBuffer.slice(-2048);
      }
    });

    child.on('error', (err) => {
      if (this.process !== child) return;
      this.lastError = err.message;
      this.connected = false;
      this.rpcClient = null;
      this.version = 'aria2 (Unavailable)';
      this.process = null;
      this.events.onStatusChanged?.();
    });

    child.on('exit', (code, signal) => {
      if (this.process !== child) return;
      const wasConnected = this.connected;
      this.connected = false;
      this.rpcClient = null;
      this.process = null;
      this.stopHealthMonitor();

      if (!this.stopping) {
        this.version = 'aria2 (Stopped)';
        if (stderrBuffer.trim()) {
          this.lastError = stderrBuffer.trim();
        } else if (code !== 0) {
          this.lastError = `aria2c exited unexpectedly (code=${code ?? 'null'}, signal=${signal ?? 'none'})`;
        }
        this.events.onStatusChanged?.();
        if (wasConnected) {
          this.events.onUnexpectedExit?.(code, signal);
          if (this.options.autoRestartOnCrash !== false) {
            void this.attemptSafeRestart();
          }
        }
      }
    });

    const client = new Aria2RpcClient(this.port, this.secret);
    const timeoutMs = this.options.startupTimeoutMs ?? 5000;
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      if (this.process !== child) {
        this.lastError = stderrBuffer.trim() || 'aria2c exited during startup';
        this.version = 'aria2 (Stopped)';
        if (resolution.source === 'bundled' && !skipBundledFallback) {
          const fallbackCandidate = resolveAria2Binary(undefined, { skipBundled: true });
          if (fallbackCandidate.found) {
            return this.doStart(true);
          }
        }
        this.events.onStatusChanged?.();
        return false;
      }

      try {
        const info = await client.getVersion();
        this.rpcClient = client;
        this.connected = true;
        this.version = `aria2 ${info.version}`;
        this.enabledFeatures = Array.isArray(info.enabledFeatures) ? info.enabledFeatures : [];
        this.lastError = null;
        this.startHealthMonitor();
        this.events.onStatusChanged?.();
        return true;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }

    this.lastError = stderrBuffer.trim() || `Timed out waiting for aria2 RPC (${timeoutMs}ms)`;
    this.connected = false;
    this.rpcClient = null;
    this.version = 'aria2 (Timeout)';
    await this.terminateProcess();
    this.events.onStatusChanged?.();
    return false;
  }

  private async attemptSafeRestart(): Promise<void> {
    if (this.stopping) return;
    const now = Date.now();
    this.restartTimestamps = this.restartTimestamps.filter((ts) => now - ts < 60_000);
    if (this.restartTimestamps.length >= 3) {
      this.lastError = 'aria2 crashed repeatedly; automatic restart paused.';
      this.events.onStatusChanged?.();
      return;
    }

    this.restartTimestamps.push(now);
    await new Promise((r) => setTimeout(r, 750));
    if (this.stopping) return;

    const ok = await this.start();
    if (ok) {
      this.events.onRestarted?.();
    }
  }

  private startHealthMonitor(): void {
    this.stopHealthMonitor();
    this.healthTimer = setInterval(() => {
      void this.checkHealth();
    }, 10_000);
    this.healthTimer.unref?.();
  }

  private stopHealthMonitor(): void {
    if (this.healthTimer) {
      clearInterval(this.healthTimer);
      this.healthTimer = null;
    }
  }

  async checkHealth(): Promise<boolean> {
    if (!this.connected || !this.rpcClient || !this.process) {
      return false;
    }
    try {
      await this.rpcClient.getVersion();
      return true;
    } catch (err) {
      this.lastError = `aria2 health check failed: ${(err as Error).message}`;
      return false;
    }
  }

  private async terminateProcess(proc = this.process): Promise<void> {
    if (this.process === proc) this.process = null;
    if (!proc || this.closedProcesses.has(proc)) return;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let forced = false;
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer); clearTimeout(deadline);
        proc.removeListener('close', done);
        reject(error);
      };
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(deadline);
        if (forced) reject(new Error('aria2 required forced termination'));
        else resolve();
      };

      const timer = setTimeout(() => {
        forced = true;
        try {
          proc.kill('SIGKILL');
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ESRCH') fail(error as Error);
        }
      }, 1500);
      const deadline = setTimeout(() => {
        fail(new Error('aria2 process did not close after termination'));
      }, 4000);

      proc.once('close', done);

      try {
        if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGTERM');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') fail(error as Error);
      }
    });
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.stopHealthMonitor();
    const proc = this.process;

    if (this.connected && this.rpcClient) {
      try {
        await this.rpcClient.forceShutdown();
      } catch {
        // Ignore shutdown RPC error if already closing
      }
    }

    this.connected = false;
    this.rpcClient = null;
    await this.terminateProcess(proc);
    this.version = 'aria2 (Stopped)';
    this.events.onStatusChanged?.();
  }
}
