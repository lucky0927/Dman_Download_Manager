# Phase 05B changes

Delta is measured against the durable Phase 05A snapshot, including the owner's already uncommitted changes. This list does not attribute earlier Phase 05/05A work to Phase 05B.

## Implementation groups

- Exact approved Electron/SQLite pins and reproducible lockfile; only required transitive subtrees changed. Existing allowScripts restriction now names Electron 45.8.2; esbuild permission retained.
- Browser adapter delegates history to navigationHistory; new regression makes deprecated methods throw. Reload/stop remain normal WebContents methods. No replacement of WebContentsView or IPC API change.
- Explicit installed-version native source rebuild using existing Rebuild 4.2.1, Electron headers and SQLite's force_build override; lazy Electron binary preparation occurs there. Builder's redundant native rebuild is disabled. Homepage metadata makes isolated DEB generation independent of Git inference.
- Runtime harness uses console-message event details, separate Phase 05B evidence, capture timeout, actual version report and browser back/forward/reload/streaming-stop/session checks. Existing test mocks read the running Electron version.
- Package/smoke output override preserves historical artifacts. SQLite online backup replaces file copying for upgrade fixtures, with optional old-runtime baseline and important-download-value comparisons.
- Cross-runtime SQLite fixture script, native/preload/source/preservation/artifact/content evidence and current project documentation. Main/IPC/preload/tray code was reviewed and required no Phase 05B behavior change.

## Modified existing files after snapshot

- `.github/workflows/package.yml`
- `AGENTS.md`
- `PROJECT_STATUS.md`
- `README.md`
- `docs/ARCHITECTURE.md`
- `docs/DEVELOPMENT_LOG.md`
- `docs/PHASE05B_ELECTRON_UPGRADE.md`
- `docs/ROADMAP.md`
- `docs/TESTING.md`
- `electron-builder.json5`
- `electron/services/browser/browser-manager.ts`
- `package-lock.json`
- `package.json`
- `scripts/smoke-test-packaged.mjs`
- `scripts/verify-package.mjs`
- `scripts/verify-ui.cjs`
- `tests/setup.ts`

## Created files

- `docs/phase05b/CHANGES.md`
- `docs/phase05b/DEPENDENCY_REPORT.md`
- `docs/phase05b/ROLLBACK.md`
- `docs/phase05b/VERIFICATION.md`
- `docs/phase05b/artifacts.json`
- `docs/phase05b/dependency-diff.json`
- `docs/phase05b/git-status.json`
- `docs/phase05b/installer-content-results.json`
- `docs/phase05b/linux-symbol-requirements.json`
- `docs/phase05b/log-index.json`
- `docs/phase05b/native-build.json`
- `docs/phase05b/package-identity.json`
- `docs/phase05b/packaged-versions.json`
- `docs/phase05b/preload-audit.json`
- `docs/phase05b/preservation-check.json`
- `docs/phase05b/runtime-results.json`
- `docs/phase05b/screenshots/dashboard-dark.png`
- `docs/phase05b/screenshots/dashboard-light-1024.png`
- `docs/phase05b/screenshots/dashboard-light-completed.png`
- `docs/phase05b/screenshots/dashboard-light.png`
- `docs/phase05b/screenshots/embedded-browser-light.png`
- `docs/phase05b/screenshots/new-download-dark.png`
- `docs/phase05b/screenshots/new-download-light.png`
- `docs/phase05b/source-identity.json`
- `docs/phase05b/sqlite-baseline.json`
- `docs/phase05b/sqlite-upgrade-results.json`
- `docs/phase05b/verification-summary.json`
- `scripts/rebuild-electron.mjs`
- `scripts/verify-sqlite-upgrade.cjs`
- `tests/phase05b-electron.test.ts`

## Preserved baseline

All 83 protected renderer/assets/Phase 05/05A evidence files match their snapshot hashes. DatabaseService/migrations, bundled aria2 binaries and license files were not edited. Existing 141 tests remain, with one new adapter regression (142 total). No new dependency beyond the two approved package replacements and their necessary subtrees was installed. Fresh ignored artifacts live under release/phase05b; older release artifacts and recovered runtime remain retained.

See VERIFICATION.md for actual executed results and remaining Windows/manual-platform/portability gates; ROLLBACK.md for recovery. No commit or publication occurred.

Final Git status: main at c2b72d8b, 55 modified tracked files and 76 untracked files (including all prior owner/Phase 05A work). Exact list: git-status.json.
