# DownloadHub architecture

## Runtime baseline

Phase 05B pins Electron 45.8.2 and better-sqlite3 13.2.0 (Node-API 10). Native compilation uses the installed Electron headers and source-build override; packaging disables Builder's redundant rebuild because package scripts already perform the exact target build. Main owns all SQLite access. Schema versions stay 1–5. The sandboxed preload only requires Electron and reads supported process platform/version metadata; it contains no removed Node module shims. Browser history delegates through WebContents.navigationHistory. See [Phase 05B evidence](phase05b/VERIFICATION.md).

## Processes and contracts

Electron main (`electron/main/index.ts`) coordinates the application lifecycle and services. It owns filesystem operations, native dialogs, the tray and all persistent data. The React renderer has no direct Node or SQLite access. `electron/preload/index.ts` exposes named methods through `contextBridge`; it never exposes raw `ipcRenderer` or forwards Electron event objects. Shared TypeScript contracts live in `electron/types/ipc.ts`, re-exported to the renderer.

`electron/main/ipc-handlers.ts` validates both caller identity and payloads. Every invocation must originate from the intended main-window WebContents and its actual main frame. Production calls must match the exact renderer file URL; development uses only the explicitly configured localhost URL, including port/path/query. URL fragments may vary. Missing frames, other windows at the same URL, unrelated local files, other localhost pages and browser tabs fail closed. Packaged apps ignore `VITE_DEV_SERVER_URL`.

Both privileged UI and remote browser views retain context isolation, renderer sandboxing and disabled Node integration. CSP restricts scripts to the app, hardware/media permissions are denied by default, and privileged-window navigation is restricted to the same exact app location.

## Renderer

`src/app/App.tsx` initializes stores and subscriptions. `components/layout/Layout.tsx` selects thirteen routes using navigation state. Zustand stores receive typed IPC snapshots/events and provide page actions. The Phase 05 design uses shared UI primitives and semantic light/dark Tailwind/CSS tokens. Theme caching supports startup painting while SQLite stores preferences.

## Downloads and file preservation

`Aria2Manager` resolves the bundled or configured engine, starts it with a random RPC secret on loopback, checks health and handles controlled restarts. `Aria2RpcClient` validates methods/options and limits calls to an allowlist. Secrets are never exposed through the preload bridge.

`DownloadService` owns validation, dispatch and transfer actions. Dispatch, resume, retry and live option decisions share a promise chain, so asynchronous submissions cannot claim the same available slot. `DownloadQueueService` persists queue order, priority and pause state. `DownloadMonitor` polls aria2, persists progress, handles magnet metadata-to-payload GID transitions and emits lifecycle events.

HTTP/HTTPS/FTP output names are reserved by `DownloadFileOwnership` using exclusive `wx` sidecar leases in the destination directory. Payloads and `.aria2` controls are checked after acquiring a lease. Ownership metadata is persisted under internal settings keys, without a schema change. SQLite may contain that metadata even before a queued payload exists. Reserved names coordinate separate owners/processes as well as queued work.

No stale-fragment cleanup deletes payloads automatically. A partial is reused only with the matching lease, observed payload identity and matching regular control-file identity. Authoritative aria2 observations and clean shutdown record those identities. Missing controls, replaced files, unknown pre-05A ownership and ambiguous recovery use another filename while retaining old bytes. Leases are released when tasks complete or records are removed. A crash before ownership metadata is saved can leave a harmless orphan lease; it is skipped, not deleted automatically.

Fresh submissions explicitly disable continuation and overwriting, and enable aria2 auto-renaming. Thus a file appearing after reservation is not treated as a resumable partial; the live integration regression verifies preservation across that race. Resumable owned partials explicitly enable continuation. Torrent multi-file allocation remains delegated to aria2; the new single-file ownership mechanism applies to direct downloads.

## SQLite and legacy migration

`DatabaseService` uses better-sqlite3, WAL and foreign keys. Migrations 1–5 cover the base schema, legacy normalization, torrents, browser records and scheduling/bandwidth. Phase 05A does not add or alter a schema migration.

Tables include `schema_migrations`, `categories`, `downloads`, `download_queue`, `settings`, `local_profile`, `browser_bookmarks`, `browser_history`, `scheduled_downloads` and `bandwidth_profiles`.

`resolveUserDataPaths` honors explicit profiles. Without an override, an absent new database may be initialized from `~/.downloadhub/downloadhub.db`. The legacy connection is read-only. A SQLite read transaction and `serialize()` produce a coherent snapshot including committed WAL pages. The snapshot is written exclusively with restrictive permissions, flushed, checked with SQLite integrity and foreign-key checks, then published using a no-replace hard link. Existing destination databases are preserved, and failures throw instead of silently starting an empty profile. The source DB and WAL are retained. The synchronous snapshot temporarily uses memory proportional to database size; very large profiles may merit a future streaming backup workflow.

## Settings, schedules and browser

`SettingsService` serializes settings writes. Engine-related changes must be accepted before persistence. Persistence failure rolls back the engine; unconfirmed rollback stops it and restores persisted startup options. `BandwidthService` uses the same save path and restores an active profile definition on failure. Per-download/torrent option updates similarly reject RPC failures and roll back on persistence errors.

The scheduler stores pending jobs in SQLite, atomically claims due rows, recovers interrupted dispatch and tracks linked download lifecycles. The application must be running; schedules do not wake a powered-off machine.

`BrowserManager` owns up to 25 WebContentsView tabs in `persist:downloadhub-browser`. Remote views have no privileged preload. Downloads are intercepted and sent to aria2; browser-generated blob/data files are saved by Electron separately. Cookies, authorization headers and referrers are not transferred to aria2, so authenticated-download support remains future work. Browser history/bookmarks are persistent; open tabs are currently session state.

## Packaging

Vite builds `dist/` plus Electron main/preload bundles in `dist-electron/`. electron-builder packages those assets, external aria2 binaries/licenses/icons, and the unpacked SQLite native addon. Linux targets are AppImage and DEB; Windows uses x64 NSIS with user data retained on uninstall. Installer checks, source runtime checks and manual OS tests are separate evidence categories. See [TESTING.md](TESTING.md).

## Main diagnostics and shutdown ownership (Phase 05B.1)

Main installs narrow stdout/stderr EPIPE listeners and writes warnings/errors to an exclusive session log under userData/logs. Unrelated stream errors are rethrown; uncaughtExceptionMonitor records diagnostics without replacing Electron's error handling. Failed settings reads propagate instead of returning fabricated defaults. Once shutdown starts, callbacks use the last healthy settings snapshot and renderer sends stop; privileged IPC is no longer authorized. Repeated quit requests cannot bypass the same shutdown sequence. Startup, scheduler dispatch, settings writes and monitor reads drain before aria2 closure and SQLite close. aria2 waits for the actual close event; forced termination is a failure.

Verification has its own supervisor host and lifetime pipe. The host owns Electron's process group independently from xvfb-run, keeps the display/output readers alive during shutdown, and cleans up on parent IPC disconnect (including parent SIGKILL). Electron watches its verification-only lifetime pipe for supervisor loss. This pipe exposes no renderer API or privileges. Linux verification selects a private X11 display explicitly; normal desktop display selection is unchanged.
