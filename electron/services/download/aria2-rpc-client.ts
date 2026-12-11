import crypto from 'node:crypto';
import type {
  Aria2FileInfo,
  Aria2GlobalStat,
  Aria2PeerInfo,
  Aria2RpcClientInterface,
  Aria2ServerGroup,
  Aria2TaskStatus,
  Aria2VersionInfo,
} from './download-types';

export const DEFAULT_STATUS_KEYS = [
  'gid',
  'status',
  'totalLength',
  'completedLength',
  'uploadLength',
  'downloadSpeed',
  'uploadSpeed',
  'dir',
  'files',
  'followedBy',
  'following',
  'belongsTo',
  'infoHash',
  'numSeeders',
  'seeder',
  'connections',
  'bittorrent',
  'errorCode',
  'errorMessage',
];

const ALLOWED_RPC_METHODS = new Set([
  'aria2.getVersion',
  'aria2.getGlobalStat',
  'aria2.addUri',
  'aria2.addTorrent',
  'aria2.pause',
  'aria2.forcePause',
  'aria2.pauseAll',
  'aria2.forcePauseAll',
  'aria2.unpause',
  'aria2.unpauseAll',
  'aria2.remove',
  'aria2.forceRemove',
  'aria2.removeDownloadResult',
  'aria2.tellStatus',
  'aria2.tellActive',
  'aria2.tellWaiting',
  'aria2.tellStopped',
  'aria2.getFiles',
  'aria2.getPeers',
  'aria2.getServers',
  'aria2.changeOption',
  'aria2.changeGlobalOption',
  'aria2.getOption',
  'aria2.shutdown',
  'aria2.forceShutdown',
]);

interface JsonRpcResponse<T> {
  id?: string;
  jsonrpc?: string;
  result?: T;
  error?: {
    code: number;
    message: string;
  };
}

export class Aria2RpcError extends Error {
  constructor(
    message: string,
    public readonly code: number = -1
  ) {
    super(message);
    this.name = 'Aria2RpcError';
  }
}

export function validateGid(gid: string): string {
  if (typeof gid !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(gid.trim())) {
    throw new Aria2RpcError('Invalid aria2 GID parameter', -32602);
  }
  return gid.trim();
}

export function validateUris(uris: string[]): string[] {
  if (!Array.isArray(uris) || uris.length === 0) {
    throw new Aria2RpcError('At least one valid URI is required', -32602);
  }
  return uris.map((raw) => {
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      throw new Aria2RpcError('Download URI must be a non-empty string', -32602);
    }
    let parsed: URL;
    try {
      parsed = new URL(raw.trim());
    } catch {
      throw new Aria2RpcError(`Malformed URL: ${raw}`, -32602);
    }
    if (!['http:', 'https:', 'ftp:', 'magnet:'].includes(parsed.protocol)) {
      throw new Aria2RpcError(`Unsupported URI protocol: ${parsed.protocol}`, -32602);
    }
    if (parsed.protocol === 'magnet:') {
      return raw.trim();
    }
    return parsed.toString();
  });
}

export function validateTorrentBase64(torrentBase64: string): string {
  if (typeof torrentBase64 !== 'string' || torrentBase64.trim().length === 0) {
    throw new Aria2RpcError('Torrent payload must be a non-empty base64 string', -32602);
  }
  const clean = torrentBase64.trim();
  if (!/^[A-Za-z0-9+/=]+$/.test(clean) || clean.length % 4 !== 0) {
    throw new Aria2RpcError('Malformed base64 torrent payload', -32602);
  }
  return clean;
}

export function sanitizeRpcOptions(options: Record<string, string>): Record<string, string> {
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(options)) {
    if (!/^[a-z0-9-]+$/i.test(key)) {
      throw new Aria2RpcError(`Invalid aria2 option key: ${key}`, -32602);
    }
    if (typeof value !== 'string') {
      throw new Aria2RpcError(`Option value for ${key} must be a string`, -32602);
    }
    if (value.includes('\0')) {
      throw new Aria2RpcError(`Invalid null byte in option ${key}`, -32602);
    }
    sanitized[key] = value;
  }
  return sanitized;
}

export class Aria2RpcClient implements Aria2RpcClientInterface {
  private readonly endpoint: string;

