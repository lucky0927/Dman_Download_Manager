# DownloadHub – Project Status

## 1. Project Overview
- **Application Name**: DownloadHub
- **Description**: High-performance, cross-platform desktop download manager built on Electron 33, React 18, Vite 6, TypeScript 5, Tailwind CSS 3, Zustand 5, and SQLite (`better-sqlite3`).
- **Current Phase**: Phase 04B Completed + GitHub Actions Linux SUID Sandbox & Windows Checksum Fixes Verified Locally
- **Target OS**: Linux (Ubuntu, Debian, Kali) & Windows (10/11)

---

## 2. GitHub Actions Linux SUID Sandbox & Windows Checksum Fixes

### Confirmed CI Root Causes
1. **Issue 1 — Linux Packaged Smoke Test (`exit code 133`)**:
   - On GitHub Actions `ubuntu-24.04`, `apparmor_restrict_unprivileged_userns=1` blocks unprofiled Chromium binaries from initializing unprivileged user namespaces, even when `util-linux`'s `unshare --user true` exits `0` under its own Ubuntu AppArmor profile.
   - Because `.github/workflows/package.yml` previously gated SUID configuration on `! unshare --user true`, `release/linux-unpacked/chrome-sandbox` stayed `mode=0755 uid=1001 gid=1001`, causing Chromium to abort in `setuid_sandbox_host.cc(163)` with `SIGTRAP` (`133`).
2. **Issue 2 — Windows CI (`npm run verify:checksums` failure)**:
   - `scripts/verify-checksums.mjs` checked POSIX execute bits (`(stat.mode & 0o111) === 0`) on `resources/bin/linux/aria2c` regardless of host OS. On `windows-latest`, NTFS/Node.js reports `mode=100666` (no POSIX execute bit), causing `PERMISSION ERROR: linux/aria2c is not executable (mode=100666)` and aborting `package:win`.
   - Audited `scripts/verify-package.mjs` and `electron/services/download/aria2-manager.ts`: `aria2-manager.ts` already skips POSIX execute checks on `win32`; `scripts/verify-package.mjs` checks `linux-unpacked` / `.AppImage` execute bits cleanly when `process.platform !== 'win32'`.

### Changes Applied
- `.github/workflows/package.yml`: In `Verify package contents & run headless smoke test` (after `npm run verify:package` and before `npm run smoke:linux`), unconditionally configure `sudo chown root:root release/linux-unpacked/chrome-sandbox && sudo chmod 4755 release/linux-unpacked/chrome-sandbox`, print `stat -c '%U:%G %a %n' release/linux-unpacked/chrome-sandbox`, and assert `root:4755` strictly within the ephemeral CI runner without disabling Chromium sandboxing.
- `scripts/smoke-test-packaged.mjs`: Removed `SMOKE_NO_SANDBOX`, kept `--no-sandbox` completely disabled, added `ELECTRON_ENABLE_STACK_DUMPING=1`, captured `xvfb-run -e` logs, tracked child `exitCode` and `signal` directly, and clarified diagnostics so `unshare --user` (`util_linux_unshare_probe`) is never reported as proof that unprofiled Chromium can initialize user namespaces when `chrome-sandbox` is not `root:4755`.
- `scripts/verify-checksums.mjs` & `scripts/verify-checksums.d.mts`: Refactored verification into `verifyBundledAssets({ rootDir, platform, logger })`, keeping SHA-256 + size + all 4 GPL license checks mandatory on both OSes while enforcing the POSIX execute-bit check on `linux/aria2c` only when `platform !== 'win32'`.
- `scripts/verify-package.mjs`: Guarded `linux-unpacked/resources/bin/aria2c` and `.AppImage` POSIX `0o111` checks with `process.platform !== 'win32'`.
- `tests/phase04a-packaging.test.ts`: Added real filesystem tests covering Linux execute-bit enforcement (`0o755` pass vs `0o644` rejection), Windows-compatible verification (`win32` passing on `0o644` `linux/aria2c` while hashing all 3 assets), tampered SHA-256 detection on `win32/aria2c.exe` & `linux/aria2c` on both OSes, and missing GPL license detection (`COPYING`, `SOURCE_AVAILABILITY.txt`).

### Verification Results
- **Linux Local Verification** (all executed after final code/test edits, exit code `0`):
  - `npm ci` (`654` packages), `npm run rebuild:electron` (`✔ Rebuild Complete`), `npx tsc --noEmit` (`0` errors), `npm test` (`15` test files / `88` tests passed in `25.04s`), `npm run build` (`dist/index.html`, `dist-electron/main/index.js`, `dist-electron/preload/index.js`), `npm run verify:checksums` (`3` assets + GPL files verified), `CI=true GITHUB_ACTIONS=true npm run package:linux` (`DownloadHub-1.0.0.AppImage` `111.9 MB` + `downloadhub_1.0.0_amd64.deb`), `npm run verify:package`, `stat -c '%U:%G %a %n' release/linux-unpacked/chrome-sandbox` (`ravana:ravana 755` locally because `sudo -n true` prompts for password; `unprivileged_userns_clone=1` allows sandboxed `smoke:linux` locally), and `npm run smoke:linux` (`Smoke 1/2` fresh `[1,2,3,4,5]` + `131072 B` SHA-256 download + `Smoke 2/2` v5 DB preservation).
- **Remote GitHub Actions Status & Remaining Blockers**:
  - **GitHub Linux (`ubuntu-24.04`)**: Fix in `.github/workflows/package.yml` (`root:4755` `chrome-sandbox`) is not yet executed on GitHub Actions until these changes are committed and pushed.
  - **GitHub Windows (`windows-latest`)**: `npm run package:win` and the Windows GitHub Actions workflow are not executed locally on this Linux host and still require pushing to confirm green execution on `windows-latest`.
  - **AppImage on Ubuntu 24.04**: Direct AppImage execution remains subject to Ubuntu 24.04 FUSE (`libfuse2`) / userns AppArmor constraints (whereas `.deb` `postinst` handles SUID `chrome-sandbox`).

