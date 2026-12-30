import { ipcAuthorization, trustedIpcEvent } from './helpers/ipc';
// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { IpcMain } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseService } from '../electron/services/database';
import { Aria2Manager } from '../electron/services/download/aria2-manager';
import {
  Aria2RpcClient,
  validateUris,
} from '../electron/services/download/aria2-rpc-client';
import { DownloadService } from '../electron/services/download/download-service';
import {
  encodeBencode,
  parseMagnetUri,
  parseTorrentBuffer,
} from '../electron/services/download/torrent-utils';
import { registerIpcHandlers } from '../electron/main/ipc-handlers';
import type {
  Aria2FileInfo,
  Aria2PeerInfo,
  Aria2RpcClientInterface,
  Aria2TaskStatus,
} from '../electron/services/download/download-types';
import type { AppSettings } from '../electron/types/ipc';

function buildFixtureTorrent(options?: { multiFile?: boolean; name?: string }) {
  const name = options?.name ?? (options?.multiFile ? 'linux-iso-bundle' : 'ubuntu-test.iso');
  const pieceHash = crypto.createHash('sha1').update('fixture-piece-0').digest();
  const info: Record<string, unknown> = options?.multiFile
    ? {
        name,
        'piece length': 16384,
        pieces: pieceHash,
        files: [
          { length: 4096, path: ['README.txt'] },
          { length: 8192, path: ['dist', 'image.iso'] },
        ],
      }
    : {
        name,
        'piece length': 16384,
        pieces: pieceHash,
        length: 16384,
      };

  const infoEncoded = encodeBencode(info);
  const expectedInfoHash = crypto.createHash('sha1').update(infoEncoded).digest('hex');

  const torrentBuf = encodeBencode({
    announce: 'http://127.0.0.1:6969/announce',
    'announce-list': [['http://127.0.0.1:6969/announce']],
    info,
  });

  return { torrentBuf, expectedInfoHash, name };
}