  constructor(
    port: number,
    private readonly secret: string,
    private readonly requestTimeoutMs = 5000
  ) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`Invalid loopback RPC port: ${port}`);
    }
    if (!secret || secret.length < 16) {
      throw new Error('RPC secret must be at least 16 characters');
    }
    // Strictly bind client endpoint to local loopback interface 127.0.0.1
    this.endpoint = `http://127.0.0.1:${port}/jsonrpc`;
  }

  async callRpc<T>(method: string, params: unknown[] = []): Promise<T> {
    if (!ALLOWED_RPC_METHODS.has(method)) {
      throw new Aria2RpcError(`Disallowed aria2 RPC method: ${method}`, -32601);
    }
    if (!Array.isArray(params)) {
      throw new Aria2RpcError('RPC params must be an array', -32602);
    }

    const id = crypto.randomUUID();
    const payload = {
      jsonrpc: '2.0',
      id,
      method,
      params: [`token:${this.secret}`, ...params],
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.requestTimeoutMs);

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Aria2RpcError(`aria2 RPC HTTP ${response.status}`, response.status);
      }

      let data: JsonRpcResponse<T>;
      try {
        data = (await response.json()) as JsonRpcResponse<T>;
      } catch {
        throw new Aria2RpcError('Malformed JSON response from aria2 RPC', -32700);
      }

      if (!data || typeof data !== 'object' || data.jsonrpc !== '2.0') {
        throw new Aria2RpcError('Invalid JSON-RPC 2.0 envelope from aria2', -32600);
      }

      if (data.error) {
        throw new Aria2RpcError(
          data.error.message || 'Unknown aria2 RPC error',
          typeof data.error.code === 'number' ? data.error.code : -1
        );
      }

      if (data.result === undefined) {
        throw new Aria2RpcError(`Missing result in aria2 RPC response for ${method}`, -32603);
      }

      return data.result;
    } catch (err) {
      if (err instanceof Aria2RpcError) throw err;
      if ((err as Error).name === 'AbortError') {
        throw new Aria2RpcError(`aria2 RPC timeout after ${this.requestTimeoutMs}ms`, -32000);
      }
      throw new Aria2RpcError((err as Error).message || 'aria2 RPC request failed', -32000);
    } finally {
      clearTimeout(timer);
    }
  }

  getVersion(): Promise<Aria2VersionInfo> {
    return this.callRpc<Aria2VersionInfo>('aria2.getVersion');
  }

  getGlobalStat(): Promise<Aria2GlobalStat> {
    return this.callRpc<Aria2GlobalStat>('aria2.getGlobalStat');
  }

  async addUri(uris: string[], options: Record<string, string> = {}): Promise<string> {
    const validUris = validateUris(uris);
    const validOpts = sanitizeRpcOptions(options);
    return this.callRpc<string>('aria2.addUri', [validUris, validOpts]);
  }

  async addTorrent(
    torrentBase64: string,
    uris: string[] = [],
    options: Record<string, string> = {}
  ): Promise<string> {
    const validTorrent = validateTorrentBase64(torrentBase64);
    const validUris = Array.isArray(uris) && uris.length > 0 ? validateUris(uris) : [];
    const validOpts = sanitizeRpcOptions(options);
    return this.callRpc<string>('aria2.addTorrent', [validTorrent, validUris, validOpts]);
  }

  async pause(gid: string): Promise<string> {
    return this.callRpc<string>('aria2.pause', [validateGid(gid)]);
  }

  async forcePause(gid: string): Promise<string> {
    return this.callRpc<string>('aria2.forcePause', [validateGid(gid)]);
  }

  pauseAll(): Promise<string> {
    return this.callRpc<string>('aria2.pauseAll');
  }

  forcePauseAll(): Promise<string> {
    return this.callRpc<string>('aria2.forcePauseAll');
  }

  async unpause(gid: string): Promise<string> {
    return this.callRpc<string>('aria2.unpause', [validateGid(gid)]);
  }

  unpauseAll(): Promise<string> {
    return this.callRpc<string>('aria2.unpauseAll');
  }

  async remove(gid: string): Promise<string> {
    return this.callRpc<string>('aria2.remove', [validateGid(gid)]);
  }

  async forceRemove(gid: string): Promise<string> {
    return this.callRpc<string>('aria2.forceRemove', [validateGid(gid)]);
  }

  async removeDownloadResult(gid: string): Promise<string> {
    return this.callRpc<string>('aria2.removeDownloadResult', [validateGid(gid)]);
  }

  async tellStatus(gid: string, keys: string[] = DEFAULT_STATUS_KEYS): Promise<Aria2TaskStatus> {
    return this.callRpc<Aria2TaskStatus>('aria2.tellStatus', [validateGid(gid), keys]);
  }

  tellActive(keys: string[] = DEFAULT_STATUS_KEYS): Promise<Aria2TaskStatus[]> {
    return this.callRpc<Aria2TaskStatus[]>('aria2.tellActive', [keys]);
  }

  tellWaiting(offset = 0, num = 100, keys: string[] = DEFAULT_STATUS_KEYS): Promise<Aria2TaskStatus[]> {
    const safeOffset = Math.max(0, Math.floor(offset));
    const safeNum = Math.min(1000, Math.max(1, Math.floor(num)));
    return this.callRpc<Aria2TaskStatus[]>('aria2.tellWaiting', [safeOffset, safeNum, keys]);
  }

  tellStopped(offset = 0, num = 100, keys: string[] = DEFAULT_STATUS_KEYS): Promise<Aria2TaskStatus[]> {
    const safeOffset = Math.max(0, Math.floor(offset));
    const safeNum = Math.min(1000, Math.max(1, Math.floor(num)));
    return this.callRpc<Aria2TaskStatus[]>('aria2.tellStopped', [safeOffset, safeNum, keys]);
  }

  async getFiles(gid: string): Promise<Aria2FileInfo[]> {
    return this.callRpc<Aria2FileInfo[]>('aria2.getFiles', [validateGid(gid)]);
  }

  async getPeers(gid: string): Promise<Aria2PeerInfo[]> {
    return this.callRpc<Aria2PeerInfo[]>('aria2.getPeers', [validateGid(gid)]);
  }

  async getServers(gid: string): Promise<Aria2ServerGroup[]> {
    return this.callRpc<Aria2ServerGroup[]>('aria2.getServers', [validateGid(gid)]);
  }

  async changeOption(gid: string, options: Record<string, string>): Promise<string> {
    return this.callRpc<string>('aria2.changeOption', [
      validateGid(gid),
      sanitizeRpcOptions(options),
    ]);
  }

  async changeGlobalOption(options: Record<string, string>): Promise<string> {
    return this.callRpc<string>('aria2.changeGlobalOption', [sanitizeRpcOptions(options)]);
  }

  async getOption(gid: string): Promise<Record<string, string>> {
    return this.callRpc<Record<string, string>>('aria2.getOption', [validateGid(gid)]);
  }

  shutdown(): Promise<string> {
    return this.callRpc<string>('aria2.shutdown');
  }

  forceShutdown(): Promise<string> {
    return this.callRpc<string>('aria2.forceShutdown');
  }
}