### GitHub Actions Cross-Platform Packaging & Test Fixes (Prior Run)
- **Root Causes Diagnosed**:
  1. **Linux Step 8 (`Package Linux AppImage and deb` exit code 1)**: In GitHub Actions, `CI=true` causes `electron-builder` (`PublishManager`) to default to `publish: "onTagOrDraft"`, attempting GitHub Release discovery and aborting with `GitHub Personal Access Token is not set, neither programmatically, nor using env "GH_TOKEN"` when `GH_TOKEN` is unset.
  2. **Windows Step 6 (`npm test` failures on `windows-latest`)**: Two unit tests asserted hardcoded POSIX `/` path separators against functions using Node's `path.join` (`\` on `win32`):
     - `tests/phase04a-packaging.test.ts` (lines 89, 104, 105): hardcoded `'/opt/DownloadHub/resources/icons/tray-icon.png'`, `'/opt/app/dist-electron/preload/index.js'`, and `'/opt/app/dist/index.html'` instead of `path.join(...)`.
     - `tests/phase03c-browser.test.ts` (line 252): hardcoded `'/downloads/report (1).pdf'` against `resolveUniqueFilePath`, which joins via `path.join`, plus only checked one collision case (`report.pdf` -> `report (1).pdf`).
- **Changes Applied**:
  - `package.json`: Added `--publish never` to `build:electron`, `package:linux`, `package:win`, and `package:all` scripts so CI builds generate artifacts without requiring `GH_TOKEN`.
  - `tests/phase04a-packaging.test.ts`: Replaced hardcoded `/` expectations in `resolveTrayIconCandidates` and `resolveElectronEntryPaths` tests with `path.join(...)`.
  - `tests/phase03c-browser.test.ts`: Updated `resolveUniqueFilePath` test to construct paths with `path.join(...)` and verified both first (`report (1).pdf`) and second (`report (2).pdf`) collisions while keeping assertions strict.
- **Verified Local Linux CI Simulation (`CI=true GITHUB_ACTIONS=true`)**:
  - Executed `npm ci && npm run rebuild:electron && npx tsc --noEmit && npm test && npm run build && npm run verify:checksums && CI=true GITHUB_ACTIONS=true npm run package:linux && npm run verify:package && npm run smoke:linux`.
  - Exited with code 0: `better-sqlite3` rebuilt for Electron `33.4.11` (`✔ Rebuild Complete`), `tsc --noEmit` passed, `15` test files / `85` tests passed, `vite build` succeeded (`dist/index.html`, `dist-electron/main/index.js`, `dist-electron/preload/index.js`), checksums verified (`3` assets), AppImage (`DownloadHub-1.0.0.AppImage`, `111.9 MB`) and DEB (`downloadhub_1.0.0_amd64.deb`) built under `CI=true GITHUB_ACTIONS=true`, `verify:package` passed, and both smoke tests passed (`[1,2,3,4,5]` migrations + `131072 B` SHA-256 download + v5 DB preservation).
- **Windows Status**: `windows-latest` cannot be executed locally on this Linux host; the updated `tests/phase04a-packaging.test.ts`, `tests/phase03c-browser.test.ts`, and `package:win --publish never` still require pushing to GitHub Actions to confirm green execution on `windows-latest`.

### GitHub Actions Native SQLite Fix (Prior Run)
- **Root Cause**: `.github/workflows/package.yml` previously ran `npm test` (inside Electron `33.4.11`, ABI `NODE_MODULE_VERSION 130`) immediately after `npm ci` (under Node.js 22, ABI `NODE_MODULE_VERSION 127`) without first running `npm run rebuild:electron`. Additionally, `package.json` `"test"` used POSIX inline env assignment (`ELECTRON_RUN_AS_NODE=1 ./node_modules/.bin/electron ...`), which is incompatible with Windows PowerShell/cmd runners, and `tests/phase02-engine.test.ts` called `db.close()` / `service.stop()` unconditionally in `afterEach` if `DatabaseService` threw during `beforeEach`.
- **Changes Applied**:
  - `.github/workflows/package.yml`: Added `npm run rebuild:electron` (`Rebuild native modules for Electron 33`) right after `npm ci` in BOTH `linux` (`ubuntu-24.04`) and `windows` (`windows-latest`) jobs, and added `build-essential python3` to the `ubuntu-24.04` prerequisite install step.
  - `scripts/run-vitest.mjs` & `package.json`: Added cross-platform Vitest launcher invoking `electron` (`33.4.11`) with `ELECTRON_RUN_AS_NODE=1`, updating `test` and `test:watch` cleanly for Linux and Windows without changing dependencies or `rebuild:electron`.
  - `tests/phase02-engine.test.ts`: Made `afterEach` teardown null-safe (`(db as DatabaseService | undefined)?.close()`, `(service as DownloadService | undefined)?.stop()`, `tmpDir` check) so initialization errors surface directly without masking them with secondary `TypeError` failures.
- **Verified CI Simulation (`npm ci && npm run rebuild:electron && npx tsc --noEmit && npm test && npm run build && npm run package:linux && npm run verify:package && npm run smoke:linux`)**: Exited with code 0 (`better-sqlite3` rebuilt cleanly for Electron `33.4.11`, 15 test files / 85 tests passed, packaging and smoke tests passed). Note: `windows` job on `windows-latest` cannot be executed locally on this Linux host and must run in GitHub Actions.

### Summary of Release Checks & Changes
1. **Windows Packaging Configuration Audit**:
   - Verified `electron-builder.json5` (`win.icon: resources/icons/icon.ico`, `win.extraResources` -> `resources/bin/win32/aria2c.exe`, `asarUnpack: ["**/node_modules/better-sqlite3/**"]`, `nsis` non-oneClick x64 installer with `deleteAppDataOnUninstall: false`), `.github/workflows/package.yml` (`windows-latest` job running `verify:checksums`, `tsc --noEmit`, `npm test`, `npm run package:win`, `npm run verify:package`), and `resources/bin/win32/aria2c.exe` (SHA-256 `be2099c214f63a3cb4954b09a0becd6e2e34660b886d4c898d260febfe9d70c2`).
   - Enhanced `scripts/verify-package.mjs` so Windows CI builds verify that a non-empty NSIS `.exe` installer (>10 MB) was produced in `release/` alongside `win-unpacked` contents.
   - **Not Executed Locally**: `gh` (GitHub CLI) and `wine` are not installed on this Kali Linux host, so neither `package:win` nor `.github/workflows/package.yml` (`windows-latest`) nor Windows install/runtime/tray/uninstall checks ran locally.
