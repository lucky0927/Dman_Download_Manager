import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import type {
  AppSettings,
  BandwidthProfile,
  BrowserBookmark,
  BrowserHistoryEntry,
  CategoryRecord,
  CreateBandwidthProfileInput,
  CreateScheduleInput,
  DownloadRecord,
  DownloadSourceType,
  DownloadStats,
  DownloadStatus,
  LocalProfile,
  MediaCategory,
  ScheduledDownloadRecord,
  ScheduledDownloadStatus,
  ScheduleSourceType,
  UpdateBandwidthProfileInput,
  UpdateScheduleInput,
} from '../types/ipc';

interface ScheduledDownloadRow {
  id: string;
  name: string;
  source_type: ScheduleSourceType;
  url: string;
  filename: string | null;
  destination: string;
  category_id: MediaCategory | null;
  max_connections: number;
  max_speed_limit_kbps: number;
  max_upload_limit_kbps: number;
  max_retries: number;
  scheduled_at: string;
  status: ScheduledDownloadStatus;
  download_id: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

interface BandwidthProfileRow {
  id: string;
  name: string;
  is_builtin: number;
  max_download_kbps: number;
  max_upload_kbps: number;
  max_connections: number;
  created_at: string;
  updated_at: string;
}

interface DownloadRow {
  id: string;
  gid: string | null;
  url: string;
  file_name: string;
  file_path: string | null;
  destination: string;
  category_id: MediaCategory;
  total_length: number;
  completed_length: number;
  download_speed: number;
  upload_speed: number;
  eta_seconds: number;
  progress_percent: number;
  status: DownloadStatus;
  error_code: string | null;
  error_message: string | null;
  max_connections: number;
  max_speed_limit_kbps: number;
  max_retries: number;
  source_type?: DownloadSourceType;
  info_hash?: string | null;
  torrent_data?: string | null;
  selected_files?: string | null;
  peers_count?: number;
  seeders_count?: number;
  is_seeding?: number;
  max_upload_limit_kbps?: number;
  seed_ratio?: number;
  seed_time_minutes?: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string;
  queue_position?: number | null;
  priority?: number | null;
}

interface ProfileRow {
  id: string;
  username: string;
  display_name: string;
  avatar: string;
  joined_date: string;
  created_at: string;
  updated_at: string;
}

export const DEFAULT_CATEGORIES: {
  id: MediaCategory;
  name: string;
  icon: string;
  extensions: string[];
}[] = [
  {
    id: 'videos',
    name: 'Videos',
    icon: 'film',
    extensions: ['mp4', 'mkv', 'webm', 'avi', 'mov', 'flv', 'm4v'],
  },
  {
    id: 'audio',
    name: 'Audio',
    icon: 'music',
    extensions: ['mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a', 'opus'],
  },
  {
    id: 'images',
    name: 'Images',
    icon: 'image',
    extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif'],
  },
  {
    id: 'documents',
    name: 'Documents',
    icon: 'file-text',
    extensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv'],
  },
  {
    id: 'software',
    name: 'Software',
    icon: 'package',
    extensions: ['exe', 'msi', 'deb', 'rpm', 'appimage', 'dmg', 'pkg', 'apk'],
  },
  {
    id: 'games',
    name: 'Games',
    icon: 'gamepad-2',
    extensions: ['iso', 'rom', 'nsp', 'xci', 'vpk'],
  },
  {
    id: 'archives',
    name: 'Archives',
    icon: 'archive',
    extensions: ['zip', 'tar', 'gz', 'bz2', 'xz', '7z', 'rar', 'zst'],
  },
  {
    id: 'other',
    name: 'Other',
    icon: 'layers',
    extensions: [],
  },
];

const VALID_CATEGORIES = new Set<MediaCategory>(DEFAULT_CATEGORIES.map((c) => c.id));

export function inferCategoryFromFilename(filenameOrUrl: string): MediaCategory {
  const cleaned = filenameOrUrl.split('?')[0].split('#')[0].toLowerCase();
  const ext = path.extname(cleaned).replace(/^\./, '');
  if (!ext) return 'other';

  for (const cat of DEFAULT_CATEGORIES) {
    if (cat.extensions.includes(ext)) {
      return cat.id;
    }
  }
  return 'other';
}

export function deriveFilenameFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const pathname = decodeURIComponent(parsed.pathname);
    const base = path.basename(pathname);
    if (base && base !== '/' && base !== '.') {
      return base;
    }
    return `${parsed.hostname || 'download'}.bin`;
  } catch {
    return 'download.bin';
  }
}

export function normalizeStatus(status: string): DownloadStatus {
  switch (status) {
    case 'waiting':
    case 'queued':
    case 'active':
    case 'paused':
    case 'completed':
    case 'failed':
    case 'removed':
      return status;
    case 'canceled':
      return 'removed';
    default:
      return 'paused';
  }
}

export class DatabaseError extends Error {
  constructor(message: string, public readonly causeError?: unknown) {
    super(message);
    this.name = 'DatabaseError';
  }
}

export class DatabaseService {
  private db: Database.Database;

