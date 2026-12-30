import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseService } from '../database';
import type { DownloadRecord } from './download-types';

interface FileIdentity { device: string; inode: string; birthtime: string }
interface Reservation { path: string; marker: string; token: string; identity?: FileIdentity; controlIdentity?: FileIdentity }
const key = (id: string) => `downloadFileOwnership:${id}`;

function exists(target: string): boolean {
  try { fs.lstatSync(target); return true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
}
function identity(target: string): FileIdentity | undefined {
  try {
    const stat = fs.lstatSync(target, { bigint: true });
    if (!stat.isFile() || stat.ino === 0n) return undefined;
    return { device: String(stat.dev), inode: String(stat.ino), birthtime: String(stat.birthtimeNs) };
  } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
}
function sameIdentity(a?: FileIdentity, b?: FileIdentity): boolean {
  return Boolean(a && b && a.device === b.device && a.inode === b.inode && a.birthtime === b.birthtime);
}

/** Exclusive sidecar leases coordinate independent services/processes without truncating payload files. */
export class DownloadFileOwnership {
  constructor(private readonly db: DatabaseService) {}

  private ownsMarker(id: string, reservation: Reservation): boolean {
    try {
      const marker = JSON.parse(fs.readFileSync(reservation.marker, 'utf8'));
      return marker.id === id && marker.token === reservation.token;
    } catch { return false; }
  }

  reserve(id: string, destination: string, requestedName: string): string {
    const previous = this.db.getSetting<Reservation | null>(key(id), null);
    if (previous && this.ownsMarker(id, previous)) {
      const hasPayload = exists(previous.path);
      // Only reuse a partial when both the durable lease and observed file identity agree.
      if ((!hasPayload && !previous.identity && !exists(`${previous.path}.aria2`)) ||
          (hasPayload && sameIdentity(previous.identity, identity(previous.path)) && sameIdentity(previous.controlIdentity, identity(`${previous.path}.aria2`)))) {
        return previous.path;
      }
    }

    const safeName = path.basename(requestedName);
    if (!safeName || safeName === '.' || safeName === '..') throw new Error('Invalid output filename');
    const parsed = path.parse(safeName);
    for (let suffix = 0; suffix < 10000; suffix++) {
      const filename = suffix ? `${parsed.name} (${suffix})${parsed.ext}` : safeName;
      const target = path.join(destination, filename);
      const canonicalName = process.platform === 'win32' ? filename.toLowerCase() : filename;
      const hash = crypto.createHash('sha256').update(canonicalName).digest('hex');
      const marker = path.join(destination, `.downloadhub-${hash}.lock`);
      const token = crypto.randomUUID();
      let fd: number;
      try { fd = fs.openSync(marker, 'wx', 0o600); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue; throw error; }
      try {
        fs.writeFileSync(fd, JSON.stringify({ id, token }));
        fs.fsyncSync(fd);
      } finally { fs.closeSync(fd); }
      if (exists(target) || exists(`${target}.aria2`)) {
        fs.unlinkSync(marker); // Only the lease just created by this operation.
        continue;
      }
      const reservation: Reservation = { path: target, marker, token };
      try { this.db.setSetting(key(id), reservation); }
      catch (error) { fs.unlinkSync(marker); throw error; }
      if (previous && this.ownsMarker(id, previous)) fs.unlinkSync(previous.marker);
      return target;
    }
    throw new Error('Could not reserve an unused download filename');
  }

  /** Called only after aria2 has reported its actual output path (or acknowledged a pause). */
  observe(id: string, filePath: string): void {
    const reservation = this.db.getSetting<Reservation | null>(key(id), null);
    if (!reservation || reservation.path !== filePath || !this.ownsMarker(id, reservation)) return;
    const observed = identity(filePath);
    if (!observed || (reservation.identity && !sameIdentity(reservation.identity, observed))) return;
    const controlIdentity = identity(`${filePath}.aria2`);
    if (!reservation.identity || !sameIdentity(reservation.controlIdentity, controlIdentity)) {
      this.db.setSetting(key(id), { ...reservation, identity: observed, controlIdentity });
    }
  }

  canResume(id: string): boolean {
    const reservation = this.db.getSetting<Reservation | null>(key(id), null);
    return Boolean(reservation && this.ownsMarker(id, reservation) &&
      sameIdentity(reservation.identity, identity(reservation.path)) &&
      sameIdentity(reservation.controlIdentity, identity(`${reservation.path}.aria2`)));
  }

  prepare(record: DownloadRecord): DownloadRecord {
    if (record.sourceType === 'magnet' || record.sourceType === 'torrent') return record;
    const filePath = this.reserve(record.id, record.destination, record.fileName);
    if (record.filePath === filePath) return record;
    return this.db.updateDownload(record.id, {
      filePath, fileName: path.basename(filePath), name: path.basename(filePath),
      completedLength: 0, downloadedSizeBytes: 0, progressPercent: 0,
    }) ?? record;
  }

  release(id: string): void {
    const reservation = this.db.getSetting<Reservation | null>(key(id), null);
    if (reservation && this.ownsMarker(id, reservation)) fs.unlinkSync(reservation.marker);
    this.db.deleteSetting(key(id));
  }
}