2. **Linux Desktop Verification (Kali GNOME `DISPLAY=:0`, `WAYLAND_DISPLAY=wayland-0`)**:
   - Verified `.deb` (`release/downloadhub_1.0.0_amd64.deb`) extraction via `dpkg-deb -x` to an isolated temp root, confirming all 8 critical paths (`opt/DownloadHub/downloadhub`, `chrome-sandbox`, `resources/bin/aria2c`, `libaria2.so.0`, unpacked `better_sqlite3.node`, `downloadhub.desktop`, `downloadhub.png`, GPL `COPYING`) and inspected `postinst`/`postrm` maintainer scripts (`update-alternatives`, conditional SUID `chrome-sandbox` check via `unshare --user true`). System-wide `sudo dpkg -i` was not executed to avoid modifying host system packages.
   - Tested real `release/DownloadHub-1.0.0.AppImage` launch on `DISPLAY=:0` with Chromium sandbox enabled (no `--no-sandbox`):
     - Direct AppImage execution failed immediately on this Kali host with `dlopen(): error loading libfuse.so.2` (Kali/Ubuntu 24.04 ship `libfuse3` without `libfuse2`).
     - Re-testing with `APPIMAGE_EXTRACT_AND_RUN=1` launched `DownloadHub-1.0.0.AppImage` on `DISPLAY=:0` with Chromium sandbox enabled, started bundled `aria2c`, applied SQLite migrations `[1..5]`, completed a local HTTP download (`65,536 B`, SHA-256 verified), and exited cleanly.
   - Confirmed GNOME extension `ubuntu-appindicators@ubuntu.com` is present on the host; interactive visual clicks (browser UI rendering, minimize-to-tray click, UI-driven scheduler timer tick) remain manual desktop QA items.
3. **Final Application Branding Asset Specification**:
   - Created `resources/icons/BRANDING_SPEC.md` defining exact DownloadHub palette (`#0B1326`, `#111C32`, `#16243A`, `#1F2E4A`, `#63A4FF`, `#8AD7A5`), silhouette geometry, and exact icon file specifications (`icon.png` `512x512`, `hicolor/{16x16..512x512}.png`, multi-frame `icon.ico`, `tray-icon.png` `32x32`, `tray-icon@2x.png` `64x64`).
   - Preserved existing temporary generated icons (`resources/icons/*`) intact pending final graphic designer artwork.

---

## 2A. Phase 04 Audit, Security Hardening & Polish

### Bugs & Security Risks Discovered and Fixed
1. **Content Security Policy Hardening (`index.html`)**: Removed `'unsafe-inline'` from `script-src` and added `connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';` so no inline JavaScript can execute inside the production renderer bundle.
2. **Main Window Navigation & Permission Lock-Down (`electron/main/index.ts`)**: Added `will-navigate` guard on `mainWindow.webContents` blocking external/non-app origins, plus `setPermissionRequestHandler` / `setPermissionCheckHandler` default denial on the privileged application session.
3. **IPC Origin & Path Traversal Hardening (`electron/main/ipc-handlers.ts`)**: Added `assertTrustedIpcSender` / `isTrustedIpcSenderUrl` validation at the `ipcMain.handle` boundary (permitting `file://` app origin and localhost dev server only), enforced `path.isAbsolute()` on `downloads:openFile` and `downloads:revealInFolder`, and clamped `browser:history:list` query limits cleanly (`1–1000`).
4. **Linux `aria2c` Startup Fallback (`electron/services/download/aria2-manager.ts`)**: Added null-byte validation on custom binary paths and automatic fallback from bundled Linux `aria2c` to system/PATH `aria2c` if startup fails due to host shared-library mismatch.
5. **Formatting Edge-Case Guard (`src/utils/format.ts`)**: Guarded `formatBytes` against `NaN`, `Infinity`, negative values, and `< 1` values so invalid byte counts never display `"NaN undefined"`.
6. **UI/UX Consistency & Real Search Integration**:
   - `src/pages/Search/index.tsx`: Replaced the inactive Search button with live filtering across local SQLite downloads, bookmarks, and history plus direct launch into DownloadHub's isolated Built-in Browser and curated open repositories (`Internet Archive`, `GitHub Repositories`, `Wikimedia Commons`, `Project Gutenberg`).
   - `src/pages/Account/index.tsx`: Removed redundant `localStorage` primary reads in favor of SQLite `getProfile`/`saveProfile`, added empty display-name validation and error feedback, fixed card typography classes, and refreshed store counters after `clearHistory()`.
   - `src/pages/Help/index.tsx`: Corrected default queue concurrency text (`3 simultaneous tasks`) and documented Scheduler, Tray Minimization, Bandwidth Profiles, and Per-Download Speed Limits.
   - `src/pages/Games/index.tsx`, `src/pages/Software/index.tsx`, & `src/pages/SupportedSites/index.tsx`: Added empty-filter states with `Clear Filters`, updated outdated status text, and added `In Browser` launch buttons routed through DownloadHub's isolated browser + download interceptor.
   - `src/components/AboutModal.tsx`, `src/pages/Scheduler/index.tsx`, & `src/pages/Library/index.tsx`: Added `Escape`-key keyboard dismissal across modals and updated `AboutModal` version copy.
- **New Test File Created**: `tests/phase04-audit.test.tsx` (6 tests verifying `formatBytes`, strict CSP, IPC sender origin & relative-path guards, `SearchPage`, `AccountPage`, `HelpPage`, `GamesPage`, and `AboutModal`).

---

## 2A. Phase 04A Packaging Architecture & Infrastructure

### New Files Created
- `electron/services/runtime-paths.ts` – Audited cross-platform path resolution helpers (`resolveUserDataPaths`, `resolveBundledAria2Candidates`, `resolveTrayIconCandidates`, `resolveAppWindowIconPath`, `resolveElectronEntryPaths`, `extractInitialDownloadArgs`) keeping SQLite inside `app.getPath('userData')` (respecting `--user-data-dir` and `DOWNLOADHUB_USER_DATA_DIR`, with one-time copy of legacy `~/.downloadhub/downloadhub.db` only when not overridden), never inside install dirs or `app.asar`.
- `resources/bin/linux/aria2c` & `resources/bin/linux/libaria2.so.0` – Verified Debian/Kali `aria2` `1.37.0` (`1.37.0+debian-4+b1`, `amd64`) binary (`0755`) and shared library bundled for Linux packages (`extraResources`).
- `resources/bin/win32/aria2c.exe` – Official upstream `aria2-1.37.0-win-64bit-build1.zip` binary bundled for Windows NSIS (`extraResources`).
- `resources/bin/README.md`, `resources/bin/checksums.json`, & `resources/bin/SHA256SUMS.txt` – Provenance, version (`1.37.0`), source URLs, and exact SHA-256 checksums for all bundled binaries:
  - `linux/aria2c`: `23b37a4e55cceab98e1b1576d5739d4f0aa36f38e3fd000140ba2e67680a79c1` (14,512 bytes)
  - `linux/libaria2.so.0`: `bbb35cf22d041504d82dfbd786c08c910f410925642923f13006e0ef38ec44d2` (4,229,504 bytes)
  - `win32/aria2c.exe`: `be2099c214f63a3cb4954b09a0becd6e2e34660b886d4c898d260febfe9d70c2` (5,649,408 bytes)