  /**
   * Initializes SQLite database connection and applies pending schema migrations.
   */
  constructor(dbPath: string) {
    try {
      if (dbPath !== ':memory:') {
        const dir = path.dirname(dbPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      }

      this.db = new Database(dbPath);

      if (dbPath !== ':memory:') {
        this.db.pragma('journal_mode = WAL');
      }
      this.db.pragma('foreign_keys = ON');

      this.runMigrations();
    } catch (err) {
      throw new DatabaseError(`Failed to initialize SQLite database: ${(err as Error).message}`, err);
    }
  }

  private getTableColumns(tableName: string): Set<string> {
    const rows = this.db.prepare(`PRAGMA table_info(${tableName})`).all() as { name: string }[];
    return new Set(rows.map((r) => r.name));
  }

  private tableExists(tableName: string): boolean {
    const row = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(tableName) as { name: string } | undefined;
    return Boolean(row);
  }

  private seedDefaultCategoriesAndProfile(): void {
    const now = new Date().toISOString();
    const existingCats = (
      this.db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number }
    ).count;

    if (existingCats === 0) {
      const insertCategory = this.db.prepare(`
        INSERT OR IGNORE INTO categories (id, name, icon, extensions, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const cat of DEFAULT_CATEGORIES) {
        insertCategory.run(cat.id, cat.name, cat.icon, JSON.stringify(cat.extensions), now);
      }
    } else {
      // Ensure any missing default category is seeded without touching existing rows
      const insertCategory = this.db.prepare(`
        INSERT OR IGNORE INTO categories (id, name, icon, extensions, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const cat of DEFAULT_CATEGORIES) {
        insertCategory.run(cat.id, cat.name, cat.icon, JSON.stringify(cat.extensions), now);
      }
    }

    this.db
      .prepare(
        `INSERT OR IGNORE INTO local_profile (id, username, display_name, avatar, joined_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run('default', 'local-user', 'Local User', 'D', now, now, now);
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const applied = new Set<number>(
      (this.db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map(
        (r) => r.version
      )
    );

    const migrations: { version: number; name: string; up: () => void }[] = [
      {
        version: 1,
        name: 'initial_schema',
        up: () => {
          this.db.exec(`
            CREATE TABLE IF NOT EXISTS categories (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              icon TEXT NOT NULL DEFAULT 'layers',
              extensions TEXT NOT NULL DEFAULT '[]',
              created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS downloads (
              id TEXT PRIMARY KEY,
              gid TEXT UNIQUE,
              url TEXT NOT NULL,
              file_name TEXT NOT NULL,
              file_path TEXT,
              destination TEXT NOT NULL,
              category_id TEXT NOT NULL DEFAULT 'other',
              total_length INTEGER NOT NULL DEFAULT 0,
              completed_length INTEGER NOT NULL DEFAULT 0,
              download_speed INTEGER NOT NULL DEFAULT 0,
              upload_speed INTEGER NOT NULL DEFAULT 0,
              eta_seconds INTEGER NOT NULL DEFAULT 0,
              progress_percent REAL NOT NULL DEFAULT 0,
              status TEXT NOT NULL,
              error_code TEXT,
              error_message TEXT,
              max_connections INTEGER NOT NULL DEFAULT 5,
              max_speed_limit_kbps INTEGER NOT NULL DEFAULT 0,
              max_retries INTEGER NOT NULL DEFAULT 3,
              created_at TEXT NOT NULL,
              started_at TEXT,
              completed_at TEXT,
              updated_at TEXT NOT NULL,
              FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE ON DELETE RESTRICT
            );

            CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status);
            CREATE INDEX IF NOT EXISTS idx_downloads_category_id ON downloads(category_id);
            CREATE INDEX IF NOT EXISTS idx_downloads_gid ON downloads(gid);
            CREATE INDEX IF NOT EXISTS idx_downloads_created_at ON downloads(created_at DESC);

            CREATE TABLE IF NOT EXISTS download_queue (
              id TEXT PRIMARY KEY,
              download_id TEXT NOT NULL UNIQUE,
              queue_position INTEGER NOT NULL,
              priority INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL,
              FOREIGN KEY (download_id) REFERENCES downloads(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_download_queue_order ON download_queue(priority DESC, queue_position ASC);

            CREATE TABLE IF NOT EXISTS settings (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              key TEXT NOT NULL UNIQUE,
              value TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_settings_key ON settings(key);

            CREATE TABLE IF NOT EXISTS local_profile (
              id TEXT PRIMARY KEY,
              username TEXT NOT NULL DEFAULT 'local-user',
              display_name TEXT NOT NULL,
              avatar TEXT NOT NULL,
              joined_date TEXT NOT NULL,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );
          `);

          this.seedDefaultCategoriesAndProfile();
        },
      },
      {
        version: 2,
        name: 'normalized_phase02_schema',
        up: () => {
          // Upgrade legacy Phase 01/early-02 tables non-destructively if present.
          const catCols = this.tableExists('categories') ? this.getTableColumns('categories') : new Set<string>();
          if (!catCols.has('name') || !catCols.has('icon')) {
            this.db.exec(`
              CREATE TABLE categories_v2 (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                icon TEXT NOT NULL DEFAULT 'layers',
                extensions TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
              );
            `);
            if (this.tableExists('categories')) {
              const nameExpr = catCols.has('name') ? 'name' : catCols.has('label') ? 'label' : 'id';
              const iconExpr = catCols.has('icon') ? 'icon' : "'layers'";
              const extExpr = catCols.has('extensions') ? 'extensions' : "'[]'";
              this.db.exec(`
                INSERT OR IGNORE INTO categories_v2 (id, name, icon, extensions, created_at)
                SELECT id, ${nameExpr}, ${iconExpr}, ${extExpr}, created_at FROM categories;
                DROP TABLE categories;
              `);
            }
            this.db.exec('ALTER TABLE categories_v2 RENAME TO categories;');
          }

          // Ensure default categories exist before downloads FK check
          const now = new Date().toISOString();
          const insertCat = this.db.prepare(`
            INSERT OR IGNORE INTO categories (id, name, icon, extensions, created_at)
            VALUES (?, ?, ?, ?, ?)
          `);
          for (const cat of DEFAULT_CATEGORIES) {
            insertCat.run(cat.id, cat.name, cat.icon, JSON.stringify(cat.extensions), now);
          }

          const dlCols = this.tableExists('downloads') ? this.getTableColumns('downloads') : new Set<string>();
          if (!dlCols.has('file_name') || !dlCols.has('category_id') || !dlCols.has('total_length') || !dlCols.has('error_code')) {
            this.db.exec(`
              CREATE TABLE downloads_v2 (
                id TEXT PRIMARY KEY,
                gid TEXT UNIQUE,
                url TEXT NOT NULL,
                file_name TEXT NOT NULL,
                file_path TEXT,
                destination TEXT NOT NULL,
                category_id TEXT NOT NULL DEFAULT 'other',
                total_length INTEGER NOT NULL DEFAULT 0,
                completed_length INTEGER NOT NULL DEFAULT 0,
                download_speed INTEGER NOT NULL DEFAULT 0,
                upload_speed INTEGER NOT NULL DEFAULT 0,
                eta_seconds INTEGER NOT NULL DEFAULT 0,
                progress_percent REAL NOT NULL DEFAULT 0,
                status TEXT NOT NULL,
                error_code TEXT,
                error_message TEXT,
                max_connections INTEGER NOT NULL DEFAULT 5,
                max_speed_limit_kbps INTEGER NOT NULL DEFAULT 0,
                max_retries INTEGER NOT NULL DEFAULT 3,
                created_at TEXT NOT NULL,
                started_at TEXT,
                completed_at TEXT,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE ON DELETE RESTRICT
              );
            `);

            if (this.tableExists('downloads')) {
              const fileNameExpr = dlCols.has('file_name') ? 'file_name' : dlCols.has('name') ? 'name' : "'download.bin'";
              const catExpr = dlCols.has('category_id')
                ? 'category_id'
                : dlCols.has('category')
                ? "CASE WHEN category IN ('videos','audio','images','documents','software','games','archives','other') THEN category ELSE 'other' END"
                : "'other'";
              const totalExpr = dlCols.has('total_length')
                ? 'total_length'
                : dlCols.has('total_size_bytes')
                ? 'total_size_bytes'
                : '0';
              const compExpr = dlCols.has('completed_length')
                ? 'completed_length'
                : dlCols.has('downloaded_size_bytes')
                ? 'downloaded_size_bytes'
                : '0';
              const speedExpr = dlCols.has('download_speed')
                ? 'download_speed'
                : dlCols.has('speed_bytes_per_sec')
                ? 'speed_bytes_per_sec'
                : '0';
              const uploadExpr = dlCols.has('upload_speed') ? 'upload_speed' : '0';
              const errCodeExpr = dlCols.has('error_code') ? 'error_code' : 'NULL';
              const startedExpr = dlCols.has('started_at') ? 'started_at' : 'NULL';

              this.db.exec(`
                INSERT OR IGNORE INTO downloads_v2 (
                  id, gid, url, file_name, file_path, destination, category_id,
                  total_length, completed_length, download_speed, upload_speed,
                  eta_seconds, progress_percent, status, error_code, error_message,
                  max_connections, max_speed_limit_kbps, max_retries,
                  created_at, started_at, completed_at, updated_at
                )
                SELECT
                  id,
                  CASE WHEN gid IS NOT NULL AND gid != '' THEN gid ELSE NULL END,
                  url, ${fileNameExpr}, file_path, destination, ${catExpr},
                  ${totalExpr}, ${compExpr}, ${speedExpr}, ${uploadExpr},
                  eta_seconds, progress_percent,
                  CASE WHEN status = 'canceled' THEN 'removed' ELSE status END,
                  ${errCodeExpr}, error_message,
                  max_connections, max_speed_limit_kbps, max_retries,
                  created_at, ${startedExpr}, completed_at, updated_at
                FROM downloads;
                DROP TABLE downloads;
              `);
            }

            this.db.exec(`
              ALTER TABLE downloads_v2 RENAME TO downloads;
              CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status);
              CREATE INDEX IF NOT EXISTS idx_downloads_category_id ON downloads(category_id);
              CREATE INDEX IF NOT EXISTS idx_downloads_gid ON downloads(gid);
              CREATE INDEX IF NOT EXISTS idx_downloads_created_at ON downloads(created_at DESC);
            `);
          }

          const queueCols = this.tableExists('download_queue') ? this.getTableColumns('download_queue') : new Set<string>();
          if (!queueCols.has('queue_position') || !queueCols.has('created_at')) {
            this.db.exec(`
              CREATE TABLE download_queue_v2 (
                id TEXT PRIMARY KEY,
                download_id TEXT NOT NULL UNIQUE,
                queue_position INTEGER NOT NULL,
                priority INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (download_id) REFERENCES downloads(id) ON DELETE CASCADE
              );
            `);
            if (this.tableExists('download_queue')) {
              const posExpr = queueCols.has('queue_position')
                ? 'queue_position'
                : queueCols.has('position')
                ? 'position'
                : '1';
              const createdExpr = queueCols.has('created_at')
                ? 'created_at'
                : queueCols.has('added_at')
                ? 'added_at'
                : `'${now}'`;
              this.db.exec(`
                INSERT OR IGNORE INTO download_queue_v2 (id, download_id, queue_position, priority, created_at)
                SELECT q.id, q.download_id, ${posExpr}, q.priority, ${createdExpr}
                FROM download_queue q
                INNER JOIN downloads d ON d.id = q.download_id;
                DROP TABLE download_queue;
              `);
            }
            this.db.exec(`
              ALTER TABLE download_queue_v2 RENAME TO download_queue;
              CREATE INDEX IF NOT EXISTS idx_download_queue_order ON download_queue(priority DESC, queue_position ASC);
            `);
          }

          const settingsCols = this.tableExists('settings') ? this.getTableColumns('settings') : new Set<string>();
          if (!settingsCols.has('id')) {
            this.db.exec(`
              CREATE TABLE settings_v2 (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                key TEXT NOT NULL UNIQUE,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
              );
            `);
            if (this.tableExists('settings')) {
              this.db.exec(`
                INSERT OR IGNORE INTO settings_v2 (key, value, updated_at)
                SELECT key, value, updated_at FROM settings;
                DROP TABLE settings;
              `);
            }
            this.db.exec(`
              ALTER TABLE settings_v2 RENAME TO settings;
              CREATE INDEX IF NOT EXISTS idx_settings_key ON settings(key);
            `);
          }

          const profileCols = this.tableExists('local_profile') ? this.getTableColumns('local_profile') : new Set<string>();
          if (!profileCols.has('avatar') || !profileCols.has('created_at')) {
            this.db.exec(`
              CREATE TABLE local_profile_v2 (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL DEFAULT 'local-user',
                display_name TEXT NOT NULL,
                avatar TEXT NOT NULL,
                joined_date TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
              );
            `);
            if (this.tableExists('local_profile')) {
              const avatarExpr = profileCols.has('avatar')
                ? 'avatar'
                : profileCols.has('avatar_seed')
                ? 'avatar_seed'
                : "'D'";
              const createdExpr = profileCols.has('created_at')
                ? 'created_at'
                : profileCols.has('joined_date')
                ? 'joined_date'
                : `'${now}'`;
              this.db.exec(`
                INSERT OR IGNORE INTO local_profile_v2 (id, username, display_name, avatar, joined_date, created_at, updated_at)
                SELECT id, username, display_name, ${avatarExpr}, joined_date, ${createdExpr}, updated_at FROM local_profile;
                DROP TABLE local_profile;
              `);
            }
            this.db.exec('ALTER TABLE local_profile_v2 RENAME TO local_profile;');
          }

          this.seedDefaultCategoriesAndProfile();
        },
      },
      {
        version: 3,
        name: 'torrent_support_schema',
        up: () => {
          const dlCols = this.getTableColumns('downloads');
          const addCol = (colName: string, def: string) => {
            if (!dlCols.has(colName)) {
              this.db.exec(`ALTER TABLE downloads ADD COLUMN ${colName} ${def};`);
            }
          };

          addCol('source_type', "TEXT NOT NULL DEFAULT 'http'");
          addCol('info_hash', 'TEXT');
          addCol('torrent_data', 'TEXT');
          addCol('selected_files', 'TEXT');
          addCol('peers_count', 'INTEGER NOT NULL DEFAULT 0');
          addCol('seeders_count', 'INTEGER NOT NULL DEFAULT 0');
          addCol('is_seeding', 'INTEGER NOT NULL DEFAULT 0');
          addCol('max_upload_limit_kbps', 'INTEGER NOT NULL DEFAULT 0');
          addCol('seed_ratio', 'REAL NOT NULL DEFAULT 0');
          addCol('seed_time_minutes', 'INTEGER NOT NULL DEFAULT 0');

          this.db.exec(`
            CREATE INDEX IF NOT EXISTS idx_downloads_source_type ON downloads(source_type);
            CREATE INDEX IF NOT EXISTS idx_downloads_info_hash ON downloads(info_hash);
          `);
        },
      },
      {
        version: 4,
        name: 'browser_bookmarks_and_history',
        up: () => {
          this.db.exec(`
            CREATE TABLE IF NOT EXISTS browser_bookmarks (
              id TEXT PRIMARY KEY,
              url TEXT NOT NULL UNIQUE,
              title TEXT NOT NULL,
              favicon TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_browser_bookmarks_updated_at
              ON browser_bookmarks(updated_at DESC);

            CREATE TABLE IF NOT EXISTS browser_history (
              id TEXT PRIMARY KEY,
              url TEXT NOT NULL UNIQUE,
              title TEXT NOT NULL,
              favicon TEXT NOT NULL DEFAULT '',
              visit_count INTEGER NOT NULL DEFAULT 1,
              visited_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_browser_history_visited_at
              ON browser_history(visited_at DESC);
          `);
        },
      },
      {
        version: 5,
        name: 'scheduler_and_bandwidth_profiles',
        up: () => {
          const now = new Date().toISOString();
          this.db.exec(`
            CREATE TABLE IF NOT EXISTS scheduled_downloads (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              source_type TEXT NOT NULL CHECK (source_type IN ('http', 'magnet')),
              url TEXT NOT NULL,
              filename TEXT,
              destination TEXT NOT NULL,
              category_id TEXT,
              max_connections INTEGER NOT NULL DEFAULT 5,
              max_speed_limit_kbps INTEGER NOT NULL DEFAULT 0,
              max_upload_limit_kbps INTEGER NOT NULL DEFAULT 0,
              max_retries INTEGER NOT NULL DEFAULT 3,
              scheduled_at TEXT NOT NULL,
              status TEXT NOT NULL CHECK (status IN ('scheduled', 'starting', 'downloading', 'completed', 'failed', 'cancelled')),
              download_id TEXT,
              error_message TEXT,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_scheduled_downloads_status_time
              ON scheduled_downloads(status, scheduled_at ASC);

            CREATE TABLE IF NOT EXISTS bandwidth_profiles (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL UNIQUE,
              is_builtin INTEGER NOT NULL DEFAULT 0,
              max_download_kbps INTEGER NOT NULL DEFAULT 0,
              max_upload_kbps INTEGER NOT NULL DEFAULT 0,
              max_connections INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );
          `);

          const insertProfile = this.db.prepare(
            `INSERT OR IGNORE INTO bandwidth_profiles (
              id, name, is_builtin, max_download_kbps, max_upload_kbps, max_connections, created_at, updated_at
            ) VALUES (?, ?, 1, ?, ?, ?, ?, ?)`
          );
          const builtIns: [string, string, number, number, number][] = [
            ['unlimited', 'Unlimited', 0, 0, 0],
            ['high-speed', 'High Speed', 10240, 2048, 8],
            ['normal', 'Normal', 2048, 512, 5],
            ['limited', 'Limited', 512, 128, 2],
          ];
          for (const [id, name, dl, ul, conn] of builtIns) {
            insertProfile.run(id, name, dl, ul, conn, now, now);
          }
        },
      },
    ];

    for (const migration of migrations) {
      if (applied.has(migration.version)) continue;

      // Temporarily disable FK checks during schema rebuilds when needed
      this.db.pragma('foreign_keys = OFF');
      try {
        const tx = this.db.transaction(() => {
          migration.up();
          this.db
            .prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')
            .run(migration.version, migration.name, new Date().toISOString());
        });
        tx();
      } finally {
        this.db.pragma('foreign_keys = ON');
      }
    }
  }

  runInTransaction<T>(fn: () => T): T {
    try {
      const tx = this.db.transaction(fn);
      return tx();
    } catch (err) {
      throw new DatabaseError(`Transaction failed: ${(err as Error).message}`, err);
    }
  }

  private mapDownloadRow(row: DownloadRow): DownloadRecord {
    const categoryId = VALID_CATEGORIES.has(row.category_id) ? row.category_id : 'other';
    let selectedFiles: number[] | null = null;
    if (row.selected_files) {
      try {
        const parsed = JSON.parse(row.selected_files);
        if (Array.isArray(parsed)) {
          selectedFiles = parsed.filter((n): n is number => typeof n === 'number');
        }
      } catch {
        selectedFiles = null;
      }
    }

    return {
      id: row.id,
      gid: row.gid,
      url: row.url,
      name: row.file_name,
      fileName: row.file_name,
      destination: row.destination,
      filePath: row.file_path,
      category: categoryId,
      categoryId,
      status: normalizeStatus(row.status),
      totalSizeBytes: row.total_length,
      totalLength: row.total_length,
      downloadedSizeBytes: row.completed_length,
      completedLength: row.completed_length,
      speedBytesPerSec: row.download_speed,
      downloadSpeed: row.download_speed,
      uploadSpeed: row.upload_speed,
      etaSeconds: row.eta_seconds,
      progressPercent: row.progress_percent,
      maxConnections: row.max_connections,
      maxSpeedLimitKbps: row.max_speed_limit_kbps,
      maxRetries: row.max_retries,
      sourceType: row.source_type ?? 'http',
      infoHash: row.info_hash ?? null,
      torrentData: row.torrent_data ?? null,
      selectedFiles,
      peersCount: row.peers_count ?? 0,
      seedersCount: row.seeders_count ?? 0,
      isSeeding: Boolean(row.is_seeding),
      maxUploadLimitKbps: row.max_upload_limit_kbps ?? 0,
      seedRatio: row.seed_ratio ?? 0,
      seedTimeMinutes: row.seed_time_minutes ?? 0,
      errorCode: row.error_code,
      errorMessage: row.error_message,
      queuePosition: row.queue_position ?? null,
      priority: row.priority ?? 0,
      createdAt: row.created_at,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      updatedAt: row.updated_at,
    };
  }

  // --- Settings ---

  seedSettingsFromJsonIfEmpty(jsonPath: string, defaults: AppSettings): void {
    const countRow = this.db.prepare('SELECT COUNT(*) as count FROM settings').get() as {
      count: number;
    };
    if (countRow.count > 0) return;

    let initial = { ...defaults };
    try {
      if (fs.existsSync(jsonPath)) {
        const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as Partial<AppSettings>;
        initial = { ...defaults, ...parsed };
      }
    } catch {
      // Ignore malformed legacy settings file and seed defaults
    }
    this.saveSettings(initial);
  }

  getSetting<T = unknown>(key: string, fallback?: T): T | undefined {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    if (!row) return fallback;
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return row.value as unknown as T;
    }
  }

  setSetting(key: string, value: unknown): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, JSON.stringify(value), now);
  }

  deleteSetting(key: string): void {
    this.db.prepare('DELETE FROM settings WHERE key = ?').run(key);
  }

  getSettings(defaults: AppSettings): AppSettings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as {
      key: string;
      value: string;
    }[];
    const result: Record<string, unknown> = { ...defaults };
    for (const row of rows) {
      try {
        result[row.key] = JSON.parse(row.value);
      } catch {
        result[row.key] = row.value;
      }
    }
    return result as unknown as AppSettings;
  }

  saveSettings(partial: Partial<AppSettings>): boolean {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);

    this.runInTransaction(() => {
      for (const [key, val] of Object.entries(partial)) {
        if (val !== undefined) {
          stmt.run(key, JSON.stringify(val), now);
        }
      }
    });
    return true;
  }

  // --- Local Profile ---

  getProfile(): LocalProfile {
    const row = this.db
      .prepare('SELECT * FROM local_profile WHERE id = ?')
      .get('default') as ProfileRow | undefined;

    if (!row) {
      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO local_profile (id, username, display_name, avatar, joined_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run('default', 'local-user', 'Local User', 'D', now, now, now);
      return {
        id: 'default',
        username: 'local-user',
        displayName: 'Local User',
        avatar: 'D',
        avatarSeed: 'D',
        joinedDate: now,
        createdAt: now,
        updatedAt: now,
      };
    }

    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      avatar: row.avatar,
      avatarSeed: row.avatar,
      joinedDate: row.joined_date,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  saveProfile(
    partial: Partial<Pick<LocalProfile, 'displayName' | 'avatarSeed' | 'avatar'>>
  ): LocalProfile {
    const current = this.getProfile();
    const displayName = (partial.displayName ?? current.displayName).trim() || 'Local User';
    const rawAvatar = partial.avatar ?? partial.avatarSeed ?? current.avatar;
    const avatar = rawAvatar.trim().slice(0, 2) || 'D';
    const now = new Date().toISOString();

    this.db
      .prepare('UPDATE local_profile SET display_name = ?, avatar = ?, updated_at = ? WHERE id = ?')
      .run(displayName, avatar, now, 'default');

    return {
      ...current,
      displayName,
      avatar,
      avatarSeed: avatar,
      updatedAt: now,
    };
  }

  // --- Downloads ---

  insertDownload(record: DownloadRecord): DownloadRecord {
    const fileName = record.fileName || record.name;
    const rawCat = record.categoryId ?? record.category;
    const categoryId: MediaCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'other';
    const totalLength = record.totalLength ?? record.totalSizeBytes ?? 0;
    const completedLength = record.completedLength ?? record.downloadedSizeBytes ?? 0;
    const downloadSpeed = record.downloadSpeed ?? record.speedBytesPerSec ?? 0;
    const uploadSpeed = record.uploadSpeed ?? 0;
    const selectedFilesJson =
      Array.isArray(record.selectedFiles) && record.selectedFiles.length > 0
        ? JSON.stringify(record.selectedFiles)
        : null;

    try {
      this.db
        .prepare(
          `INSERT INTO downloads (
            id, gid, url, file_name, file_path, destination, category_id,
            total_length, completed_length, download_speed, upload_speed,
            eta_seconds, progress_percent, status, error_code, error_message,
            max_connections, max_speed_limit_kbps, max_retries,
            source_type, info_hash, torrent_data, selected_files,
            peers_count, seeders_count, is_seeding,
            max_upload_limit_kbps, seed_ratio, seed_time_minutes,
            created_at, started_at, completed_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          record.id,
          record.gid || null,
          record.url,
          fileName,
          record.filePath,
          record.destination,
          categoryId,
          totalLength,
          completedLength,
          downloadSpeed,
          uploadSpeed,
          record.etaSeconds,
          record.progressPercent,
          normalizeStatus(record.status),
          record.errorCode ?? null,
          record.errorMessage ?? null,
          record.maxConnections,
          record.maxSpeedLimitKbps,
          record.maxRetries,
          record.sourceType ?? 'http',
          record.infoHash ?? null,
          record.torrentData ?? null,
          selectedFilesJson,
          record.peersCount ?? 0,
          record.seedersCount ?? 0,
          record.isSeeding ? 1 : 0,
          record.maxUploadLimitKbps ?? 0,
          record.seedRatio ?? 0,
          record.seedTimeMinutes ?? 0,
          record.createdAt,
          record.startedAt ?? null,
          record.completedAt ?? null,
          record.updatedAt
        );
    } catch (err) {
      throw new DatabaseError(`Failed to insert download: ${(err as Error).message}`, err);
    }

    return this.getDownloadById(record.id) ?? record;
  }

  updateDownload(
    id: string,
    patch: Partial<Omit<DownloadRecord, 'id' | 'createdAt'>>
  ): DownloadRecord | null {
    const current = this.getDownloadById(id);
    if (!current) return null;

    const fileName = patch.fileName ?? patch.name ?? current.fileName;
    const rawCat = patch.categoryId ?? patch.category ?? current.categoryId;
    const categoryId: MediaCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'other';
    const totalLength = patch.totalLength ?? patch.totalSizeBytes ?? current.totalLength;
    const completedLength =
      patch.completedLength ?? patch.downloadedSizeBytes ?? current.completedLength;
    const downloadSpeed = patch.downloadSpeed ?? patch.speedBytesPerSec ?? current.downloadSpeed;
    const uploadSpeed = patch.uploadSpeed ?? current.uploadSpeed;
    const updatedAt = patch.updatedAt ?? new Date().toISOString();
    const status = patch.status ? normalizeStatus(patch.status) : current.status;
    const nextSelectedFiles =
      patch.selectedFiles !== undefined ? patch.selectedFiles : current.selectedFiles;
    const selectedFilesJson =
      Array.isArray(nextSelectedFiles) && nextSelectedFiles.length > 0
        ? JSON.stringify(nextSelectedFiles)
        : null;

    this.db
      .prepare(
        `UPDATE downloads SET
          gid = ?, url = ?, file_name = ?, file_path = ?, destination = ?, category_id = ?,
          total_length = ?, completed_length = ?, download_speed = ?, upload_speed = ?,
          eta_seconds = ?, progress_percent = ?, status = ?, error_code = ?, error_message = ?,
          max_connections = ?, max_speed_limit_kbps = ?, max_retries = ?,
          source_type = ?, info_hash = ?, torrent_data = ?, selected_files = ?,
          peers_count = ?, seeders_count = ?, is_seeding = ?,
          max_upload_limit_kbps = ?, seed_ratio = ?, seed_time_minutes = ?,
          started_at = ?, completed_at = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        patch.gid !== undefined ? patch.gid || null : current.gid,
        patch.url ?? current.url,
        fileName,
        patch.filePath !== undefined ? patch.filePath : current.filePath,
        patch.destination ?? current.destination,
        categoryId,
        totalLength,
        completedLength,
        downloadSpeed,
        uploadSpeed,
        patch.etaSeconds ?? current.etaSeconds,
        patch.progressPercent ?? current.progressPercent,
        status,
        patch.errorCode !== undefined ? patch.errorCode : current.errorCode ?? null,
        patch.errorMessage !== undefined ? patch.errorMessage : current.errorMessage ?? null,
        patch.maxConnections ?? current.maxConnections,
        patch.maxSpeedLimitKbps ?? current.maxSpeedLimitKbps,
        patch.maxRetries ?? current.maxRetries,
        patch.sourceType ?? current.sourceType ?? 'http',
        patch.infoHash !== undefined ? patch.infoHash : current.infoHash ?? null,
        patch.torrentData !== undefined ? patch.torrentData : current.torrentData ?? null,
        selectedFilesJson,
        patch.peersCount ?? current.peersCount ?? 0,
        patch.seedersCount ?? current.seedersCount ?? 0,
        (patch.isSeeding !== undefined ? patch.isSeeding : current.isSeeding) ? 1 : 0,
        patch.maxUploadLimitKbps ?? current.maxUploadLimitKbps ?? 0,
        patch.seedRatio ?? current.seedRatio ?? 0,
        patch.seedTimeMinutes ?? current.seedTimeMinutes ?? 0,
        patch.startedAt !== undefined ? patch.startedAt : current.startedAt ?? null,
        patch.completedAt !== undefined ? patch.completedAt : current.completedAt ?? null,
        updatedAt,
        id
      );

    return this.getDownloadById(id);
  }

  updateDownloadsBatch(
    updates: Array<{ id: string; patch: Partial<Omit<DownloadRecord, 'id' | 'createdAt'>> }>
  ): void {
    if (updates.length === 0) return;
    this.runInTransaction(() => {
      for (const { id, patch } of updates) {
        this.updateDownload(id, patch);
      }
    });
  }

  getDownloadById(id: string): DownloadRecord | null {
    const row = this.db
      .prepare(
        `SELECT d.*, q.queue_position, q.priority
         FROM downloads d
         LEFT JOIN download_queue q ON q.download_id = d.id
         WHERE d.id = ?`
      )
      .get(id) as DownloadRow | undefined;
    return row ? this.mapDownloadRow(row) : null;
  }

  getDownloadByGid(gid: string): DownloadRecord | null {
    const row = this.db
      .prepare(
        `SELECT d.*, q.queue_position, q.priority
         FROM downloads d
         LEFT JOIN download_queue q ON q.download_id = d.id
         WHERE d.gid = ?`
      )
      .get(gid) as DownloadRow | undefined;
    return row ? this.mapDownloadRow(row) : null;
  }

  findDuplicateActiveDownload(url: string, destination: string): DownloadRecord | null {
    const normalizedDest = path.resolve(destination);
    const rows = this.db
      .prepare(
        `SELECT d.*, q.queue_position, q.priority
         FROM downloads d
         LEFT JOIN download_queue q ON q.download_id = d.id
         WHERE d.url = ? AND d.status IN ('active', 'waiting', 'queued')`
      )
      .all(url) as DownloadRow[];

    for (const row of rows) {
      if (path.resolve(row.destination) === normalizedDest) {
        return this.mapDownloadRow(row);
      }
    }
    return null;
  }

  findDuplicateActiveTorrent(infoHash: string, destination: string): DownloadRecord | null {
    if (!infoHash) return null;
    const normalizedHash = infoHash.trim().toLowerCase();
    const normalizedDest = path.resolve(destination);
    const rows = this.db
      .prepare(
        `SELECT d.*, q.queue_position, q.priority
         FROM downloads d
         LEFT JOIN download_queue q ON q.download_id = d.id
         WHERE LOWER(d.info_hash) = ? AND d.status IN ('active', 'waiting', 'queued')`
      )
      .all(normalizedHash) as DownloadRow[];

    for (const row of rows) {
      if (path.resolve(row.destination) === normalizedDest) {
        return this.mapDownloadRow(row);
      }
    }
    return null;
  }

  listDownloads(): DownloadRecord[] {
    const rows = this.db
      .prepare(
        `SELECT d.*, q.queue_position, q.priority
         FROM downloads d
         LEFT JOIN download_queue q ON q.download_id = d.id
         ORDER BY d.created_at DESC`
      )
      .all() as DownloadRow[];
    return rows.map((row) => this.mapDownloadRow(row));
  }

  listDownloadsByStatus(statuses: DownloadStatus[]): DownloadRecord[] {
    if (statuses.length === 0) return [];
    const placeholders = statuses.map(() => '?').join(', ');
    const rows = this.db
      .prepare(
        `SELECT d.*, q.queue_position, q.priority
         FROM downloads d
         LEFT JOIN download_queue q ON q.download_id = d.id
         WHERE d.status IN (${placeholders})
         ORDER BY d.created_at ASC`
      )
      .all(...statuses) as DownloadRow[];
    return rows.map((row) => this.mapDownloadRow(row));
  }

  deleteDownload(id: string): boolean {
    const info = this.db.prepare('DELETE FROM downloads WHERE id = ?').run(id);
    return info.changes > 0;
  }

  deleteDownloadsBatch(ids: string[]): number {
    if (ids.length === 0) return 0;
    const uniqueIds = Array.from(new Set(ids));
    return this.runInTransaction(() => {
      let totalDeleted = 0;
      const chunkSize = 500;
      for (let i = 0; i < uniqueIds.length; i += chunkSize) {
        const chunk = uniqueIds.slice(i, i + chunkSize);
        const placeholders = chunk.map(() => '?').join(', ');
        const info = this.db
          .prepare(`DELETE FROM downloads WHERE id IN (${placeholders})`)
          .run(...chunk);
        totalDeleted += info.changes;
      }
      return totalDeleted;
    });
  }

  clearDownloadsByStatus(statuses: DownloadStatus[]): number {
    if (statuses.length === 0) return 0;
    const normalized = Array.from(new Set(statuses.map((s) => normalizeStatus(s))));
    return this.runInTransaction(() => {
      const placeholders = normalized.map(() => '?').join(', ');
      const info = this.db
        .prepare(`DELETE FROM downloads WHERE status IN (${placeholders})`)
        .run(...normalized);
      return info.changes;
    });
  }

  clearFinishedHistory(): number {
    return this.clearDownloadsByStatus(['completed', 'failed', 'removed']);
  }

  // --- Download Queue ---

  enqueueDownload(downloadId: string, priority = 0): void {
    const maxRow = this.db
      .prepare('SELECT COALESCE(MAX(queue_position), 0) as maxPos FROM download_queue')
      .get() as { maxPos: number };

    this.db
      .prepare(
        `INSERT INTO download_queue (id, download_id, queue_position, priority, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(download_id) DO UPDATE SET priority = excluded.priority`
      )
      .run(crypto.randomUUID(), downloadId, maxRow.maxPos + 1, priority, new Date().toISOString());
  }

  dequeueDownload(downloadId: string): void {
    this.db.prepare('DELETE FROM download_queue WHERE download_id = ?').run(downloadId);
  }

  getQueuedDownloads(): DownloadRecord[] {
    const rows = this.db
      .prepare(
        `SELECT d.*, q.queue_position, q.priority
         FROM downloads d
         INNER JOIN download_queue q ON q.download_id = d.id
         WHERE d.status = 'queued'
         ORDER BY q.priority DESC, q.queue_position ASC, d.created_at ASC`
      )
      .all() as DownloadRow[];
    return rows.map((row) => this.mapDownloadRow(row));
  }

  reorderQueue(orderedDownloadIds: string[]): void {
    this.runInTransaction(() => {
      const updateStmt = this.db.prepare(
        'UPDATE download_queue SET queue_position = ? WHERE download_id = ?'
      );
      let pos = 1;
      for (const dlId of orderedDownloadIds) {
        updateStmt.run(pos++, dlId);
      }

      // Normalize any remaining items after the explicitly ordered ones
      const remaining = this.db
        .prepare('SELECT download_id FROM download_queue ORDER BY priority DESC, queue_position ASC')
        .all() as { download_id: string }[];
      const orderedSet = new Set(orderedDownloadIds);
      for (const row of remaining) {
        if (!orderedSet.has(row.download_id)) {
          updateStmt.run(pos++, row.download_id);
        }
      }
    });
  }

  setQueuePriority(downloadId: string, priority: number): void {
    this.db
      .prepare('UPDATE download_queue SET priority = ? WHERE download_id = ?')
      .run(priority, downloadId);
  }

  syncQueueIntegrity(): void {
    this.runInTransaction(() => {
      // Remove queue entries whose downloads are no longer queued
      this.db
        .prepare(
          `DELETE FROM download_queue
           WHERE download_id NOT IN (SELECT id FROM downloads WHERE status = 'queued')`
        )
        .run();

      // Ensure all downloads in 'queued' status have a queue row
      const missing = this.db
        .prepare(
          `SELECT id FROM downloads
           WHERE status = 'queued'
           AND id NOT IN (SELECT download_id FROM download_queue)
           ORDER BY created_at ASC`
        )
        .all() as { id: string }[];

      for (const row of missing) {
        this.enqueueDownload(row.id, 0);
      }
    });
  }

  // --- Aggregates & Diagnostics ---

  getDownloadStats(globalDownloadSpeed = 0, globalUploadSpeed = 0): DownloadStats {
    const rows = this.db
      .prepare(
        `SELECT
           status,
           COUNT(*) as count,
           COALESCE(SUM(completed_length), 0) as total_downloaded,
           COALESCE(SUM(download_speed), 0) as sum_speed,
           COALESCE(SUM(upload_speed), 0) as sum_upload_speed
         FROM downloads
         GROUP BY status`
      )
      .all() as {
      status: DownloadStatus;
      count: number;
      total_downloaded: number;
      sum_speed: number;
      sum_upload_speed: number;
    }[];

    let activeCount = 0;
    let waitingCount = 0;
    let queuedCount = 0;
    let pausedCount = 0;
    let completedCount = 0;
    let failedCount = 0;
    let removedCount = 0;
    let totalDownloadedBytes = 0;
    let activeSpeedSum = 0;
    let activeUploadSum = 0;

    for (const row of rows) {
      totalDownloadedBytes += row.total_downloaded;
      switch (normalizeStatus(row.status)) {
        case 'active':
          activeCount += row.count;
          activeSpeedSum += row.sum_speed;
          activeUploadSum += row.sum_upload_speed;
          break;
        case 'waiting':
          waitingCount += row.count;
          break;
        case 'queued':
          queuedCount += row.count;
          break;
        case 'paused':
          pausedCount += row.count;
          break;
        case 'completed':
          completedCount += row.count;
          break;
        case 'failed':
          failedCount += row.count;
          break;
        case 'removed':
          removedCount += row.count;
          break;
      }
    }

    return {
      activeCount,
      waitingCount,
      queuedCount,
      pausedCount,
      completedCount,
      failedCount,
      removedCount,
      totalDownloadedBytes,
      downloadSpeedBytes: globalDownloadSpeed > 0 ? globalDownloadSpeed : activeSpeedSum,
      uploadSpeedBytes: globalUploadSpeed > 0 ? globalUploadSpeed : activeUploadSum,
    };
  }

  listCategories(): CategoryRecord[] {
    const rows = this.db
      .prepare('SELECT id, name, icon, extensions, created_at FROM categories ORDER BY name ASC')
      .all() as {
      id: MediaCategory;
      name: string;
      icon: string;
      extensions: string;
      created_at: string;
    }[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      icon: r.icon,
      extensions: JSON.parse(r.extensions || '[]') as string[],
      createdAt: r.created_at,
    }));
  }

  getCategoryById(id: string): CategoryRecord | null {
    const row = this.db
      .prepare('SELECT id, name, icon, extensions, created_at FROM categories WHERE id = ?')
      .get(id) as
      | {
          id: MediaCategory;
          name: string;
          icon: string;
          extensions: string;
          created_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      icon: row.icon,
      extensions: JSON.parse(row.extensions || '[]') as string[],
      createdAt: row.created_at,
    };
  }

  // --- Embedded Browser Bookmarks & History ---

  listBookmarks(): BrowserBookmark[] {
    const rows = this.db
      .prepare(
        `SELECT id, url, title, favicon, created_at, updated_at
         FROM browser_bookmarks
         ORDER BY updated_at DESC`
      )
      .all() as {
      id: string;
      url: string;
      title: string;
      favicon: string;
      created_at: string;
      updated_at: string;
    }[];

    return rows.map((row) => ({
      id: row.id,
      url: row.url,
      title: row.title,
      favicon: row.favicon,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  addBookmark(input: { url: string; title?: string; favicon?: string }): BrowserBookmark {
    const url = input.url.trim();
    const title = (input.title || url).trim() || url;
    const favicon = (input.favicon || '').trim();
    const now = new Date().toISOString();

    const existing = this.db
      .prepare('SELECT id, created_at FROM browser_bookmarks WHERE url = ?')
      .get(url) as { id: string; created_at: string } | undefined;

    if (existing) {
      this.db
        .prepare(
          `UPDATE browser_bookmarks
           SET title = ?, favicon = CASE WHEN ? != '' THEN ? ELSE favicon END, updated_at = ?
           WHERE id = ?`
        )
        .run(title, favicon, favicon, now, existing.id);

      const updated = this.db
        .prepare('SELECT id, url, title, favicon, created_at, updated_at FROM browser_bookmarks WHERE id = ?')
        .get(existing.id) as {
        id: string;
        url: string;
        title: string;
        favicon: string;
        created_at: string;
        updated_at: string;
      };

      return {
        id: updated.id,
        url: updated.url,
        title: updated.title,
        favicon: updated.favicon,
        createdAt: updated.created_at,
        updatedAt: updated.updated_at,
      };
    }

    const id = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO browser_bookmarks (id, url, title, favicon, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, url, title, favicon, now, now);

    return {
      id,
      url,
      title,
      favicon,
      createdAt: now,
      updatedAt: now,
    };
  }

  removeBookmark(idOrUrl: string): boolean {
    const key = idOrUrl.trim();
    if (!key) return false;
    const info = this.db
      .prepare('DELETE FROM browser_bookmarks WHERE id = ? OR url = ?')
      .run(key, key);
    return info.changes > 0;
  }

  listHistory(limit = 200): BrowserHistoryEntry[] {
    const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit)));
    const rows = this.db
      .prepare(
        `SELECT id, url, title, favicon, visit_count, visited_at
         FROM browser_history
         ORDER BY visited_at DESC
         LIMIT ?`
      )
      .all(safeLimit) as {
      id: string;
      url: string;
      title: string;
      favicon: string;
      visit_count: number;
      visited_at: string;
    }[];

    return rows.map((row) => ({
      id: row.id,
      url: row.url,
      title: row.title,
      favicon: row.favicon,
      visitCount: row.visit_count,
      visitedAt: row.visited_at,
    }));
  }

  recordHistoryVisit(input: { url: string; title?: string; favicon?: string }): BrowserHistoryEntry {
    const url = input.url.trim();
    const title = (input.title || url).trim() || url;
    const favicon = (input.favicon || '').trim();
    const now = new Date().toISOString();

    const existing = this.db
      .prepare('SELECT id, title, favicon, visit_count FROM browser_history WHERE url = ?')
      .get(url) as { id: string; title: string; favicon: string; visit_count: number } | undefined;

    if (existing) {
      const nextCount = existing.visit_count + 1;
      const nextTitle = title !== url || !existing.title ? title : existing.title;
      const nextFavicon = favicon || existing.favicon;
      this.db
        .prepare(
          `UPDATE browser_history
           SET title = ?, favicon = ?, visit_count = ?, visited_at = ?
           WHERE id = ?`
        )
        .run(nextTitle, nextFavicon, nextCount, now, existing.id);

      return {
        id: existing.id,
        url,
        title: nextTitle,
        favicon: nextFavicon,
        visitCount: nextCount,
        visitedAt: now,
      };
    }

    const id = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO browser_history (id, url, title, favicon, visit_count, visited_at)
         VALUES (?, ?, ?, ?, 1, ?)`
      )
      .run(id, url, title, favicon, now);

    return {
      id,
      url,
      title,
      favicon,
      visitCount: 1,
      visitedAt: now,
    };
  }

  updateHistoryMetadata(input: { url: string; title?: string; favicon?: string }): void {
    const url = input.url.trim();
    if (!url) return;
    const title = input.title?.trim() || '';
    const favicon = input.favicon?.trim() || '';
    if (!title && !favicon) return;

    this.db
      .prepare(
        `UPDATE browser_history
         SET title = CASE WHEN ? != '' THEN ? ELSE title END,
             favicon = CASE WHEN ? != '' THEN ? ELSE favicon END
         WHERE url = ?`
      )
      .run(title, title, favicon, favicon, url);
  }

  clearBrowserHistory(): number {
    const info = this.db.prepare('DELETE FROM browser_history').run();
    return info.changes;
  }

  private mapScheduledRow(row: ScheduledDownloadRow): ScheduledDownloadRecord {
    return {
      id: row.id,
      name: row.name,
      sourceType: row.source_type,
      url: row.url,
      filename: row.filename,
      destination: row.destination,
      categoryId: row.category_id,
      maxConnections: Number(row.max_connections || 5),
      maxSpeedLimitKbps: Number(row.max_speed_limit_kbps || 0),
      maxUploadLimitKbps: Number(row.max_upload_limit_kbps || 0),
      maxRetries: Number(row.max_retries || 3),
      scheduledAt: row.scheduled_at,
      status: row.status,
      downloadId: row.download_id,
      errorMessage: row.error_message,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapBandwidthProfileRow(row: BandwidthProfileRow): BandwidthProfile {
    return {
      id: row.id,
      name: row.name,
      isBuiltin: Number(row.is_builtin) === 1,
      maxDownloadKbps: Math.max(0, Number(row.max_download_kbps || 0)),
      maxUploadKbps: Math.max(0, Number(row.max_upload_kbps || 0)),
      maxConnections: Math.max(0, Number(row.max_connections || 0)),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  listSchedules(): ScheduledDownloadRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM scheduled_downloads ORDER BY scheduled_at ASC, created_at DESC')
      .all() as ScheduledDownloadRow[];
    return rows.map((row) => this.mapScheduledRow(row));
  }

  getScheduleById(id: string): ScheduledDownloadRecord | null {
    const row = this.db
      .prepare('SELECT * FROM scheduled_downloads WHERE id = ?')
      .get(id) as ScheduledDownloadRow | undefined;
    return row ? this.mapScheduledRow(row) : null;
  }

  getScheduleByDownloadId(downloadId: string): ScheduledDownloadRecord | null {
    const row = this.db
      .prepare('SELECT * FROM scheduled_downloads WHERE download_id = ? LIMIT 1')
      .get(downloadId) as ScheduledDownloadRow | undefined;
    return row ? this.mapScheduledRow(row) : null;
  }

  createSchedule(input: CreateScheduleInput & {
    id?: string;
    sourceType: ScheduleSourceType;
    destination: string;
    name: string;
  }): ScheduledDownloadRecord {
    const id = input.id || crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO scheduled_downloads (
          id, name, source_type, url, filename, destination, category_id,
          max_connections, max_speed_limit_kbps, max_upload_limit_kbps, max_retries,
          scheduled_at, status, download_id, error_message, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', NULL, NULL, ?, ?)`
      )
      .run(
        id,
        input.name,
        input.sourceType,
        input.url,
        input.filename || null,
        input.destination,
        input.category || null,
        Math.max(1, Math.min(16, Math.round(input.maxConnections ?? 5))),
        Math.max(0, Math.round(input.maxSpeedLimitKbps ?? 0)),
        Math.max(0, Math.round(input.maxUploadLimitKbps ?? 0)),
        Math.max(0, Math.min(10, Math.round(input.maxRetries ?? 3))),
        input.scheduledAt,
        now,
        now
      );
    return this.getScheduleById(id)!;
  }

  updateSchedule(id: string, patch: UpdateScheduleInput & {
    status?: ScheduledDownloadStatus;
    downloadId?: string | null;
    errorMessage?: string | null;
  }): ScheduledDownloadRecord | null {
    const existing = this.getScheduleById(id);
    if (!existing) return null;

    const sets: string[] = [];
    const values: unknown[] = [];

    if (patch.name !== undefined) {
      sets.push('name = ?');
      values.push(patch.name.trim() || existing.name);
    }
    if (patch.filename !== undefined) {
      sets.push('filename = ?');
      values.push(patch.filename?.trim() || null);
    }
    if (patch.destination !== undefined) {
      sets.push('destination = ?');
      values.push(patch.destination);
    }
    if (patch.maxConnections !== undefined) {
      sets.push('max_connections = ?');
      values.push(Math.max(1, Math.min(16, Math.round(patch.maxConnections))));
    }
    if (patch.maxSpeedLimitKbps !== undefined) {
      sets.push('max_speed_limit_kbps = ?');
      values.push(Math.max(0, Math.round(patch.maxSpeedLimitKbps)));
    }
    if (patch.maxUploadLimitKbps !== undefined) {
      sets.push('max_upload_limit_kbps = ?');
      values.push(Math.max(0, Math.round(patch.maxUploadLimitKbps)));
    }
    if (patch.scheduledAt !== undefined) {
      sets.push('scheduled_at = ?');
      values.push(patch.scheduledAt);
    }
    if (patch.status !== undefined) {
      sets.push('status = ?');
      values.push(patch.status);
    }
    if (patch.downloadId !== undefined) {
      sets.push('download_id = ?');
      values.push(patch.downloadId);
    }
    if (patch.errorMessage !== undefined) {
      sets.push('error_message = ?');
      values.push(patch.errorMessage);
    }

    if (sets.length === 0) return existing;

    const now = new Date().toISOString();
    sets.push('updated_at = ?');
    values.push(now, id);

    this.db.prepare(`UPDATE scheduled_downloads SET ${sets.join(', ')} WHERE id = ?`).run(...values);
    return this.getScheduleById(id);
  }

  /**
   * Atomically claims all pending schedules whose scheduled_at <= nowIso by
   * transitioning status from 'scheduled' -> 'starting' inside one SQLite transaction.
   * Guarantees zero duplicate dispatches across concurrent timer ticks or IPC calls.
   */
  claimDueSchedules(nowIso: string): ScheduledDownloadRecord[] {
    return this.runInTransaction(() => {
      const dueRows = this.db
        .prepare(
          `SELECT * FROM scheduled_downloads
           WHERE status = 'scheduled' AND scheduled_at <= ?
           ORDER BY scheduled_at ASC`
        )
        .all(nowIso) as ScheduledDownloadRow[];

      if (dueRows.length === 0) return [];

      const updateStmt = this.db.prepare(
        `UPDATE scheduled_downloads
         SET status = 'starting', updated_at = ?
         WHERE id = ? AND status = 'scheduled'`
      );
      const claimed: ScheduledDownloadRecord[] = [];
      const updatedAt = new Date().toISOString();

      for (const row of dueRows) {
        const res = updateStmt.run(updatedAt, row.id);
        if (res.changes > 0) {
          claimed.push(this.mapScheduledRow({ ...row, status: 'starting', updated_at: updatedAt }));
        }
      }
      return claimed;
    });
  }

  recoverInterruptedSchedules(): number {
    return this.runInTransaction(() => {
      const stuckRows = this.db
        .prepare(`SELECT * FROM scheduled_downloads WHERE status = 'starting'`)
        .all() as ScheduledDownloadRow[];
      if (stuckRows.length === 0) return 0;

      const now = new Date().toISOString();
      let recovered = 0;

      for (const row of stuckRows) {
        if (row.download_id) {
          const dl = this.getDownloadById(row.download_id);
          if (dl) {
            const nextStatus: ScheduledDownloadStatus =
              dl.status === 'completed'
                ? 'completed'
                : dl.status === 'failed'
                  ? 'failed'
                  : 'downloading';
            this.db
              .prepare(`UPDATE scheduled_downloads SET status = ?, updated_at = ? WHERE id = ?`)
              .run(nextStatus, now, row.id);
            recovered++;
            continue;
          }
        }
        this.db
          .prepare(`UPDATE scheduled_downloads SET status = 'scheduled', updated_at = ? WHERE id = ?`)
          .run(now, row.id);
        recovered++;
      }
      return recovered;
    });
  }

  listBandwidthProfiles(): BandwidthProfile[] {
    const rows = this.db
      .prepare('SELECT * FROM bandwidth_profiles ORDER BY is_builtin DESC, max_download_kbps DESC, name ASC')
      .all() as BandwidthProfileRow[];
    return rows.map((row) => this.mapBandwidthProfileRow(row));
  }

  getBandwidthProfileById(id: string): BandwidthProfile | null {
    const row = this.db
      .prepare('SELECT * FROM bandwidth_profiles WHERE id = ?')
      .get(id) as BandwidthProfileRow | undefined;
    return row ? this.mapBandwidthProfileRow(row) : null;
  }

  createBandwidthProfile(input: CreateBandwidthProfileInput): BandwidthProfile {
    const name = input.name.trim();
    if (!name) {
      throw new DatabaseError('Bandwidth profile name is required');
    }
    const duplicate = this.db
      .prepare('SELECT id FROM bandwidth_profiles WHERE LOWER(name) = LOWER(?)')
      .get(name) as { id: string } | undefined;
    if (duplicate) {
      throw new DatabaseError(`A bandwidth profile named "${name}" already exists`);
    }

    const id = `custom-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO bandwidth_profiles (
          id, name, is_builtin, max_download_kbps, max_upload_kbps, max_connections, created_at, updated_at
        ) VALUES (?, ?, 0, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        name,
        Math.max(0, Math.round(input.maxDownloadKbps)),
        Math.max(0, Math.round(input.maxUploadKbps)),
        Math.max(0, Math.min(16, Math.round(input.maxConnections ?? 0))),
        now,
        now
      );
    return this.getBandwidthProfileById(id)!;
  }

  updateBandwidthProfile(id: string, input: UpdateBandwidthProfileInput): BandwidthProfile | null {
    const existing = this.getBandwidthProfileById(id);
    if (!existing) return null;

    const sets: string[] = [];
    const values: unknown[] = [];

    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (!trimmed) throw new DatabaseError('Bandwidth profile name cannot be empty');
      if (existing.isBuiltin && trimmed.toLowerCase() !== existing.name.toLowerCase()) {
        throw new DatabaseError('Built-in bandwidth profile names cannot be changed');
      }
      const dup = this.db
        .prepare('SELECT id FROM bandwidth_profiles WHERE LOWER(name) = LOWER(?) AND id != ?')
        .get(trimmed, id) as { id: string } | undefined;
      if (dup) throw new DatabaseError(`A bandwidth profile named "${trimmed}" already exists`);
      sets.push('name = ?');
      values.push(trimmed);
    }

    if (input.maxDownloadKbps !== undefined) {
      if (existing.id === 'unlimited' && input.maxDownloadKbps !== 0) {
        throw new DatabaseError('The Unlimited profile must keep 0 KB/s limits');
      }
      sets.push('max_download_kbps = ?');
      values.push(Math.max(0, Math.round(input.maxDownloadKbps)));
    }

    if (input.maxUploadKbps !== undefined) {
      if (existing.id === 'unlimited' && input.maxUploadKbps !== 0) {
        throw new DatabaseError('The Unlimited profile must keep 0 KB/s limits');
      }
      sets.push('max_upload_kbps = ?');
      values.push(Math.max(0, Math.round(input.maxUploadKbps)));
    }

    if (input.maxConnections !== undefined) {
      sets.push('max_connections = ?');
      values.push(Math.max(0, Math.min(16, Math.round(input.maxConnections))));
    }

    if (sets.length === 0) return existing;
    sets.push('updated_at = ?');
    values.push(new Date().toISOString(), id);

    this.db.prepare(`UPDATE bandwidth_profiles SET ${sets.join(', ')} WHERE id = ?`).run(...values);
    return this.getBandwidthProfileById(id);
  }

  deleteBandwidthProfile(id: string, activeProfileId?: string): boolean {
    const existing = this.getBandwidthProfileById(id);
    if (!existing) return false;
    if (existing.isBuiltin) {
      throw new DatabaseError('Built-in bandwidth profiles cannot be deleted');
    }
    if (activeProfileId && existing.id === activeProfileId) {
      throw new DatabaseError('Cannot delete the currently active bandwidth profile. Switch profiles first.');
    }
    const res = this.db.prepare('DELETE FROM bandwidth_profiles WHERE id = ?').run(id);
    return res.changes > 0;
  }

  getAppliedMigrations(): number[] {
    const rows = this.db
      .prepare('SELECT version FROM schema_migrations ORDER BY version ASC')
      .all() as { version: number }[];
    return rows.map((r) => r.version);
  }

  close(): void {
    this.db.close();
  }
}
