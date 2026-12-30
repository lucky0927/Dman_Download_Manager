// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseService } from '../electron/services/database';
import { migrateLegacyDatabase, resolveUserDataPaths } from '../electron/services/runtime-paths';
import { serviceFixture } from './helpers/download';
import { DownloadFileOwnership } from '../electron/services/download/download-file-ownership';

let tmp: string;
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-05a-safety-')); });
afterEach(() => { vi.restoreAllMocks(); fs.rmSync(tmp, { recursive: true, force: true }); });
const hash = (filename: string) => crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');

describe('Phase 05A SQLite-consistent legacy migration', () => {
  it('preserves committed WAL records and schema versions without changing source DB/WAL bytes', () => {
    const home = path.join(tmp, 'home'); const legacyDir = path.join(home, '.downloadhub');
    fs.mkdirSync(legacyDir, { recursive: true });
    const sourcePath = path.join(legacyDir, 'downloadhub.db');
    const schema = new DatabaseService(sourcePath); schema.close();
    const source = new Database(sourcePath);
    try {
      source.pragma('journal_mode = WAL'); source.pragma('wal_autocheckpoint = 0');
      source.exec("CREATE TABLE sentinel (value TEXT); INSERT INTO sentinel VALUES ('committed in WAL')");
      const before = [hash(sourcePath), hash(`${sourcePath}-wal`)];
      const input = { argv: [], env: {}, electronUserDataPath: path.join(tmp, 'new'), homeDir: home };
      const first = resolveUserDataPaths(input);
      const migrated = new Database(first.dbFile, { readonly: true });
      try {
        expect(migrated.prepare('SELECT value FROM sentinel').pluck().get()).toBe('committed in WAL');
        expect(migrated.prepare('SELECT version FROM schema_migrations ORDER BY version').pluck().all()).toEqual([1,2,3,4,5]);
        expect(migrated.pragma('integrity_check', { simple: true })).toBe('ok');
      } finally { migrated.close(); }
      expect([hash(sourcePath), hash(`${sourcePath}-wal`)]).toEqual(before);
      const destinationHash = hash(first.dbFile);
      source.exec("INSERT INTO sentinel VALUES ('later original change')");
      expect(resolveUserDataPaths(input).dbFile).toBe(first.dbFile);
      expect(hash(first.dbFile)).toBe(destinationHash);
    } finally { source.close(); }
  });

  it('fails explicitly on corrupt source and does not publish a partial destination', () => {
    const source = path.join(tmp, 'bad.db'); const destination = path.join(tmp, 'new.db');
    fs.writeFileSync(source, 'not a SQLite database'); const original = hash(source);
    expect(() => migrateLegacyDatabase(source, destination)).toThrow(/migration failed.*original database is unchanged/i);
    expect(fs.existsSync(destination)).toBe(false); expect(hash(source)).toBe(original);
    expect(fs.readdirSync(tmp)).toEqual(['bad.db']);
  });

  it('preserves an existing destination, including a concurrent publication winner', () => {
    const source = new Database(path.join(tmp, 'source.db'));
    source.exec('CREATE TABLE source (n INTEGER)'); source.close();
    const destination = path.join(tmp, 'existing.db'); fs.writeFileSync(destination, 'existing destination');
    const before = hash(destination);
    migrateLegacyDatabase(path.join(tmp, 'source.db'), destination);
    expect(hash(destination)).toBe(before);
  });

  it('cleans its unpublished snapshot on publication failure and can retry', () => {
    const source = new Database(path.join(tmp, 'source.db')); source.exec('CREATE TABLE sentinel (n INTEGER)'); source.close();
    const destination = path.join(tmp, 'new.db');
    const link = vi.spyOn(fs, 'linkSync').mockImplementationOnce(() => { throw Object.assign(new Error('disk failure'), { code: 'EIO' }); });
    expect(() => migrateLegacyDatabase(path.join(tmp, 'source.db'), destination)).toThrow(/disk failure/);
    expect(fs.existsSync(destination)).toBe(false);
    expect(fs.readdirSync(tmp).filter(f => f.includes('migration-'))).toEqual([]);
    link.mockRestore(); migrateLegacyDatabase(path.join(tmp, 'source.db'), destination);
    expect(fs.existsSync(destination)).toBe(true);
  });

  it('validates the snapshot before publication', () => {
    const source = new Database(path.join(tmp, 'source.db')); source.exec('CREATE TABLE sentinel (n INTEGER)'); source.close();
    vi.spyOn(Database.prototype, 'serialize').mockReturnValue(Buffer.from('invalid snapshot'));
    expect(() => migrateLegacyDatabase(path.join(tmp, 'source.db'), path.join(tmp, 'new.db'))).toThrow(/migration failed/i);
    expect(fs.existsSync(path.join(tmp, 'new.db'))).toBe(false);
  });
});