describe('Phase 03B Magnet URI & .torrent Parser Validation', () => {
  it('parses valid hex and base32 magnet URIs with display name, trackers, and length', () => {
    const hexHash = '0123456789abcdef0123456789abcdef01234567';
    const meta = parseMagnetUri(
      `magnet:?xt=urn:btih:${hexHash}&dn=Ubuntu%2024.04%20LTS&xl=1048576&tr=https%3A%2F%2Ftracker.example.org%2Fannounce`
    );
    expect(meta.sourceType).toBe('magnet');
    expect(meta.infoHash).toBe(hexHash);
    expect(meta.name).toBe('Ubuntu 24.04 LTS');
    expect(meta.totalSizeBytes).toBe(1048576);
    expect(meta.trackers).toEqual(['https://tracker.example.org/announce']);

    // Base32 32-char hash (all 'A' = 20 zero bytes)
    const b32Meta = parseMagnetUri('magnet:?xt=urn:btih:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    expect(b32Meta.infoHash).toBe('0000000000000000000000000000000000000000');
  });

  it('rejects malformed or unsupported magnet URIs', () => {
    expect(() => parseMagnetUri('')).toThrow(/cannot be empty/);
    expect(() => parseMagnetUri('https://example.com/file.zip')).toThrow(/must start with "magnet:\?"/);
    expect(() => parseMagnetUri('magnet:?dn=NoHash')).toThrow(/missing required "xt"/);
    expect(() => parseMagnetUri('magnet:?xt=urn:btih:short')).toThrow(/40 hex or 32 base32/);
  });

  it('parses valid single-file and multi-file .torrent buffers and rejects invalid files', () => {
    const single = buildFixtureTorrent({ multiFile: false });
    const parsedSingle = parseTorrentBuffer(single.torrentBuf);
    expect(parsedSingle.infoHash).toBe(single.expectedInfoHash);
    expect(parsedSingle.name).toBe('ubuntu-test.iso');
    expect(parsedSingle.totalSizeBytes).toBe(16384);
    expect(parsedSingle.files).toHaveLength(1);
    expect(parsedSingle.trackers).toEqual(['http://127.0.0.1:6969/announce']);

    const multi = buildFixtureTorrent({ multiFile: true });
    const parsedMulti = parseTorrentBuffer(multi.torrentBuf);
    expect(parsedMulti.infoHash).toBe(multi.expectedInfoHash);
    expect(parsedMulti.totalSizeBytes).toBe(12288);
    expect(parsedMulti.files).toEqual([
      { index: 1, path: 'README.txt', length: 4096, selected: true },
      { index: 2, path: 'dist/image.iso', length: 8192, selected: true },
    ]);

    expect(() => parseTorrentBuffer(Buffer.alloc(0))).toThrow(/empty/);
    expect(() => parseTorrentBuffer(Buffer.from('not-bencode'))).toThrow(/unexpected bencode/);
    expect(() => parseTorrentBuffer(encodeBencode({ announce: 'http://x' }))).toThrow(/missing "info"/);
  });

  it('validates torrent RPC arguments in Aria2RpcClient', async () => {
    const client = new Aria2RpcClient(6800, 'secret-token-12345678');

    expect(validateUris(['magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567'])).toEqual([
      'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
    ]);
    await expect(client.addTorrent('not-valid-base64!')).rejects.toThrow(/Malformed base64/);
    await expect(client.getFiles('')).rejects.toThrow(/Invalid aria2 GID/);
    await expect(client.getPeers('bad gid!')).rejects.toThrow(/Invalid aria2 GID/);
    await expect(client.changeOption('gid1', { 'bad key': '1' })).rejects.toThrow(/Invalid aria2 option key/);
  });
});

describe('Phase 03B Torrent Service, Queue, Monitor & Restart Recovery (Mocked RPC)', () => {
  let tmpDir: string;
  let dbPath: string;
  let db: DatabaseService;
  let service: DownloadService;
  let settings: AppSettings;
  let mockTasks: Map<string, Aria2TaskStatus>;
  let mockFiles: Map<string, Aria2FileInfo[]>;
  let mockPeers: Map<string, Aria2PeerInfo[]>;
  let gidCounter: number;
  let mockRpc: Aria2RpcClientInterface;
  let mockManager: Aria2Manager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-bt-svc-'));
    dbPath = path.join(tmpDir, 'bt.db');
    db = new DatabaseService(dbPath);
    mockTasks = new Map();
    mockFiles = new Map();
    mockPeers = new Map();
    gidCounter = 1;

    settings = {
      theme: 'dark',
      language: 'en',
      downloadDir: tmpDir,
      maxConcurrentDownloads: 2,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
    };

    mockRpc = {
      getVersion: vi.fn(async () => ({
        version: '1.37.0',
        enabledFeatures: ['BitTorrent', 'HTTPS', 'FTP'],
      })),
      getGlobalStat: vi.fn(async () => ({
        downloadSpeed: '4096',
        uploadSpeed: '1024',
        numActive: String([...mockTasks.values()].filter((t) => t.status === 'active').length),
        numWaiting: '0',
        numStopped: '0',
        numStoppedTotal: '0',
      })),
      addUri: vi.fn(async (uris, options) => {
        const gid = `gid-${gidCounter++}`;
        mockTasks.set(gid, {
          gid,
          status: 'active',
          totalLength: '0',
          completedLength: '0',
          uploadLength: '0',
          downloadSpeed: '0',
          uploadSpeed: '0',
          dir: options?.dir || tmpDir,
          files: [],
        });
        return gid;
      }),
      addTorrent: vi.fn(async (_b64, _uris, options) => {
        const gid = `gid-${gidCounter++}`;
        mockTasks.set(gid, {
          gid,
          status: 'active',
          totalLength: '12288',
          completedLength: '4096',
          uploadLength: '512',
          downloadSpeed: '2048',
          uploadSpeed: '512',
          connections: '4',
          numSeeders: '2',
          seeder: 'false',
          infoHash: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          bittorrent: { info: { name: 'linux-iso-bundle' } },
          dir: options?.dir || tmpDir,
          files: [
            {
              index: '1',
              path: path.join(options?.dir || tmpDir, 'linux-iso-bundle', 'README.txt'),
              length: '4096',
              completedLength: '4096',
              selected: 'true',
            },
            {
              index: '2',
              path: path.join(options?.dir || tmpDir, 'linux-iso-bundle', 'dist', 'image.iso'),
              length: '8192',
              completedLength: '0',
              selected: 'true',
            },
          ],
        });
        mockFiles.set(gid, mockTasks.get(gid)!.files!);
        mockPeers.set(gid, [
          {
            peerId: 'peer1',
            ip: '198.51.100.10',
            port: '51413',
            downloadSpeed: '2048',
            uploadSpeed: '512',
            seeder: 'true',
          },
        ]);
        return gid;
      }),
      pause: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (t) t.status = 'paused';
        return gid;
      }),
      forcePause: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (t) t.status = 'paused';
        return gid;
      }),
      pauseAll: vi.fn(async () => 'OK'),
      forcePauseAll: vi.fn(async () => 'OK'),
      unpause: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (!t) throw new Error('GID not found');
        t.status = 'active';
        return gid;
      }),
      unpauseAll: vi.fn(async () => 'OK'),
      remove: vi.fn(async (gid) => gid),
      forceRemove: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (t) t.status = 'removed';
        return gid;
      }),
      removeDownloadResult: vi.fn(async (gid) => {
        mockTasks.delete(gid);
        return 'OK';
      }),
      tellStatus: vi.fn(async (gid) => {
        const t = mockTasks.get(gid);
        if (!t) throw new Error('GID not found');
        return t;
      }),
      tellActive: vi.fn(async () => [...mockTasks.values()].filter((t) => t.status === 'active')),
      tellWaiting: vi.fn(async () => [...mockTasks.values()].filter((t) => t.status === 'waiting')),
      tellStopped: vi.fn(async () =>
        [...mockTasks.values()].filter((t) => ['complete', 'error', 'removed'].includes(t.status))
      ),
      getFiles: vi.fn(async (gid) => mockFiles.get(gid) ?? []),
      getPeers: vi.fn(async (gid) => mockPeers.get(gid) ?? []),
      getServers: vi.fn(async () => []),
      changeOption: vi.fn(async () => 'OK'),
      changeGlobalOption: vi.fn(async () => 'OK'),
      getOption: vi.fn(async () => ({})),
      shutdown: vi.fn(async () => 'OK'),
      forceShutdown: vi.fn(async () => 'OK'),
    };

    mockManager = {
      isConnected: () => true,
      getVersionString: () => 'aria2 1.37.0',
      isFtpSupported: () => true,
      isBitTorrentSupported: () => true,
      getLastError: () => null,
      getRpcClient: () => mockRpc,
      start: vi.fn(async () => true),
      stop: vi.fn(async () => {}),
      updateOptions: vi.fn(),
    } as unknown as Aria2Manager;

    service = new DownloadService(db, mockManager, () => settings);
  });

  afterEach(async () => {
    await service.stop();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('submits magnet URI, follows followedBy metadata handoff, tracks peers/seeding, and inspects details', async () => {
    const hash = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const created = await service.addTorrentDownload({
      sourceType: 'magnet',
      magnetUri: `magnet:?xt=urn:btih:${hash}&dn=Debian%20ISO`,
      maxUploadLimitKbps: 256,
      seedRatio: 1,
      startImmediately: true,
    });

    expect(created.sourceType).toBe('magnet');
    expect(created.status).toBe('active');
    expect(created.infoHash).toBe(hash);

    // Simulate aria2 metadata GID completing with followedBy -> real swarm GID
    const metaGid = created.gid!;
    const realGid = 'gid-real-bt';
    mockTasks.get(metaGid)!.status = 'complete';
    mockTasks.get(metaGid)!.followedBy = [realGid];
    mockTasks.set(realGid, {
      gid: realGid,
      status: 'active',
      totalLength: '100000',
      completedLength: '50000',
      uploadLength: '10000',
      downloadSpeed: '4096',
      uploadSpeed: '1024',
      connections: '6',
      numSeeders: '3',
      seeder: 'false',
      infoHash: hash,
      bittorrent: { info: { name: 'debian-12.iso' } },
      dir: tmpDir,
      files: [{ index: '1', path: path.join(tmpDir, 'debian-12.iso'), length: '100000', completedLength: '50000', selected: 'true' }],
    });
    mockFiles.set(realGid, mockTasks.get(realGid)!.files!);
    mockPeers.set(realGid, [
      { peerId: 'p1', ip: '203.0.113.5', port: '6881', downloadSpeed: '4096', uploadSpeed: '0', seeder: 'true' },
    ]);

    await service.syncWithAria2();
    expect(service.getDownloadById(created.id)?.gid).toBe(realGid);

    await service.syncWithAria2();
    const updated = service.getDownloadById(created.id)!;
    expect(updated.fileName).toBe('debian-12.iso');
    expect(updated.progressPercent).toBe(50);
    expect(updated.peersCount).toBe(6);
    expect(updated.seedersCount).toBe(3);
    expect(updated.uploadSpeed).toBe(1024);

    const details = await service.getTorrentDetails(created.id);
    expect(details.files).toHaveLength(1);
    expect(details.peers).toHaveLength(1);
    expect(details.peers[0].ip).toBe('203.0.113.5');

    // Update live options via aria2.changeOption
    const opted = await service.updateTorrentOptions(created.id, {
      maxSpeedLimitKbps: 1024,
      maxUploadLimitKbps: 128,
      seedRatio: 1.5,
    });
    expect(opted?.maxUploadLimitKbps).toBe(128);
    expect(mockRpc.changeOption).toHaveBeenCalledWith(realGid, {
      'max-download-limit': '1024K',
      'max-upload-limit': '128K',
      'seed-ratio': '1.5',
    });

    // Transition to seeding -> completed
    mockTasks.get(realGid)!.completedLength = '100000';
    mockTasks.get(realGid)!.seeder = 'true';
    await service.syncWithAria2();
    expect(service.getDownloadById(created.id)?.isSeeding).toBe(true);

    mockTasks.get(realGid)!.status = 'complete';
    await service.syncWithAria2();
    expect(service.getDownloadById(created.id)?.status).toBe('completed');
    expect(service.getDownloadById(created.id)?.isSeeding).toBe(false);
  });

  it('prevents [METADATA] pseudo-file corruption, guards premature metadata completion, and records diagnostics', async () => {
    const hash = 'cccccccccccccccccccccccccccccccccccccccc';
    const created = await service.addTorrentDownload({
      sourceType: 'magnet',
      magnetUri: `magnet:?xt=urn:btih:${hash}&dn=Ubuntu%2024.04%20ISO`,
      startImmediately: true,
    });

    const metaGid = created.gid!;
    mockTasks.set(metaGid, {
      gid: metaGid,
      status: 'active',
      totalLength: '1692',
      completedLength: '0',
      uploadLength: '0',
      downloadSpeed: '0',
      uploadSpeed: '0',
      connections: '14',
      numSeeders: '2',
      bittorrent: { announceList: [] } as unknown as Aria2TaskStatus['bittorrent'],
      dir: tmpDir,
      files: [],
    });

    await service.syncWithAria2();
    expect(service.getDownloadById(created.id)!.totalLength).toBe(0);

    mockTasks.set(metaGid, {
      gid: metaGid,
      status: 'active',
      totalLength: '1692',
      completedLength: '0',
      uploadLength: '0',
      downloadSpeed: '0',
      uploadSpeed: '0',
      connections: '14',
      numSeeders: '2',
      bittorrent: { announceList: [] } as unknown as Aria2TaskStatus['bittorrent'],
      dir: tmpDir,
      files: [
        {
          index: '1',
          path: '[METADATA]Ubuntu+24.04+ISO',
          length: '1692',
          completedLength: '0',
          selected: 'true',
        },
      ],
    });

    await service.syncWithAria2();
    const midMeta = service.getDownloadById(created.id)!;
    expect(midMeta.fileName).toBe('Ubuntu 24.04 ISO');
    expect(midMeta.filePath).toBe(path.join(tmpDir, 'Ubuntu 24.04 ISO'));
    expect(midMeta.totalLength).toBe(0);
    expect(midMeta.completedLength).toBe(0);
    expect(midMeta.peersCount).toBe(14);
    expect(midMeta.seedersCount).toBe(2);

    // Even if aria2 briefly reports status=complete on [METADATA] without followedBy, never mark completed!
    mockTasks.get(metaGid)!.status = 'complete';
    await service.syncWithAria2();
    expect(service.getDownloadById(created.id)!.status).toBe('active');

    // Now followedBy points to real payload GID -> transitions cleanly in a single poll
    const realGid = 'gid-payload-999';
    mockTasks.get(metaGid)!.followedBy = [realGid];
    mockTasks.set(realGid, {
      gid: realGid,
      status: 'active',
      totalLength: '204800',
      completedLength: '102400',
      uploadLength: '0',
      downloadSpeed: '8192',
      uploadSpeed: '1024',
      connections: '8',
      numSeeders: '5',
      seeder: 'false',
      infoHash: hash,
      bittorrent: { info: { name: 'ubuntu-24.04.iso' } },
      dir: tmpDir,
      files: [
        {
          index: '1',
          path: path.join(tmpDir, 'ubuntu-24.04.iso'),
          length: '204800',
          completedLength: '102400',
          selected: 'true',
        },
      ],
    });

    await service.syncWithAria2();
    const afterHandoff = service.getDownloadById(created.id)!;
    expect(afterHandoff.gid).toBe(realGid);
    expect(afterHandoff.fileName).toBe('ubuntu-24.04.iso');
    expect(afterHandoff.filePath).toBe(path.join(tmpDir, 'ubuntu-24.04.iso'));
    expect(afterHandoff.totalLength).toBe(204800);
    expect(afterHandoff.completedLength).toBe(102400);
    expect(afterHandoff.progressPercent).toBe(50);

    const diagnostics = service.getTorrentDiagnostics();
    expect(diagnostics.some((d) => d.event === 'metadata_poll' && d.metadataTotalBytes === 1692)).toBe(
      true
    );
    expect(diagnostics.some((d) => d.event === 'metadata_handoff' && d.gid === realGid)).toBe(true);
    expect(JSON.stringify(diagnostics)).not.toContain('token:');
  });

  it('validates .torrent files, selects files, prevents duplicates, supports pause/resume/cancel, and recovers after restart', async () => {
    const multi = buildFixtureTorrent({ multiFile: true });
    const torrentPath = path.join(tmpDir, 'bundle.torrent');
    fs.writeFileSync(torrentPath, multi.torrentBuf);

    const badPath = path.join(tmpDir, 'bad.txt');
    fs.writeFileSync(badPath, 'not a torrent');
    expect(() => service.previewTorrentFilePath(badPath)).toThrow(/\.torrent extension/);

    const preview = service.previewTorrentFilePath(torrentPath);
    expect(preview.torrentToken).toBeTruthy();
    expect(preview.files).toHaveLength(2);

    const added = await service.addTorrentDownload({
      sourceType: 'torrent',
      torrentToken: preview.torrentToken,
      selectedFileIndices: [2],
      maxUploadLimitKbps: 128,
      seedRatio: 0,
      startImmediately: true,
    });

    expect(added.sourceType).toBe('torrent');
    expect(added.selectedFiles).toEqual([2]);
    expect(added.totalLength).toBe(8192);
    expect(mockRpc.addTorrent).toHaveBeenCalledWith(
      multi.torrentBuf.toString('base64'),
      [],
      expect.objectContaining({
        'select-file': '2',
        'max-upload-limit': '128K',
      })
    );

    // Duplicate prevention across magnet with same infoHash
    await expect(
      service.addTorrentDownload({
        sourceType: 'magnet',
        magnetUri: `magnet:?xt=urn:btih:${multi.expectedInfoHash}`,
      })
    ).rejects.toThrow(/already active/);

    // Pause and resume
    const paused = await service.pauseDownload(added.id);
    expect(paused?.status).toBe('paused');
    const resumed = await service.resumeDownload(added.id);
    expect(resumed?.status).toBe('active');

    // Restart recovery: close DB and reopen fresh DownloadService
    await service.stop();
    db.close();
    mockTasks.clear();

    const db2 = new DatabaseService(dbPath);
    const svc2 = new DownloadService(db2, mockManager, () => ({
      ...settings,
      autoStartDownloads: false,
    }));
    await svc2.reconcileOnRestart(true);

    const recovered = svc2.getDownloadById(added.id);
    expect(recovered?.status).toBe('paused');
    expect(recovered?.torrentData).toBe(multi.torrentBuf.toString('base64'));

    // Resuming after restart re-submits via aria2.addTorrent using persisted torrentData
    const restarted = await svc2.resumeDownload(added.id);
    expect(restarted?.status).toBe('active');
    expect(mockRpc.addTorrent).toHaveBeenCalledTimes(2);

    // Cancel & remove cleanly
    const canceled = await svc2.cancelDownload(added.id);
    expect(canceled?.status).toBe('removed');
    expect(await svc2.removeDownloadRecord(added.id, false)).toBe(true);

    await svc2.stop();
    db2.close();
    db = new DatabaseService(dbPath);
    service = new DownloadService(db, mockManager, () => settings);
  });

  it('enforces queue concurrency limits across HTTP and torrent tasks and rejects invalid IPC payloads', async () => {
    const t1 = await service.addTorrentDownload({
      sourceType: 'magnet',
      magnetUri: 'magnet:?xt=urn:btih:1111111111111111111111111111111111111111',
      startImmediately: true,
    });
    const t2 = await service.addTorrentDownload({
      sourceType: 'magnet',
      magnetUri: 'magnet:?xt=urn:btih:2222222222222222222222222222222222222222',
      startImmediately: true,
    });
    const t3 = await service.addTorrentDownload({
      sourceType: 'magnet',
      magnetUri: 'magnet:?xt=urn:btih:3333333333333333333333333333333333333333',
      startImmediately: true,
    });

    expect(t1.status).toBe('active');
    expect(t2.status).toBe('active');
    expect(t3.status).toBe('queued');

    // IPC authorization & validation checks
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const fakeIpcMain = {
      handle: (channel: string, listener: (...args: unknown[]) => unknown) => {
        handlers.set(channel, listener);
      },
    } as unknown as IpcMain;

    registerIpcHandlers({
      authorization: ipcAuthorization,
      ipcMain: fakeIpcMain,
      getDownloadService: () => service,
      getDb: () => db,
      loadSettings: () => settings,
      saveSettings: () => true,
      windowControls: {
        minimize: vi.fn(),
        maximize: vi.fn(),
        close: vi.fn(),
        isMaximized: () => false,
        selectDirectory: async () => null,
        selectTorrentFile: async () => null,
      },
      shellControls: {
        openExternal: vi.fn(async () => {}),
        openPath: vi.fn(async () => ''),
        showItemInFolder: vi.fn(),
      },
    });

    await expect(handlers.get('torrent:previewMagnet')!(trustedIpcEvent, 'http://bad.com')).rejects.toThrow();
    await expect(handlers.get('torrent:add')!(trustedIpcEvent, { sourceType: 'invalid' })).rejects.toThrow();
    await expect(
      handlers.get('torrent:add')!(trustedIpcEvent, { sourceType: 'torrent', torrentToken: '../bad' })
    ).rejects.toThrow();
    await expect(handlers.get('torrent:getDetails')!(trustedIpcEvent, '../bad')).rejects.toThrow();
    await expect(
      handlers.get('torrent:updateOptions')!(trustedIpcEvent, t1.id, { seedRatio: -1 })
    ).rejects.toThrow();
  });
});

