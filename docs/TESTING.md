# DownloadHub testing

## Prerequisites

Use the locked installed dependencies and an Electron-compatible better-sqlite3 native addon. The test launcher invokes Vitest through Electron with `ELECTRON_RUN_AS_NODE=1`, preserving the ABI used by the app. Current CI uses host Node 22; Phase 05B uses Electron 45.8.2 with SQLite 13.2.0, compiled from source against the installed Electron headers (module ABI 150 / Node-API 10). Host Node must satisfy >=22.12.0.

A fresh dependency installation (`npm ci`) or native rebuild (`npm run rebuild:electron`) requires approval when performed by an agent. Do not reinstall merely because a network-restricted test fails. Existing runtime dependencies include bundled aria2, a working Chromium sandbox, Linux display/Xvfb, and the distro libraries needed by Electron/aria2.

## Automated checks

```sh
./node_modules/.bin/tsc --noEmit
npm test
npm run build
npm run verify:checksums
git diff --check
```

Run relevant tests after each implementation group. The full suite includes live localhost HTTP, aria2 RPC and controlled torrent peers. Restricted environments may deny `listen` with `EPERM`, producing hook timeouts; obtain normal execution permission rather than weakening application security.

Phase 05A regressions are in `tests/phase05a-{data-safety,ipc-security,reliability}.test.ts` and `tests/phase05a-ui.test.tsx`. The existing HTTP integration suite also verifies a file created after reservation remains unchanged and that the final received payload matches its SHA-256. Recovery tests verify the actual final output path because an unresumable fragment is intentionally retained under its original name.

Database tests keep a source WAL connection open while migrating, verify committed records and schema versions, compare original DB/WAL hashes, reject corrupt snapshots, simulate publication failures, preserve existing destinations and check repeated startup. No test should open an owner's live database.

IPC fixtures in `tests/helpers/ipc.ts` provide an actual-shaped sender/main-frame relationship. Production has no test-only authorization bypass. Negative checks cover wrong windows/frames, missing information, arbitrary file URLs and unrelated development origins, ports, paths and queries.

## Fresh Electron runtime verification

Build first, then preserve historical evidence with a separate output directory:

```sh
DOWNLOADHUB_VERIFICATION_OUTPUT=/tmp/downloadhub-phase05b-runtime npm run verify:ui
```

On Linux the launcher owns a private Xvfb display and explicitly selects X11, preventing an inherited Wayland socket from opening verification windows on the real desktop. A separate host supervises Electron, waits for actual process/pipe closure, and handles verification-parent termination. Chromium sandboxing stays enabled. The harness uses fresh userData and temporary fixture downloads, tests all thirteen routes in both themes, minimum-window layout, SHA-256-verified downloads including a same-name collision, persistent scheduling, isolated browser navigation/bookmarks, rejection of a second window's privileged IPC and theme persistence. Screenshots and `runtime-results.json` go under the selected directory. Without the override, output defaults to `docs/phase05b-hotfix/`; historical Phase 05/05A evidence is preserved. Browser back/forward, reload and stopping a slow page are also exercised.

The runtime harness tests main-frame caller isolation and verifies that remote tabs have no privileged preload. It does not replace hostile-site penetration testing, OS-native-dialog tests or manual accessibility review.

## Packages and platform QA

`npm run verify:package` inspects existing installers/unpacked assets. `npm run smoke:linux` runs the existing unpacked Linux app with disposable fresh and upgrade profiles. Neither command proves that an old installer contains current source fixes. Record artifact dates/revisions/hashes and distinguish them from a freshly built source runtime.

`npm run package:linux` and `npm run package:win` rebuild native modules and generate new installers. Phase 05B approved the exact runtime/native dependency upgrade and fresh Linux packaging. Further dependency or system-tool installation requires separate approval. Do not publish or install system packages automatically.

Manual checks still required: Windows 10/11 install/startup/native addon/tray/download/resume/schedule/upgrade/uninstall; actual Kali/Debian/Ubuntu runtime and installation; native file/folder dialogs, clipboard permissions, notifications, file-open/reveal and tray clicks; AppImage FUSE and extract-and-run; public HTTPS/FTP and authenticated sites. Test user-data preservation using an isolated copy/snapshot, never a live-only profile.

