// Run via ELECTRON_RUN_AS_NODE=1 with the corresponding runtime and dependency
// directory. Inputs are generated fixtures only; never supply a live user profile.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const [mode, dependencies, serviceBundle, directory, report] = process.argv.slice(2);
if (!['baseline', 'upgrade'].includes(mode) || !report) throw Error('Expected: baseline|upgrade dependency-root service-bundle fixture-directory report.json');
const Database = require(path.join(dependencies, 'better-sqlite3'));
const { DatabaseService } = require(path.resolve(serviceBundle));
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const snapshot = db => Object.fromEntries(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all()
  .map(name => [name, db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all()]));
async function run() {
  fs.mkdirSync(directory, { recursive: true });
  const fixture = path.join(directory, 'baseline.db');
  if (mode === 'baseline') {
    if (fs.existsSync(fixture)) throw Error('Refusing to overwrite baseline fixture');
    const service = new DatabaseService(path.join(directory, 'wal-source.db'));
    service.addBookmark({ url: 'https://example.test/preserved', title: 'Preserved bookmark' });
    service.recordHistoryVisit({ url: 'https://example.test/history', title: 'Preserved history' });
    service.createBandwidthProfile({ name: 'Preserved bandwidth', maxDownloadKbps: 123, maxUploadKbps: 45, maxConnections: 3 });
    service.createSchedule({ id: 'preserved-schedule', name: 'Preserved schedule', sourceType: 'http', url: 'https://example.test/future.bin', destination: directory, scheduledAt: '2099-01-01T00:00:00.000Z' });
    service.saveSettings({ theme: 'light', maxConcurrentDownloads: 3 });
    const raw = new Database(path.join(directory, 'wal-source.db'));
    raw.pragma('wal_autocheckpoint = 0');
    raw.exec(`INSERT INTO downloads (id,url,file_name,destination,status,total_length,completed_length,created_at,updated_at)
      VALUES ('preserved-download','https://example.test/d.bin','d.bin','fixture','completed',98765,98765,'2026-12-28','2026-12-28')`);
    assert.ok(fs.statSync(path.join(directory, 'wal-source.db-wal')).size > 0);
    const before = snapshot(raw);
    // SQLite online backup includes committed WAL data without copying live files.
    await raw.backup(fixture);
    const check = new Database(fixture, { readonly: true });
    assert.deepEqual(snapshot(check), before); check.close();
    fs.writeFileSync(report, JSON.stringify({ versions: process.versions, sqlite: raw.prepare('SELECT sqlite_version()').pluck().get(), fixtureSha256: hash(fixture), tables: before }, null, 2));
    raw.close(); service.close();
  } else {
    assert.equal(process.versions.electron, '45.8.2');
    assert.equal(process.versions.modules, '150');
    const before = JSON.parse(fs.readFileSync(report));
    assert.equal(hash(fixture), before.fixtureSha256);
    const clone = path.join(directory, 'upgraded-clone.db');
    fs.copyFileSync(fixture, clone, fs.constants.COPYFILE_EXCL);
    let service = new DatabaseService(clone);
    let db = new Database(clone);
    db.pragma('foreign_keys = ON');
    assert.deepEqual(snapshot(db), before.tables);
    assert.equal(db.pragma('journal_mode', { simple: true }), 'wal');
    assert.deepEqual(db.prepare('SELECT version FROM schema_migrations ORDER BY version').pluck().all(), [1,2,3,4,5]);
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
    assert.deepEqual(db.pragma('foreign_key_check'), []);
    assert.throws(() => db.prepare("UPDATE downloads SET category_id='nonexistent' WHERE id='preserved-download'").run(), /FOREIGN KEY/);
    assert.throws(() => db.transaction(() => { db.prepare("DELETE FROM downloads WHERE id='preserved-download'").run(); throw Error('rollback sentinel'); })(), /rollback sentinel/);
    assert.deepEqual(snapshot(db), before.tables);
    db.close(); service.close(); service = new DatabaseService(clone); db = new Database(clone);
    assert.deepEqual(snapshot(db), before.tables);
    assert.equal(hash(fixture), before.fixtureSha256);
    const native = Object.keys(require.cache).filter(f => f.endsWith('.node'));
    assert.ok(native.some(f => f.includes(`${path.sep}build${path.sep}Release${path.sep}better_sqlite3.node`)));
    const result = { versions: process.versions, sqlite: db.prepare('SELECT sqlite_version()').pluck().get(), native,
      baselineSha256Unchanged: hash(fixture), preservedTableCounts: Object.fromEntries(Object.entries(before.tables).map(([k,v]) => [k,v.length])),
      exactRowsPreserved: true, migrations: [1,2,3,4,5], wal: true, foreignKeys: true, rollback: true, integrity: 'ok', restart: true };
    db.close(); service.close();
    fs.writeFileSync(path.join(path.dirname(report), 'sqlite-upgrade-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