describe('Phase 03B Real aria2c Daemon Torrent Integration', () => {
  it('submits a deterministic local .torrent fixture to real aria2c, inspects files, pauses, updates options, and removes cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-real-bt-'));
    const db = new DatabaseService(path.join(tmpDir, 'real-bt.db'));
    const settings: AppSettings = {
      theme: 'dark',
      language: 'en',
      downloadDir: tmpDir,
      maxConcurrentDownloads: 3,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
    };

    const aria2 = new Aria2Manager({
      downloadDir: tmpDir,
      maxConcurrentDownloads: 3,
      autoRestartOnCrash: false,
    });
    const service = new DownloadService(db, aria2, () => settings);

    try {
      await service.start();
      expect(aria2.isConnected()).toBe(true);
      expect(aria2.isBitTorrentSupported()).toBe(true);

      // Build deterministic trackerless local .torrent fixture
      const fixture = buildFixtureTorrent({ multiFile: true, name: 'local-fixture-bundle' });
      const torrentFile = path.join(tmpDir, 'local-fixture.torrent');
      fs.writeFileSync(torrentFile, fixture.torrentBuf);

      const preview = service.previewTorrentFilePath(torrentFile);
      expect(preview.infoHash).toBe(fixture.expectedInfoHash);

      const added = await service.addTorrentDownload({
        sourceType: 'torrent',
        torrentToken: preview.torrentToken,
        selectedFileIndices: [1, 2],
        maxUploadLimitKbps: 128,
        seedRatio: 0,
        startImmediately: true,
      });

      expect(added.gid).toBeTruthy();
      expect(added.status).toBe('active');

      // Real aria2.tellStatus + aria2.getFiles + aria2.changeOption
      await service.syncWithAria2();
      const details = await service.getTorrentDetails(added.id);
      expect(details.files).toHaveLength(2);
      expect(details.files[0].path).toContain('README.txt');

      const updated = await service.updateTorrentOptions(added.id, {
        maxSpeedLimitKbps: 512,
        maxUploadLimitKbps: 64,
      });
      expect(updated?.maxSpeedLimitKbps).toBe(512);

      const paused = await service.pauseDownload(added.id);
      expect(paused?.status).toBe('paused');

      const resumed = await service.resumeDownload(added.id);
      expect(resumed?.status).toBe('active');

      const canceled = await service.cancelDownload(added.id);
      expect(canceled?.status).toBe('removed');
    } finally {
      await service.stop();
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 15_000);

  it('fetches metadata via real aria2c from a local BEP-10 peer, handles followedBy, and completes payload download', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-real-mag-'));
    const db = new DatabaseService(path.join(tmpDir, 'real-mag.db'));
    const settings: AppSettings = {
      theme: 'dark',
      language: 'en',
      downloadDir: tmpDir,
      maxConcurrentDownloads: 3,
      maxDownloadSpeedKbps: 0,
      autoStartDownloads: true,
      notifyOnComplete: true,
      notifyOnFail: true,
      minimizeToTray: false,
    };

    const payloadBytes = Buffer.from('DownloadHub-EndToEnd-Magnet-Payload-Check!'.repeat(256));
    const pieceHash = crypto.createHash('sha1').update(payloadBytes).digest();
    const infoDict = {
      length: payloadBytes.length,
      name: 'controlled-magnet-test.bin',
      'piece length': 16384,
      pieces: pieceHash,
    };
    const infoBuf = encodeBencode(infoDict);
    const infoHash = crypto.createHash('sha1').update(infoBuf).digest();
    const infoHashHex = infoHash.toString('hex');

    // Local BitTorrent BEP-10 (ut_metadata) + BEP-3 peer
    const peerSockets = new Set<net.Socket>();
    const peerServer = net.createServer((sock) => {
      peerSockets.add(sock);
      let buf = Buffer.alloc(0);
      let hsSent = false;
      let peerUtMetaId = 9;

      sock.on('close', () => peerSockets.delete(sock));
      sock.on('data', (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        if (!hsSent && buf.length >= 20) {
          // Reject MSE/PE initial DH bytes cleanly so aria2c falls back immediately to standard BT handshake
          if (buf[0] !== 19 || buf.subarray(1, 20).toString('ascii') !== 'BitTorrent protocol') {
            sock.destroy();
            return;
          }
        }
        if (!hsSent && buf.length >= 68) {
          hsSent = true;
          buf = buf.subarray(68);

          const hs = Buffer.alloc(68);
          hs.writeUInt8(19, 0);
          hs.write('BitTorrent protocol', 1, 'ascii');
          hs.writeUInt8(0x10, 25); // BEP-10 Extended messaging bit
          infoHash.copy(hs, 28);
          Buffer.from('-DH03B1-000000000001').copy(hs, 48);
          sock.write(hs);

          const extHs = encodeBencode({ m: { ut_metadata: 1 }, metadata_size: infoBuf.length });
          const pkt = Buffer.alloc(6 + extHs.length);
          pkt.writeUInt32BE(2 + extHs.length, 0);
          pkt.writeUInt8(20, 4);
          pkt.writeUInt8(0, 5);
          extHs.copy(pkt, 6);
          sock.write(pkt);

          // Bitfield (1 piece complete) + unchoke
          sock.write(Buffer.from([0, 0, 0, 2, 5, 0x80]));
          sock.write(Buffer.from([0, 0, 0, 1, 1]));
        }

        while (hsSent && buf.length >= 4) {
          const msgLen = buf.readUInt32BE(0);
          if (msgLen === 0) {
            buf = buf.subarray(4);
            continue;
          }
          if (buf.length < 4 + msgLen) break;
          const msgId = buf[4];
          const payload = buf.subarray(5, 4 + msgLen);
          buf = buf.subarray(4 + msgLen);

          if (msgId === 20) {
            const extId = payload[0];
            const bodyStr = payload.subarray(1).toString('latin1');
            if (extId === 0) {
              const match = bodyStr.match(/11:ut_metadatai(\d+)e/);
              if (match) peerUtMetaId = Number(match[1]);
            } else if (extId === 1) {
              const hdr = encodeBencode({ msg_type: 1, piece: 0, total_size: infoBuf.length });
              const full = Buffer.concat([hdr, infoBuf]);
              const pkt = Buffer.alloc(6 + full.length);
              pkt.writeUInt32BE(2 + full.length, 0);
              pkt.writeUInt8(20, 4);
              pkt.writeUInt8(peerUtMetaId, 5);
              full.copy(pkt, 6);
              sock.write(pkt);
            }
          } else if (msgId === 6) {
            const pieceIdx = payload.readUInt32BE(0);
            const begin = payload.readUInt32BE(4);
            const reqLen = payload.readUInt32BE(8);
            const slice = payloadBytes.subarray(begin, begin + reqLen);
            const pkt = Buffer.alloc(13 + slice.length);
            pkt.writeUInt32BE(9 + slice.length, 0);
            pkt.writeUInt8(7, 4);
            pkt.writeUInt32BE(pieceIdx, 5);
            pkt.writeUInt32BE(begin, 9);
            slice.copy(pkt, 13);
            sock.write(pkt);
          }
        }
      });
    });

    await new Promise<void>((resolve) => peerServer.listen(0, '127.0.0.1', resolve));
    const peerPort = (peerServer.address() as net.AddressInfo).port;

    const tracker = http.createServer((_req, res) => {
      const compact = Buffer.alloc(6);
      compact[0] = 127;
      compact[1] = 0;
      compact[2] = 0;
      compact[3] = 1;
      compact.writeUInt16BE(peerPort, 4);
      res.writeHead(200);
      res.end(encodeBencode({ interval: 60, complete: 1, incomplete: 0, peers: compact }));
    });
    await new Promise<void>((resolve) => tracker.listen(0, '127.0.0.1', resolve));
    const trackerPort = (tracker.address() as net.AddressInfo).port;
    const magnetUri = `magnet:?xt=urn:btih:${infoHashHex}&dn=Controlled%20Magnet&tr=${encodeURIComponent(
      `http://127.0.0.1:${trackerPort}/announce`
    )}`;

    const aria2 = new Aria2Manager({
      downloadDir: tmpDir,
      maxConcurrentDownloads: 3,
      autoRestartOnCrash: false,
    });
    const service = new DownloadService(db, aria2, () => settings);

    try {
      await service.start();
      const added = await service.addTorrentDownload({
        sourceType: 'magnet',
        magnetUri,
        seedRatio: 0,
        seedTimeMinutes: 0,
        startImmediately: true,
      });

      const initialGid = added.gid;
      expect(initialGid).toBeTruthy();

      let finalRecord = service.getDownloadById(added.id)!;
      const deadline = Date.now() + 18_000;
      while (Date.now() < deadline) {
        await service.syncWithAria2();
        finalRecord = service.getDownloadById(added.id)!;
        expect(finalRecord.fileName).not.toMatch(/^\[METADATA\]/);
        if (finalRecord.status === 'completed') {
          break;
        }
        await new Promise((r) => setTimeout(r, 300));
      }

      expect(finalRecord.status).toBe('completed');
      expect(finalRecord.gid).not.toBe(initialGid);
      expect(finalRecord.fileName).toBe('controlled-magnet-test.bin');
      expect(finalRecord.totalLength).toBe(payloadBytes.length);
      expect(finalRecord.completedLength).toBe(payloadBytes.length);

      const downloadedPath = path.join(tmpDir, 'controlled-magnet-test.bin');
      expect(fs.existsSync(downloadedPath)).toBe(true);
      expect(fs.readFileSync(downloadedPath).equals(payloadBytes)).toBe(true);
    } finally {
      await service.stop();
      peerSockets.forEach((s) => s.destroy());
      peerServer.close();
      tracker.close();
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 25_000);
});