Record actual results in [PROJECT_STATUS.md](../PROJECT_STATUS.md) and [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md), with phase evidence linked instead of duplicating logs.

## Phase 05B isolated artifacts and SQLite compatibility

Use `DOWNLOADHUB_RELEASE_DIR=/absolute/path npm run verify:package` and the same override for `npm run smoke:linux` to inspect a separate artifact directory. Defaults remain `release` for existing CI. Phase 05B artifacts are retained under `release/phase05b`; historical installers are not overwritten. Package commands retain `--publish never`; no CI run or release is triggered without push/publication approval.

`scripts/verify-sqlite-upgrade.cjs` accepts mode, dependency root, bundled DatabaseService module, fixture directory and baseline report. Bundle DatabaseService with the existing esbuild (`--bundle --platform=node --format=cjs --external:better-sqlite3`) beside the matching dependency tree. Run baseline under the preserved Electron 33/SQLite 12 pair, then upgrade under Electron 45/SQLite 13. The baseline creates a WAL-backed fixture and online backup; upgrade opens an exclusive clone, compares every table/row, validates migrations/FK/integrity/rollback and reopens it. It refuses fixture overwrite. Never use a live profile. See phase05b/sqlite-baseline.json, sqlite-upgrade-results.json and ROLLBACK.md for exact preserved locations.

Review native build config.gypi target/nodedir and the loaded `.node` path. A Node-API addon can load across compatible runtimes; successful loading alone does not prove an Electron-targeted source build. The explicit source rebuild and recorded configuration establish that target.

## Phase 05B.1 EPIPE and lifecycle regressions

The old smoke verifier waited for xvfb-run instead of Electron and could remove a profile/close pipes while the application was still shutting down. Historical Phase 05B clean-exit claims are superseded by phase05b-hotfix/VERIFICATION.md. Main diagnostics now retain warnings/errors and shutdown steps in userData/logs/main-PID-UUID.jsonl (mode 0600); only output-stream EPIPE is expected and handled narrowly. Other errors retain normal failure behavior. Settings read/write failures remain errors, and shutdown waits for settings, scheduler, monitor and aria2 before SQLite closure.

Run the full suite inside Electron as usual. Additional actual-runtime checks:

```sh
DOWNLOADHUB_VERIFICATION_OUTPUT=docs/phase05b-hotfix/source-lifecycle ELECTRON_RUN_AS_NODE=1 ./node_modules/electron/dist/electron scripts/verify-runtime-lifecycle.mjs
ELECTRON_RUN_AS_NODE=1 xvfb-run -a ./node_modules/electron/dist/electron scripts/verify-epipe.mjs
```

The lifecycle check performs three repeated launches and SIGTERM/SIGKILL termination of the verification parent, verifies settings/schema/integrity, checks diagnostic shutdown completion and waits for recorded app/aria2/wrapper PIDs to disappear. Set DOWNLOADHUB_LIFECYCLE_BINARY to an absolute packaged/extracted binary path to exercise actual packaged entrypoints. Set DOWNLOADHUB_VERIFICATION_OUTPUT separately for each artifact.

The EPIPE probe uses a hidden test window, closes real output pipes, injects a settings-query failure only in its test adapter, and checks both error preservation and absence of Electron error dialogs. It never loads during ordinary application startup. DOWNLOADHUB_PROBE_MAIN / DOWNLOADHUB_PROBE_SQLITE can select a preserved older ASAR for comparison; DOWNLOADHUB_EXPECT_EPIPE=1 requires reproducing the old failure. Probes seed the actual SQLite schema before launch so no legacy owner settings file is read.

Fresh hotfix artifacts use release/phase05b-hotfix; select them explicitly with DOWNLOADHUB_RELEASE_DIR for package/smoke checks. Smoke results require actual clean app closure and retain logs. Never remove a fixture or close the host's output readers before managed cleanup completes, except in the explicit EPIPE fault probe.