describe('Phase 05A filename ownership and dispatch', () => {
  it('preserves unrelated existing bytes and orphaned aria2 controls on a fresh download', async () => {
    const { db, service, rpc } = serviceFixture(tmp);
    try {
      const original = path.join(tmp, 'report.txt'); fs.writeFileSync(original, 'existing important bytes');
      fs.writeFileSync(path.join(tmp, 'report (1).txt.aria2'), 'orphaned control');
      const before = hash(original);
      const item = await service.addDownload({ url: 'https://example.test/report.txt' });
      expect(item.fileName).toBe('report (2).txt'); expect(hash(original)).toBe(before);
      expect(fs.readFileSync(path.join(tmp, 'report (1).txt.aria2'), 'utf8')).toBe('orphaned control');
      expect(rpc.addUri.mock.calls[0]).toEqual([['https://example.test/report.txt'], expect.objectContaining({ out: 'report (2).txt', 'allow-overwrite': 'false', 'auto-file-renaming': 'true' })]);
    } finally { await service.stop(); db.close(); }
  });

  it('reserves simultaneous same-name requests atomically across independent owners', async () => {
    const a = serviceFixture(tmp, 2); const b = serviceFixture(tmp, 2);
    try {
      const items = await Promise.all([a.service.addDownload({url:'https://a.test/file.bin'}), b.service.addDownload({url:'https://b.test/file.bin'})]);
      expect(new Set(items.map(i => i.filePath)).size).toBe(2);
    } finally { await a.service.stop(); await b.service.stop(); a.db.close(); b.db.close(); }
  });

  it('respects an exclusive lease even when no payload exists yet', () => {
    const a = new DatabaseService(':memory:'); const b = new DatabaseService(':memory:');
    try {
      expect(new DownloadFileOwnership(a).reserve('first',tmp,'same.bin')).toBe(path.join(tmp,'same.bin'));
      expect(new DownloadFileOwnership(b).reserve('second',tmp,'same.bin')).toBe(path.join(tmp,'same (1).bin'));
    } finally { a.close(); b.close(); }
  });

  it('resumes an owned partial with control after reopening SQLite; preserves unowned replacements', () => {
    const database = path.join(tmp,'state.db'); let db = new DatabaseService(database);
    let owner = new DownloadFileOwnership(db); const payload = owner.reserve('owned',tmp,'partial.bin');
    fs.writeFileSync(payload,'partial'); fs.writeFileSync(`${payload}.aria2`,'control'); owner.observe('owned',payload);
    db.close(); db = new DatabaseService(database); owner = new DownloadFileOwnership(db);
    try {
      expect(owner.reserve('owned',tmp,'partial.bin')).toBe(payload);
      fs.renameSync(payload,`${payload}.original`); fs.writeFileSync(payload,'unrelated replacement');
      expect(owner.reserve('owned',tmp,'partial.bin')).toBe(path.join(tmp,'partial (1).bin'));
      expect(fs.readFileSync(payload,'utf8')).toBe('unrelated replacement');
    } finally { db.close(); }
  });

  it('retries a missing-control fragment with a new name and preserves the fragment', async () => {
    const { db, service } = serviceFixture(tmp);
    try {
      const added = await service.addDownload({url:'https://a.test/file.bin',startImmediately:false});
      fs.writeFileSync(added.filePath!,'retained fragment');
      db.updateDownload(added.id,{status:'failed'});
      const retried = await service.retryDownload(added.id);
      expect(retried?.fileName).toBe('file (1).bin');
      expect(fs.readFileSync(added.filePath!,'utf8')).toBe('retained fragment');
    } finally { await service.stop(); db.close(); }
  });

  it('coordinates simultaneous adds, resumes and retries within the queue limit', async () => {
    const { db, service, rpc } = serviceFixture(tmp);
    try {
      const items = await Promise.all([service.addDownload({url:'https://a.test/one.bin'}),service.addDownload({url:'https://b.test/two.bin'})]);
      expect(items.map(i=>i.status)).toEqual(['active','queued']); expect(rpc.addUri).toHaveBeenCalledTimes(1);
      db.updateDownload(items[0].id,{status:'paused',gid:null}); db.updateDownload(items[1].id,{status:'failed'});
      await Promise.all([service.resumeDownload(items[0].id),service.retryDownload(items[1].id)]);
      expect(db.listDownloadsByStatus(['active','waiting'])).toHaveLength(1);
      expect(db.listDownloadsByStatus(['queued'])).toHaveLength(1);
    } finally { await service.stop(); db.close(); }
  });
});
