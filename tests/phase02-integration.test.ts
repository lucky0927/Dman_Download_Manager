// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseService } from '../electron/services/database';
import { Aria2Manager } from '../electron/services/download/aria2-manager';
import { DownloadService } from '../electron/services/download/download-service';
import type { AppSettings } from '../electron/types/ipc';

function sha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

describe('Phase 02 Live HTTP + aria2c Integration Tests', () => {
  let tmpDir: string;
  let dbPath: string;
  let db: DatabaseService;
  let aria2: Aria2Manager;
  let service: DownloadService;
  let server: http.Server;
  let baseUrl: string;
  let settings: AppSettings;

  const smallPayload = Buffer.from('DownloadHub-Phase02-Small-File-Verification-Payload-1234567890');
  const largePayload = crypto.randomBytes(512 * 1024); // 512 KB binary payload
  let interruptEnabled = false;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-live-'));
    dbPath = path.join(tmpDir, 'downloadhub.db');
    db = new DatabaseService(dbPath);
    interruptEnabled = false;

    server = http.createServer((req, res) => {
      if (req.url === '/small.txt') {
        res.writeHead(200, {
          'Content-Type': 'text/plain',
          'Content-Length': String(smallPayload.length),
          'Accept-Ranges': 'bytes',
        });
        res.end(smallPayload);
        return;
      }

      if (req.url === '/large.bin') {
        const rangeHeader = req.headers.range;
        let start = 0;
        let end = largePayload.length - 1;
        let statusCode = 200;

        if (rangeHeader) {
          const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
          if (match) {
            start = Number(match[1]);
            end = match[2] ? Number(match[2]) : largePayload.length - 1;
            statusCode = 206;
          }
        }

        const slice = largePayload.subarray(start, end + 1);
        const headers: Record<string, string> = {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(slice.length),
          'Accept-Ranges': 'bytes',
        };
        if (statusCode === 206) {
          headers['Content-Range'] = `bytes ${start}-${end}/${largePayload.length}`;
        }

        res.writeHead(statusCode, headers);

        // Stream in chunks so progress/pause/interrupt tests can observe partial state
        const chunkSize = 32 * 1024;
        let offset = 0;
        const sendNext = () => {
          if (res.destroyed) return;
          if (interruptEnabled && offset >= 128 * 1024) {
            req.socket.destroy();
            return;
          }
          if (offset >= slice.length) {
            res.end();
            return;
          }
          const nextEnd = Math.min(slice.length, offset + chunkSize);
          res.write(slice.subarray(offset, nextEnd));
          offset = nextEnd;
          setTimeout(sendNext, 25);
        };
        sendNext();
        return;
      }

      if (req.url?.startsWith('/multi/')) {
        const buf = Buffer.alloc(64 * 1024, req.url.charCodeAt(req.url.length - 1));
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(buf.length),
          'Accept-Ranges': 'bytes',
        });
        setTimeout(() => res.end(buf), 80);
        return;
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    baseUrl = `http://127.0.0.1:${port}`;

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

    aria2 = new Aria2Manager({
      downloadDir: tmpDir,
      maxConcurrentDownloads: 2,
      autoRestartOnCrash: false,
    });
    service = new DownloadService(db, aria2, () => settings);
    await service.start();
  });

  afterEach(async () => {
    await service.stop();
    db.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function waitForStatus(
    id: string,
    expected: string[],
    timeoutMs = 10_000
  ) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await service.syncWithAria2();
      const rec = service.getDownloadById(id);
      if (rec && expected.includes(rec.status)) {
        return rec;
      }
      await new Promise((r) => setTimeout(r, 75));
    }
    return service.getDownloadById(id);
  }

  it('completes a real small HTTP download and verifies bytes on disk', async () => {
    expect(aria2.isConnected()).toBe(true);
    expect(aria2.getVersionString()).toContain('aria2');

    const created = await service.addDownload({
      url: `${baseUrl}/small.txt`,
      destination: tmpDir,
      filename: 'small-verified.txt',
      startImmediately: true,
    });

    const finalRec = await waitForStatus(created.id, ['completed']);
    expect(finalRec?.status).toBe('completed');
    expect(finalRec?.progressPercent).toBe(100);
    expect(finalRec?.downloadedSizeBytes).toBe(smallPayload.length);

    const saved = fs.readFileSync(path.join(tmpDir, 'small-verified.txt'));
    expect(saved.equals(smallPayload)).toBe(true);
  });

  it('preserves a file created after reservation but before aria2 opens the target', async () => {
    const rpc = aria2.getRpcClient();
    const add = rpc.addUri.bind(rpc);
    const collision = path.join(tmpDir, 'race.txt');
    const original = Buffer.from('UNRELATED EXISTING CONTENT');
    const spy = vi.spyOn(rpc, 'addUri').mockImplementationOnce(async (uris, options) => {
      fs.writeFileSync(collision, original);
      return add(uris, options);
    });
    try {
      const created = await service.addDownload({ url: `${baseUrl}/small.txt`, filename: 'race.txt', maxConnections: 1 });
      const final = await waitForStatus(created.id, ['completed'], 10000);
      expect(final?.status).toBe('completed');
      expect(final?.filePath).not.toBe(collision);
      expect(fs.readFileSync(collision)).toEqual(original);
      expect(sha256(fs.readFileSync(final!.filePath!))).toBe(sha256(smallPayload));
    } finally { spy.mockRestore(); }
  }, 15000);

  it('tracks live intermediate progress for a large file and supports pause + resume', async () => {
    const created = await service.addDownload({
      url: `${baseUrl}/large.bin`,
      destination: tmpDir,
      filename: 'large-resumable.bin',
      maxConnections: 1,
      startImmediately: true,
    });

    // Wait briefly until some bytes are downloaded, then pause mid-transfer
    let observedProgress = false;
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline) {
      await service.syncWithAria2();
      const curr = service.getDownloadById(created.id);
      if (curr && curr.completedLength > 0 && curr.completedLength < largePayload.length) {
        observedProgress = true;
        break;
      }
      if (curr?.status === 'completed') break;
      await new Promise((r) => setTimeout(r, 40));
    }

    const paused = await service.pauseDownload(created.id);
    expect(paused?.status).toBe('paused');

    const resumed = await service.resumeDownload(created.id);
    expect(resumed?.status).toBe('active');

    const finalRec = await waitForStatus(created.id, ['completed'], 15_000);
    expect(finalRec?.status).toBe('completed');
    expect(finalRec?.totalLength).toBe(largePayload.length);
    expect(observedProgress || finalRec?.completedLength === largePayload.length).toBe(true);

    const diskHash = sha256(fs.readFileSync(path.join(tmpDir, 'large-resumable.bin')));
    expect(diskHash).toBe(sha256(largePayload));
  }, 20_000);

  it('recovers from an interrupted server connection and resumes/retries to full completion', async () => {
    interruptEnabled = true;

    const created = await service.addDownload({
      url: `${baseUrl}/large.bin`,
      destination: tmpDir,
      filename: 'interrupted-stream.bin',
      maxConnections: 1,
      maxRetries: 1,
      startImmediately: true,
    });

    // Wait for server socket drop to trigger either failed or paused/partial state
    const failedOrPartial = await waitForStatus(created.id, ['failed', 'paused'], 10_000);
    expect(['failed', 'paused']).toContain(failedOrPartial?.status);

    // Disable fault injection and resume/retry
    interruptEnabled = false;
    if (failedOrPartial?.status === 'failed') {
      await service.retryDownload(created.id);
    } else {
      await service.resumeDownload(created.id);
    }

    const finalRec = await waitForStatus(created.id, ['completed'], 15_000);
    expect(finalRec?.status).toBe('completed');
    expect(sha256(fs.readFileSync(finalRec!.filePath!))).toBe(
      sha256(largePayload)
    );
  }, 25_000);

  it('handles multiple simultaneous downloads respecting concurrency limit and recovers after restart', async () => {
    // Queue 3 downloads while maxConcurrentDownloads = 2
    const d1 = await service.addDownload({
      url: `${baseUrl}/multi/1.bin`,
      destination: tmpDir,
      filename: 'multi-1.bin',
      startImmediately: true,
    });
    const d2 = await service.addDownload({
      url: `${baseUrl}/multi/2.bin`,
      destination: tmpDir,
      filename: 'multi-2.bin',
      startImmediately: true,
    });
    const d3 = await service.addDownload({
      url: `${baseUrl}/multi/3.bin`,
      destination: tmpDir,
      filename: 'multi-3.bin',
      startImmediately: true,
    });

    expect(d1.status).toBe('active');
    expect(d2.status).toBe('active');
    expect(d3.status).toBe('queued');

    const [f1, f2, f3] = await Promise.all([
      waitForStatus(d1.id, ['completed']),
      waitForStatus(d2.id, ['completed']),
      waitForStatus(d3.id, ['completed']),
    ]);

    expect(f1?.status).toBe('completed');
    expect(f2?.status).toBe('completed');
    expect(f3?.status).toBe('completed');

    // Simulate ungraceful crash/restart recovery with a persisted active task & queued task
    const interrupted = await service.addDownload({
      url: `${baseUrl}/large.bin`,
      destination: tmpDir,
      filename: 'recover-me.bin',
      maxConnections: 1,
      startImmediately: true,
    });
    const queued = await service.addDownload({
      url: `${baseUrl}/small.txt`,
      destination: tmpDir,
      filename: 'queued-after-restart.txt',
      startImmediately: false,
    });

    // Stop engine without completing interrupted download
    await service.stop();
    db.close();

    // Reopen DB & fresh DownloadService (simulating app restart)
    const db2 = new DatabaseService(dbPath);
    const aria2_2 = new Aria2Manager({
      downloadDir: tmpDir,
      maxConcurrentDownloads: 2,
      autoRestartOnCrash: false,
    });
    const service2 = new DownloadService(db2, aria2_2, () => ({
      ...settings,
      autoStartDownloads: false,
    }));

    try {
      await service2.start();

      // Completed history preserved, interrupted marked paused (not completed), queued preserved
      expect(service2.getDownloadById(d1.id)?.status).toBe('completed');
      expect(service2.getDownloadById(interrupted.id)?.status).toBe('paused');
      expect(service2.getDownloadById(queued.id)?.status).toBe('queued');

      // Resume recovered download and verify it completes with exact SHA-256
      await service2.resumeDownload(interrupted.id);
      const deadline = Date.now() + 15_000;
      let recoveredFinal = service2.getDownloadById(interrupted.id);
      while (Date.now() < deadline && recoveredFinal?.status !== 'completed') {
        await service2.syncWithAria2();
        recoveredFinal = service2.getDownloadById(interrupted.id);
        if (recoveredFinal?.status === 'completed') break;
        await new Promise((r) => setTimeout(r, 75));
      }

      expect(recoveredFinal?.status).toBe('completed');
      expect(sha256(fs.readFileSync(recoveredFinal!.filePath!))).toBe(
        sha256(largePayload)
      );
    } finally {
      await service2.stop();
      db2.close();
      // Re-open original references so afterEach closes cleanly
      db = new DatabaseService(dbPath);
      service = new DownloadService(db, aria2, () => settings);
    }
  }, 25_000);
});