- `resources/licenses/aria2/` – Bundled GNU GPL v2 (`COPYING`), `LICENSE.OpenSSL`, `AUTHORS`, and `SOURCE_AVAILABILITY.txt` included in `extraResources/licenses`.
- `resources/icons/icon.png`, `resources/icons/hicolor/{16x16..512x512}.png`, & `resources/icons/icon.ico` – Multi-resolution temporary generated DownloadHub branding icons for Linux desktop themes and Windows installer/window icons (needs final designer artwork).
- `scripts/verify-checksums.mjs` – Pre-packaging SHA-256, executable bit, and GPL license verification script (`npm run verify:checksums`), failing the build on any mismatch.
- `scripts/verify-package.mjs` – Post-packaging verification script (`npm run verify:package`) inspecting `release/linux-unpacked` / `win-unpacked`, `.deb` (`dpkg-deb -I` / `-c` + `.desktop` entry check), `AppImage`, unpacked `better_sqlite3.node`, `chrome-sandbox`, bundled `aria2c` checksums, icons, and licenses.
- `scripts/smoke-test-packaged.mjs` – Automated headless packaged Linux binary smoke test (`npm run smoke:linux`) running under `xvfb-run` with Chromium OS sandbox enabled (`--disable-gpu`), testing fresh-install migrations `[1..5]` + local HTTP download via bundled `aria2c` RPC + SHA-256 verification + clean `SIGTERM` WAL shutdown, plus existing v5 DB preservation test.
- `.github/workflows/package.yml` – GitHub Actions CI workflow building & verifying both Linux (`ubuntu-24.04`: AppImage + `.deb` + smoke test) and Windows (`windows-latest`: NSIS x64 `.exe`).
- `tests/phase04a-packaging.test.ts` – Unit tests covering packaged vs dev `aria2c` paths, `userData` DB resolution & legacy copy, tray/window icon resolution, preload/renderer entry paths, CLI URL arguments, and checksum manifest validation.

### Existing Files Modified (Phase 04A)
- `electron-builder.json5` – Added `appId`, `executableName`, `asar: true`, `asarUnpack: ["**/node_modules/better-sqlite3/**"]`, shared `extraResources` (`icons`, `licenses`), platform-specific `linux.extraResources` / `win.extraResources` (`bin`), `icon.ico` + NSIS installer options, Linux `hicolor` icons, `.desktop` metadata (`Name`, `Categories=Network;FileTransfer;`, `StartupWMClass=downloadhub`), maintainer/description, and `.deb` dependencies including `aria2`.
- `package.json` – Added `author`, `license`, `verify:checksums`, `verify:package`, `smoke:linux`, `package:linux`, `package:win`, and `package:all` scripts.
- `electron/main/index.ts` – Removed silent unconditional `--no-sandbox` on Linux (now opt-in only via explicit `--no-sandbox` CLI flag or `DOWNLOADHUB_DISABLE_SANDBOX=1` while preserving `BrowserWindow` `sandbox: true` + `contextIsolation: true`); switched `userData`/SQLite DB resolution to `resolveUserDataPaths`; added `icon` option on `BrowserWindow`; added `SIGTERM`/`SIGINT` graceful `app.quit()` shutdown for SQLite WAL checkpointing; added CLI/second-instance `--add-url` / `--download-dir` support.
- `electron/services/download/aria2-manager.ts` & `electron/services/tray/tray-manager.ts` – Switched bundled binary & tray icon lookup to `runtime-paths.ts` helpers, and prepended bundled binary directory to Linux `LD_LIBRARY_PATH` so bundled `libaria2.so.0` resolves cleanly.

### Sandbox Tradeoff Note (Linux AppImage & `.deb`)
- DownloadHub does **not** silently disable the Chromium OS sandbox (`--no-sandbox`) on Linux. `.deb` installs configure Chromium's SUID `chrome-sandbox` via `electron-builder`'s post-install script, and `release/linux-unpacked/downloadhub` launched cleanly during `smoke:linux` with unprivileged user namespaces on the Linux 7.2 host kernel. Users on locked-down kernels/containers where userns is disabled without root SUID can opt in via `--no-sandbox` or `DOWNLOADHUB_DISABLE_SANDBOX=1`, recognizing that `--no-sandbox` weakens Chromium OS-level renderer process isolation.

---

## 2A. Phase 03D Architecture & Implemented Features

### New Files Created
- `resources/icons/tray-icon.png` & `resources/icons/tray-icon@2x.png` – Cross-platform tray icon assets bundled into packaged resources via `electron-builder.json5` (`extraResources`).
- `electron/services/tray/tray-manager.ts` – Native Electron `Tray` lifecycle manager (`TrayManager`) with dynamic active-count/speed tooltips, full context menu (`Open DownloadHub`, `Show / Hide Window`, `Pause All Downloads`, `Resume All Downloads`, `Open Downloads`, `Open Settings`, `Quit DownloadHub`), minimize-to-tray close handling with one-time notice (`closeToTrayConfirmed`), single-instance / tray-click window restoration, safe quit cleanup, and graceful fallback when desktop tray integration is unavailable.
- `electron/services/scheduler/download-scheduler.ts` – Persistent main-process `DownloadSchedulerService` managing scheduled HTTP/HTTPS/FTP and Magnet downloads, startup recovery for interrupted `starting` rows (`recoverInterruptedSchedules`), atomic SQLite dispatch claim (`claimDueSchedules`) preventing duplicate starts across concurrent ticks/restarts, lifecycle completion/failure tracking with desktop notifications, edit/cancel guards, and clean interval shutdown.
- `electron/services/bandwidth/bandwidth-service.ts` – Main-process `BandwidthService` managing built-in presets (`Unlimited`, `High Speed`, `Normal`, `Limited`) and custom profiles, preventing deletion of active or built-in profiles, persisting `activeBandwidthProfileId` + `maxDownloadSpeedKbps` + `maxUploadSpeedKbps`, and applying live global limits via `aria2.changeGlobalOption`.
- `src/store/useSchedulerStore.ts` & `src/store/useBandwidthStore.ts` – Reactive Zustand stores synced with main-process scheduler, bandwidth profile snapshots, and tray status events.
- `src/pages/Scheduler/index.tsx` – Scheduled Downloads page with URL/magnet validation, destination picker, date/time selector, per-task dl/ul speed caps, live countdown timer (`Starts in ...`), edit modal, cancel action, empty state, and powered-off PC disclosure banner.
- `tests/phase03d-tray-bandwidth.test.ts`, `tests/phase03d-scheduler.test.ts`, & `tests/phase03d-ui.test.tsx` – Unit, integration, IPC validation, restart persistence, and React UI tests for System Tray, Bandwidth Profiles, Per-Download Speed Limits, and Download Scheduler.

### Existing Files Modified (Phase 03D)
- `electron-builder.json5` – Added `extraResources` bundling `resources/icons` to `icons`.
- `electron/types/ipc.ts` & `src/types/index.ts` – Added `'scheduler'` `NavSection`, `maxUploadSpeedKbps`/`activeBandwidthProfileId`/`closeToTrayConfirmed` settings fields, `ScheduledDownloadRecord`, `CreateScheduleInput`, `UpdateScheduleInput`, `BandwidthProfile`, `BandwidthStateSnapshot`, `UpdateDownloadLimitsInput`, `TrayStatusInfo`, and Phase 03D `ElectronAPI` channels.
- `electron/services/database.ts` – Added non-destructive SQLite Migration v5 (`scheduler_and_bandwidth_profiles`) creating `scheduled_downloads` and `bandwidth_profiles` (seeding `unlimited`, `high-speed`, `normal`, `limited`), atomic `claimDueSchedules`, `recoverInterruptedSchedules`, and full schedule + bandwidth profile repository methods.
- `electron/services/download/aria2-manager.ts`, `download-types.ts`, & `download-service.ts` – Added startup `--max-overall-upload-limit` support, shared `applyGlobalBandwidthLimits` (`max-overall-download-limit` & `max-overall-upload-limit`), and `updateDownloadLimits` applying live per-download limits (`max-download-limit`, `max-upload-limit`, HTTP connections) via `aria2.changeOption`.
- `electron/main/ipc-handlers.ts`, `electron/preload/index.ts`, & `electron/main/index.ts` – Added validated IPC channels (`downloads:updateLimits`, `scheduler:list/create/update/cancel`, `bandwidth:list/create/update/delete/activate`, `tray:getStatus`), preload event subscriptions (`onSchedulesUpdated`, `onBandwidthUpdated`, `onNavigateSection`), window close-to-tray + `second-instance` restore, and clean shutdown teardown of `schedulerService` & `trayManager`.
- `src/app/App.tsx`, `src/components/layout/Sidebar.tsx`, `Layout.tsx`, & `StatusBar.tsx` – Added `Scheduled` sidebar nav item, tray-navigation listener, scheduler/bandwidth store subscriptions, and quick bandwidth profile selector in `StatusBar`.
- `src/pages/Settings/index.tsx`, `src/pages/Library/index.tsx`, & `src/pages/NewDownload/index.tsx` – Added **Bandwidth & Speed** Settings tab (active profile, current limits, custom profile CRUD + activation), enhanced **Advanced & Tray** tab (`Minimize to system tray on window close` + live tray status), per-download **Speed Limits** modal on `LibraryPage`, and `Schedule for Later` quick navigation from `NewDownloadPage`.
- `tests/setup.ts`, `tests/phase02-engine.test.ts`, & `tests/phase03c-browser.test.ts` – Added Phase 03D `window.electronAPI` test mocks and updated applied migrations check (`[1, 2, 3, 4, 5]`).

### Database Migration (v5)
- `scheduler_and_bandwidth_profiles`: Added `scheduled_downloads` (`id`, `name`, `source_type`, `url`, `filename`, `destination`, `category_id`, `max_connections`, `max_speed_limit_kbps`, `max_upload_limit_kbps`, `max_retries`, `scheduled_at`, `status`, `download_id`, `error_message`, `created_at`, `updated_at`) with index `idx_scheduled_downloads_status_time`, and `bandwidth_profiles` (`id`, `name` UNIQUE, `is_builtin`, `max_download_kbps`, `max_upload_kbps`, `max_connections`, `created_at`, `updated_at`) seeded with 4 built-in profiles (`unlimited`, `high-speed`, `normal`, `limited`).

---

## 2A. Phase 03C Architecture & Implemented Features

### New Files Created
- `electron/services/browser/browser-utils.ts` – URL normalization (`http:`/`https:`, bare domain to `https://`, `localhost`/`127.0.0.1` to `http://`), search query routing (DuckDuckGo, Brave Search, Google), protocol security guards (blocking `javascript:`, `file:`, `data:`, `vbscript:`, `about:`, `blob:`, `ftp:` page navigation), download filename sanitization, and unique collision-safe file path generation.
- `electron/services/browser/browser-manager.ts` – Main-process multi-tab `WebContentsView` lifecycle manager (`persist:downloadhub-browser` isolated session, `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, no remote preload), session permission denial (`setPermissionRequestHandler` / `setPermissionCheckHandler`), safe `setWindowOpenHandler` popup-to-tab handling, `will-navigate` guards, `did-fail-load` and `render-process-gone` crash recovery, resize/visibility synchronization, and `will-download` interception routing HTTP/HTTPS/FTP and `magnet:` downloads to `DownloadService` (and safely saving `blob:`/`data:` payloads).
- `src/store/useBrowserStore.ts` – Reactive Zustand browser store synchronized with main-process `BrowserManager`, SQLite bookmarks/history, overlay drawers, and download interception notices.
- `tests/phase03c-browser.test.ts` – Unit & backend tests for URL/search normalization, protocol blocking, SQLite bookmarks/history persistence across reopen, `BrowserManager` tab lifecycle/bounds/visibility/final-tab reset, crash & error recovery, security handlers, download interception + duplicate prevention, and IPC validators.
- `tests/phase03c-browser-ui.test.tsx` – React Testing Library tests for `BrowserPage` toolbar/tabs/Start Page, bookmarks & history drawers, visibility hiding on `AboutModal`/overlays, error/crash recovery UI, and `SettingsPage` browser settings persistence.

### Existing Files Modified (Phase 03C)
- `electron/types/ipc.ts` & `src/types/index.ts` – Added `BrowserSearchEngine`, `BrowserBounds`, `BrowserTabState`, `BrowserStateSnapshot`, `BrowserBookmark`, `BrowserHistoryEntry`, `BrowserDownloadNotice`, `browserHomePage`/`browserSearchEngine` on `AppSettings`, and Phase 03C `ElectronAPI` methods.
- `electron/services/database.ts` – Added non-destructive SQLite Migration v4 (`browser_bookmarks_and_history`) with `browser_bookmarks` and `browser_history` tables/indexes plus bookmark and history repository methods (`listBookmarks`, `addBookmark`, `removeBookmark`, `listHistory`, `recordHistoryVisit`, `updateHistoryMetadata`, `clearBrowserHistory`).
- `electron/main/ipc-handlers.ts`, `electron/main/index.ts`, & `electron/preload/index.ts` – Instantiated `BrowserManager` in Electron main process, wired `browser:*` validated IPC channels (`getState`, `createTab`, `switchTab`, `closeTab`, `navigate`, `goBack`, `goForward`, `reload`, `stop`, `setBounds`, `setVisible`, `bookmarks:list/add/remove`, `history:list/clear`), extended `validateSettingsPatch`, and added `browserManager.destroyAll()` on quit.
- `src/pages/Browser/index.tsx` – Replaced stub view with full multi-tab browser UI, Start Page with search & saved bookmarks, Back/Forward/Reload/Stop/Home controls, bookmark star toggle, Bookmarks & History drawers, download interception banner, Error/Crash recovery UI, and `ResizeObserver` + visibility sync with `activeSection`, `isAboutModalOpen`, and overlays.
- `src/pages/Settings/index.tsx` – Connected Built-in Browser tab (`browserHomePage` and `browserSearchEngine`) to SQLite settings persistence.
- `tests/setup.ts` & `tests/phase02-engine.test.ts` – Added Phase 03C browser mock methods on `window.electronAPI` and updated applied migration assertions (`[1, 2, 3, 4]`).

### Database Migration (v4)
- `browser_bookmarks_and_history`: Added `browser_bookmarks` (`id`, `url` unique, `title`, `favicon`, `created_at`, `updated_at`) and `browser_history` (`id`, `url` unique, `title`, `favicon`, `visit_count`, `visited_at`) with `idx_browser_bookmarks_updated_at` and `idx_browser_history_visited_at`. Existing Phase 01–03B tables and records are untouched.

---

## 2B. Phase 03B Architecture & Implemented Features

### New Files Created
- `electron/services/download/torrent-utils.ts` – Bencode decoder/encoder, `.torrent` buffer validator (single & multi-file, SHA-1 `infoHash` computation, tracker & private flag extraction), and `magnet:` URI parser/validator (hex & base32 `btih`, `btmh`, `dn`, `tr`, `xl`).
- `src/pages/Torrents/TorrentConfirmModal.tsx` – Confirmation dialog showing torrent metadata (`name`, `infoHash`, `totalSizeBytes`, trackers, private flag), multi-file selection checkboxes, destination picker, bandwidth/seeding limits, and Start Immediately vs Add to Queue controls.
- `tests/phase03b-torrent.test.ts` – Unit & integration tests for magnet/torrent parsing, RPC validation, magnet `followedBy` metadata handoff, `.torrent` file selection, duplicate prevention, pause/resume/cancel/remove, queue concurrency, restart recovery, IPC authorization, and real `aria2c` daemon submission with a local `.torrent` fixture.
- `tests/phase03b-torrent-ui.test.tsx` – UI tests for `TorrentsPage` magnet preview & validation, `.torrent` file dialog & multi-file selection, live metrics, pause/resume, and files/peers inspection.

### Existing Files Modified
- `electron/types/ipc.ts` & `src/types/index.ts` – Added `DownloadSourceType`, `TorrentFileItem`, `TorrentPeerInfo`, `TorrentPreviewMetadata`, `CreateTorrentInput`, `UpdateTorrentOptionsInput`, `TorrentDetails`, torrent fields on `DownloadRecord`, and torrent IPC methods on `ElectronAPI`.
- `electron/services/download/download-types.ts` – Added BitTorrent fields to `Aria2TaskStatus` (`followedBy`, `infoHash`, `numSeeders`, `seeder`, `connections`, `bittorrent`), `Aria2PeerInfo`, `Aria2ServerGroup`, and RPC client interface extensions.
- `electron/services/download/aria2-rpc-client.ts` – Added allowlisted & validated RPC methods: `aria2.addTorrent`, `aria2.getFiles`, `aria2.getPeers`, `aria2.getServers`, `aria2.changeOption`, `magnet:` URI support in `validateUris`, base64 validation in `validateTorrentBase64`, and BitTorrent status keys in `DEFAULT_STATUS_KEYS`.
- `electron/services/download/aria2-manager.ts` – Enabled BitTorrent/DHT defaults (`--enable-dht=true`, `--follow-torrent=true`, `--seed-time=0`, `--seed-ratio=0.0`, `--bt-max-peers=55`), `isBitTorrentSupported()`, and ephemeral port selection in test runs.
- `electron/services/database.ts` – Added non-destructive SQLite Migration v3 (`torrent_support_schema`) extending `downloads` with `source_type`, `info_hash`, `torrent_data`, `selected_files`, `peers_count`, `seeders_count`, `is_seeding`, `max_upload_limit_kbps`, `seed_ratio`, `seed_time_minutes`, indexes, and `findDuplicateActiveTorrent`.
- `electron/services/download/download-monitor.ts` – Added magnet `followedBy` metadata-to-swarm GID handoff, torrent title/multi-file path detection, live `peersCount`, `seedersCount`, `uploadSpeed`, and `isSeeding` tracking.
- `electron/services/download/download-service.ts` – Added `previewMagnetUri`, `previewTorrentFilePath` (with short-lived opaque `torrentToken`), `addTorrentDownload`, `getTorrentDetails`, `updateTorrentOptions`, and torrent-aware `dispatchToAria2` (supporting restart recovery via persisted `torrentData`).
- `electron/main/ipc-handlers.ts`, `electron/main/index.ts`, & `electron/preload/index.ts` – Added native `.torrent` file picker (`dialog.showOpenDialog`), payload validators (`validateCreateTorrentInput`, `validateUpdateTorrentOptionsInput`), and IPC channels `torrent:previewMagnet`, `torrent:openFileDialog`, `torrent:add`, `torrent:getDetails`, `torrent:updateOptions`.
- `src/store/useDownloadsStore.ts` – Added `torrentDownloads` partition and `previewMagnetUri`, `openTorrentFileDialog`, `addTorrentDownload`, `getTorrentDetails`, `updateTorrentOptions` actions.
- `src/pages/Torrents/index.tsx` – Connected UI to real SQLite/aria2 torrent tasks with magnet input, Open `.torrent` File button, confirmation modal, progress/speed/upload/peers/seeding/ETA display, pause/resume/cancel/retry/remove, inline live option editing (`aria2.changeOption`), and expandable files & peers inspector.
- `tests/setup.ts` & `tests/phase02-engine.test.ts` – Added torrent mock APIs and updated migration expectation (`[1, 2, 3]`).

### Phase 03B Magnet Metadata Fetching Investigation & Fix
- **Root Causes & Network Evidence Identified**:
  1. **Default `6881-6999` BitTorrent/DHT Listen Ports & Transport Config (`aria2-manager.ts`, `download-service.ts`)**: `aria2c 1.37.0` previously bound its shared DHT/UDP tracker socket to default ports `6881-6999` (observed bound on UDP `6905`). On the active campus network (`kln.ac.lk`, `172.19.51.9`), UDP tracker announces from `6895` (`6881-6999`) timed out (`UDPT resend CONNECT`), whereas high ports (`49152`, `51413-52413`) succeeded immediately (`16`-byte UDP tracker replies and `40-44` peer connections on `ubuntu-24.04.5.1` and `archlinux-2026.12.01`). `aria2c` also previously defaulted to `--bt-min-crypto-level=plain` (plaintext BT handshakes triggered `ECONNRESET` on 11/11 connected peers) and lacked `--dht-entry-point`, `--bt-enable-lpd=true`, and `--enable-peer-exchange=true`.
  2. **Metadata Pseudo-File & `bittorrent` Presence Bugs (`download-monitor.ts`, `download-service.ts`, `Torrents/index.tsx`)**: Raw `aria2.tellStatus` responses during magnet metadata fetching include `files[0].path = "[METADATA]<name>"`, `totalLength = <metadata_bytes>`, and `"bittorrent": {"announceList": []}` (without `.info`). `DownloadMonitor.syncOnce()` previously overwrote SQLite `file_name`, `file_path`, and `total_length` with `[METADATA]` and metadata byte size, treated any truthy `status.bittorrent` object as resolved torrent info if `files` was empty, did not guard `[METADATA]` tasks from premature `complete` without `followedBy`, and only updated partial fields on the `followedBy` transition tick.
  3. **Host Network P2P Restrictions Observed**: On the `kln.ac.lk` host network, UDP DHT bootstrap ports (`6881`, `25401`) timed out, and external P2P metadata/piece exchanges stalled at `0` downloaded P2P bytes (`ut_metadata request timeout` / `Connection reset by peer` even on `archlinux-2026.12.01` magnet and P2P-only `.torrent` with connected seeders), whereas `archlinux-2026.12.01-x86_64.iso.torrent` downloaded `6,406,144` bytes at `2.64 MB/s` via its bundled HTTPS webseeds and controlled local BEP-10 (`ut_metadata`) magnet downloads completed end-to-end.
- **Fixes Implemented**:
  - Updated `electron/services/download/aria2-manager.ts` and `electron/services/download/download-service.ts` to bind `--listen-port=51413-52413` and `--dht-listen-port=51413-52413` (avoiding filtered `6881-6999` ports), prefer encrypted MSE (`--bt-min-crypto-level=arc4`, `--bt-require-crypto=false`), enable LPD & PEX, set `--dht-entry-point=router.bittorrent.com:6881`, clean `[METADATA]` prefixes on restart/retry, and expose `getTorrentDiagnostics()`.
  - Updated `electron/services/download/download-monitor.ts` (`isAria2MetadataTask`) to verify `Boolean(status.bittorrent?.info?.name)` (ignoring empty `announceList`-only `status.bittorrent`), preserve clean decoded display names/paths and content `totalLength = 0` until payload metadata completes, locate child GIDs via `followedBy` or `following`/`infoHash` fallback, populate all payload fields immediately on handoff, guard premature metadata completion, and emit throttled structured diagnostics (`[TorrentDiag]`, zero secrets).
  - Updated `src/pages/Torrents/index.tsx` to strip legacy `[METADATA]` display prefixes and show live metadata progress (`"Fetching metadata (discovering peers)..."` vs `"Fetching metadata (N peers connected)..."`) until `totalLength > 0` transitions to `"Downloading"`.

### Database Migration (v3)
- `torrent_support_schema`: Non-destructive `ALTER TABLE downloads ADD COLUMN ...` for `source_type`, `info_hash`, `torrent_data`, `selected_files`, `peers_count`, `seeders_count`, `is_seeding`, `max_upload_limit_kbps`, `seed_ratio`, `seed_time_minutes`, plus `idx_downloads_source_type` and `idx_downloads_info_hash`. Existing HTTP/HTTPS downloads and history are fully preserved.

---

## 3. Verification & Test Results
- **TypeScript (`npx tsc --noEmit`)**: Passing with zero errors.
- **Bundled Binary Checksums (`npm run verify:checksums`)**: Passing (all 3 bundled `aria2` assets + 4 GPL license files verified).
- **Automated Vitest Suite (`npm test`)**: 15 test files, 85 tests passing:
  - `tests/phase04-audit.test.tsx`: 6 passed (CSP check, IPC sender origin & path checks, history limit clamp, `formatBytes` edge guards, `SearchPage`, `AccountPage`, `HelpPage`, `GamesPage`, `AboutModal`).
  - `tests/phase04a-packaging.test.ts`: 4 passed (`runtime-paths` packaged vs dev resolution, `userData` DB resolution, icons/entry paths, checksum manifest).
  - `tests/phase03d-tray-bandwidth.test.ts`: 4 passed (`TrayManager` menu/tooltip/close-to-tray/restore/quit & unsupported tray fallback; `BandwidthService` built-in/custom profiles, active delete guard, global `aria2.changeGlobalOption`, per-download `aria2.changeOption`, SQLite restart persistence, IPC validation).
  - `tests/phase03d-scheduler.test.ts`: 3 passed (HTTP & Magnet scheduling, date/protocol validation, edit/cancel guards, concurrent atomic dispatch prevention, completion/failure notifications, startup recovery across DB reopen, IPC validation).
  - `tests/phase03d-ui.test.tsx`: 3 passed (`SchedulerPage` create/countdown/edit/cancel, `SettingsPage` Bandwidth tab CRUD & Minimize to Tray toggle, `LibraryPage` per-download speed limits dialog).
  - `tests/phase03c-browser.test.ts`: 8 passed.
  - `tests/phase03c-browser-ui.test.tsx`: 4 passed.
  - `tests/phase03b-torrent.test.ts`: 10 passed.
  - `tests/phase03b-torrent-ui.test.tsx`: 4 passed.
  - `tests/phase03a-library.test.tsx`: 9 passed.
  - `tests/phase03a-backend.test.ts`: 3 passed.
  - `tests/phase02-engine.test.ts`: 11 passed.
  - `tests/phase02-ipc-store.test.ts`: 4 passed.
  - `tests/App.test.tsx`: 8 passed.
  - `tests/phase02-integration.test.ts`: 4 passed (live HTTP + `aria2c` regression tests).
- **Vite & Electron Production Build (`npm run build`)**: Passing (`dist/`, `dist-electron/main/index.js`, `dist-electron/preload/index.js`).
- **Linux Packaging (`npm run package:linux`)**: Passing (`release/DownloadHub-1.0.0.AppImage` 111.9 MB, `release/downloadhub_1.0.0_amd64.deb`, `release/linux-unpacked/`).
- **Package Asset Verification (`npm run verify:package`)**: Passing (unpacked `aria2c` executable + SHA-256 match, `libaria2.so.0`, unpacked `better_sqlite3.node`, `chrome-sandbox`, icons, GPL license files, `.deb` dependencies & `.desktop` entry, `AppImage`).
- **Packaged Linux Smoke Test (`npm run smoke:linux`)**: Passing under `xvfb-run` with sandbox enabled:
  - Fresh `userData`: migrations `[1,2,3,4,5]` applied, bundled `aria2c` RPC started, local 131,072-byte HTTP payload downloaded and SHA-256 verified, clean exit.
  - Upgrade preservation: existing v5 `downloads` and `scheduled_downloads` records preserved cleanly on relaunch.

- **Live Desktop AppImage & DEB Inspection (`DISPLAY=:0`)**:
  - `.deb` clean extraction (`dpkg-deb -x`): 8/8 critical binary, `.desktop`, icon, native addon, and GPL paths present; `postinst`/`postrm` verified.
  - `DownloadHub-1.0.0.AppImage` direct run: exited with code 1 (`dlopen(): error loading libfuse.so.2` because host lacks `libfuse2`).
  - `DownloadHub-1.0.0.AppImage` (`APPIMAGE_EXTRACT_AND_RUN=1`) on `DISPLAY=:0` with sandbox enabled: launched, started bundled `aria2c`, applied migrations, completed 65,536-byte HTTP download (SHA-256 verified), clean exit.

---

## 4. Known Limitations & Release Blockers
- **Release Blocker 1 — Windows Packaging & Runtime Verification Pending (`windows-latest` CI / Windows 10/11)**: `gh` CLI and `wine` are unavailable on this host, so Windows NSIS `.exe` generation (`package:win`), `better-sqlite3` Windows ABI compatibility, and actual Windows startup, SQLite, downloads, tray, and install/uninstall checks have **not** yet been verified.
- **Release Blocker 2 — Final Designer Branding Artwork Pending**: Existing icons in `resources/icons/` (`icon.png`, `icon.ico`, `hicolor/*.png`, `tray-icon*.png`) are temporary programmatically generated assets; replace per `resources/icons/BRANDING_SPEC.md` before public release.
- **Release Blocker 3 — Interactive Desktop & AppImage `libfuse2` UX**: Direct FUSE launch of `DownloadHub-1.0.0.AppImage` on Kali/Ubuntu 24.04 requires `libfuse2` (`sudo apt install libfuse2t64`) or `--appimage-extract-and-run` (whereas `.deb` installs need no FUSE); manual interactive GUI QA for embedded browser rendering, `.deb` install/uninstall, and GNOME/Windows tray click/minimize-to-tray behavior is still required.
- **Linux `aria2c` Shared-Library Coupling**: `resources/bin/linux/aria2c` (sourced from Debian/Kali `1.37.0+debian-4+b1`) depends on distro shared libraries beyond `libaria2.so.0` (e.g., `libxml2.so.16`, `libgnutls.so.30`, `libcares.so.2`). `.deb` declares `aria2` in `Depends`, whereas running the AppImage on older distros falls back to host `aria2c` automatically if the bundled binary cannot start.
- Scheduled downloads start automatically while DownloadHub is running or minimized to the system tray; they cannot wake a powered-off machine, and missed schedules automatically recover on next launch.
- Multi-file selection in the initial confirmation modal applies to `.torrent` files (where file lists are known upfront); magnet links resolve their file lists only after peer metadata exchange (`followedBy`).
- Real-network BitTorrent connectivity on restricted/campus firewalls (verified on `kln.ac.lk`, where UDP DHT `:6881`/`:25401` and external P2P metadata/piece exchanges stall at `0` bytes even with connected seeders) can prevent external public magnet torrents from completing metadata exchange or P2P downloads without a VPN or non-filtered network; meanwhile `.torrent` files with HTTP/HTTPS webseeds (`archlinux-2026.12.01-x86_64.iso.torrent`) and controlled local BEP-10 magnet swarms progress cleanly through DownloadHub and `aria2c 1.37.0`.

---

## 5. Manual Testing & Release Checklist
1. Trigger `.github/workflows/package.yml` on GitHub (`windows-latest` & `ubuntu-24.04`), download the Windows NSIS `.exe` artifact, and run clean install -> launch -> HTTP download -> tray -> upgrade -> uninstall tests on Windows 10/11.
2. Replace temporary generated icons under `resources/icons/` using designer exports matching `resources/icons/BRANDING_SPEC.md`.
3. Perform interactive GUI walkthrough on Ubuntu/Debian/Kali: `sudo dpkg -i release/downloadhub_1.0.0_amd64.deb`, menu launch, embedded browser navigation/interception, GNOME AppIndicator tray minimize/restore, scheduler due dispatch, and `.torrent` webseed download.
