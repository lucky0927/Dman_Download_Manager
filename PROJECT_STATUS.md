# DownloadHub – Project Status

## 1. Project Overview
- **Application Name**: DownloadHub
- **Description**: High-performance, cross-platform desktop download manager built on Electron 45, React 18, Vite 6, TypeScript 5, Tailwind CSS 3, Zustand 5, and SQLite (`better-sqlite3`).
- **Current Phase**: Phase 05C.2 – Publication copies anonymized; staged privacy follow-up awaits commit/push approval
- **Target OS**: Linux (Ubuntu, Debian, Kali) & Windows (10/11)


## Current status — Phase 05C.2 (30 December 2026)

The starting repository was clean at **e7082fc36649b5eb2dc165610f337ad63bd5279e**, already present on live origin/main with the requested commit title and all 206 prior pending files. That commit/push predates this session; no history rewrite was attempted. This preparation stages only the reviewed privacy/documentation follow-up and stops before any new commit, push or Actions dispatch. See [publication preparation and approval gate](docs/phase05c/PUBLICATION_PREPARATION.md), [current inventory](docs/phase05c/COMMIT_FILES.txt), [privacy audit](docs/phase05c/publication-audit.json) and [fresh verification](docs/phase05c/publication-verification.json).

- **Privacy:** all 134 personal absolute-path occurrences in the 16 identified text files are replaced by portable placeholders. Four publication PNGs have an opaque path mask and stripped metadata, with dimensions and every pixel outside the mask preserved. Originals and the full 256-file baseline are retained privately at `${RECOVERY_ROOT}/phase05c2-ou33bfo8`. Recorded technical findings, test results and artifact hashes are unchanged. Source/log hashes in historical reports continue to describe their original unsanitized evidence, not the publication copies.
- **Preservation:** no application/UI, test definition, dependency, migration, binary, icon or license changed. Electron 45.8.2, better-sqlite3 13.2.0 and SQLite migrations 1–5 remain intact. No owner live database/download was used. Existing recovery archives remain outside the repository.
- **Verification:** the installed-version source rebuild, TypeScript, **152 tests /22 files**, production build, all three bundled binary/license checks and Git whitespace verification passed. Fresh sandboxed UI/process results and audit details are recorded in the linked verification report. No tests were skipped, removed or weakened in this Linux run. Windows retains the existing expected 148 enabled tests/four Linux-only skips; actual Windows execution is not claimed here.
- **Approval boundary:** no new commit SHA, push, workflow run/job result or Windows installer has been verified in this session. GitHub CLI is unavailable; manual monitoring/download/SHA-256 instructions are in the publication report. The proposed follow-up uses the requested title again; e7082fc3 remains untouched. Prior workstation paths remain recoverable from already-pushed history; a normal cleanup commit cannot erase that history.
- **Remaining gates:** explicit approval for the staged follow-up commit/push and its CI consequence; successful Linux/Windows packaging and fresh artifact/hash review; Windows 11 manual acceptance, Windows graceful-supervision qualification, Linux distro/library/fallback/FUSE/Wayland/native desktop testing. CI packaging alone will not certify Windows runtime acceptance.

## Readiness baseline — Phase 05C.1 (30 December 2026)

The following section records the pre-e7082fc3 readiness state. Its uncommitted counts and metadata-disclosure findings are historical; Phase 05C.2 above describes the current publication copies.

Readiness reports: [Git audit and exact proposed commands](docs/phase05c/GIT_READINESS.md), [CI inspection/results and Windows artifact download](docs/phase05c/CI_READINESS.md), [Windows 11 manual plan](docs/phase05c/WINDOWS_TEST_PLAN.md), [Linux portability](docs/phase05c/LINUX_PORTABILITY.md). The reviewed pending-file inventory is [COMMIT_FILES.txt](docs/phase05c/COMMIT_FILES.txt). No staging, commit, push, stash, reset, publication or Actions dispatch occurred; stop here pending owner approval.

- **Repository:** initial 57 modified tracked /139 untracked exactly matched the recorded hotfix baseline. main and live origin/main both point to c2b72d8b; zero ahead/behind and no HEAD-only unpushed objects. No >=50 MiB source/Git blobs or tracked generated trees, databases, credentials, environment files, private logs or recovery archives found. Largest required binary is the 5,649,408-byte Windows aria2 EXE. Historical evidence contains local-path metadata in 16 text files and three screenshots; these disclosures are explicitly listed for publication review, not silently edited away.
- **Prepared changes:** Windows CI selects the documented VS 2022 runner, validates its existing Python/C++/SDK tools and exports a resolved Python path. Independent checksum/type/test steps prevent PowerShell from masking earlier failures. Both package jobs generate/upload SHA256SUMS; missing expected artifacts fail. Workflow permission is contents:read. Added local database/credential/recovery ignore rules. No dependency/action upgrade or application/runtime/UI change.
- **Fresh local checks:** installed-version SQLite source rebuild, TypeScript, **152 tests /22 files**, production build, all three binary/license checks, six checksum-script fixture checks, **37 sandboxed runtime assertions**, zero remaining application/aria2/Xvfb candidates and git diff --check passed. Historical evidence/installers were preserved; existing hotfix installer hashes were rechecked. Full evidence: [verification.json](docs/phase05c/verification.json). The earlier 20 lifecycle and six packaged cases remain historical hotfix evidence, not newly rerun packaging claims.
- **Windows limits:** lockfile engine ranges accept host Node 22.12+ in the 22 series; local execution used Node 24.20.0. Fresh Node 22 npm ci, MSVC rebuild, NSIS, native Windows execution and manual Windows 11 acceptance await approved CI/testing. Four existing POSIX ownership tests remain Linux-only (Windows baseline: 148 enabled/four skips); all 152 definitions retained. Supervisor SIGTERM/process-tree/fd lifetime handling is not certified on Windows; normal application/tray Quit must be tested separately.
- **Linux finding:** current local SQLite/aria2 require GLIBC 2.38 and bundled aria2 additionally GLIBCXX_3.4.32 and **libxml2.so.16**. Ubuntu 24.04 and stock Debian 13 cannot be called bundled-engine compatible from GLIBC alone. Existing system-aria2 fallback may allow operation/CI success. No full minimum distro version is certified; Ubuntu 26.04 LTS is a candidate for full bundled dependency qualification, Debian 13 needs separate fallback/backports qualification, and only the current Kali host is verified. No system/library replacement occurred.
- **Preserved:** Electron 45.8.2, better-sqlite3 13.2.0, migrations 1–5, all application/test source, renderer design, binaries/icons/licenses and earlier evidence. Recovery source/diff/status/247-file snapshot is retained outside the repository. No owner live database or download was used. Approval of the proposed commit/push (including disclosed evidence metadata), successful Windows CI, completed Windows acceptance and Linux portability/desktop qualification remain gates; no public-release certification is declared.

## Verified baseline — Phase 05B.1 (28 December 2026)

The EPIPE investigation confirmed that the old verifier waited for xvfb-run rather than Electron, then removed the profile and closed pipes too early. Inherited Wayland could also put verification windows on the real desktop. **The prior Phase 05B clean-exit claim was incorrect and is superseded by this investigation.** Original individual dialog PIDs/warning text were not retained; the old ASAR reproduced seven uncaught EPIPE errors in an isolated fault probe.

- **Hotfix verified:** the same probe against the fresh hotfix AppImage produced zero uncaught EPIPE errors and zero error dialogs, retained warning/settings-failure diagnostics, and rejected failed settings retrieval instead of returning defaults. Main handles only output-stream EPIPE, preserves unrelated failures, coordinates shutdown and awaits aria2/SQLite closure. No global uncaught-exception suppression or security relaxation was added.
- **Verification:** 152 tests / 22 files (all original 142 retained), TypeScript/build/checksums, 37 sandboxed UI assertions, **20 actual Electron/aria2 lifecycle cases** and **six packaged smoke scenarios** passed. Repeated runs and verifier-parent SIGTERM/SIGKILL cases confirmed settings persistence, complete shutdown and zero surviving owned processes. The final process audit found no live DownloadHub/aria2/verifier/Xvfb processes.
- **Fresh installers:** AppImage and DEB under `release/phase05b-hotfix/`; hashes/source identity are recorded. Extracted AppImage and DEB execution were tested. The earlier `release/phase05b/` artifacts remain preserved for diagnosis and contain the known lifecycle/EPIPE issue.
- **Preserved:** Electron 45.8.2, better-sqlite3 13.2.0, migrations 1–5, renderer redesign, binaries/licenses and 110 protected source/assets/historical-evidence files. No owner live database/download was used. No dependency/system installation, commit, push, stash, reset or publication occurred.
- **Still pending:** Windows NSIS/runtime; native desktop and actual distro installation/version QA; Wayland, AppImage/FUSE, dialogs/tray/notifications/shell integration and branding. GLIBC 2.38 portability limitations remain. These Linux hotfix results do not certify a public cross-platform release.

Evidence: [hotfix verification](docs/phase05b-hotfix/VERIFICATION.md), [summary](docs/phase05b-hotfix/verification-summary.json), [fresh hashes](docs/phase05b-hotfix/artifacts.json), [final process audit](docs/phase05b-hotfix/process-audit-final.json). Recovery: `${RECOVERY_ROOT}/phase05b-hotfix-ycayi5l0` plus retained earlier full recovery.

## Historical Phase 05B status (28 December 2026)

Electron is now pinned to **45.8.2** and better-sqlite3 to **13.2.0**. Existing Builder 25.1.8/Rebuild 4.2.1 and all unrelated direct dependency versions are retained. The exact runtime was evaluated in an isolated sibling workspace, then the verified dependency tree was adopted. Durable recovery preserves all original source, dirty changes, previous dependencies/native addon/build/installers and the earlier Phase 05A archive.

- **Verified:** TypeScript, **142 tests across 21 files** (all original 141 retained), production build, binary/license checks, **37 sandboxed runtime assertions**, old/new SQLite fixture preservation, exact-target native loading and git diff --check.
- **Fresh Linux artifacts:** AppImage and DEB in `release/phase05b/`, package verification passed; both extracted installers match all 180 unpacked files. Six packaged smoke scenarios passed across unpacked, AppImage-extracted and DEB-extracted binaries, using fresh and older-runtime fixture profiles. This verifies local Linux x64 execution, not OS installation acceptance.
- **Preserved:** Phase 05 renderer, light/dark tokens, bundled binaries/licenses and historical Phase 05/05A evidence; migrations remain 1–5. Strict intended-window/main-frame/exact-URL IPC and sandbox/isolation remain intact. No live owner profile/download was used.
- **Remaining gates:** Windows NSIS/Windows 11/10 execution; actual Ubuntu/Debian/Kali distribution/version and installation checks; AppImage/FUSE; native dialogs/shell/tray/notification behavior; branding review. Local SQLite and existing aria2 have GLIBC 2.38 requirements, so older distro support is not certified. First headless capture timeout and metadata-only DEB failure were resolved/retried and remain documented.
- **Git/publication:** working tree remains uncommitted on main at c2b72d8b (55 modified tracked / 76 untracked files, including prior work). No push/CI trigger, release publication, stash, reset, additional dependency or system installation occurred. Windows workflow preparation is not a new successful Windows build.

Evidence: [verification](docs/phase05b/VERIFICATION.md), [changes](docs/phase05b/CHANGES.md), [dependency report](docs/phase05b/DEPENDENCY_REPORT.md), [artifact hashes](docs/phase05b/artifacts.json), [rollback](docs/phase05b/ROLLBACK.md). Recommended next work is platform acceptance/portability before new features. Public-release readiness is not declared.

## Historical Phase 05A status (28 December 2026)

The approved stabilization implementation preserves the existing Phase 05 renderer. Current evidence and boundaries are in [docs/phase05a/VERIFICATION.md](docs/phase05a/VERIFICATION.md); architecture, testing procedures, roadmap and changes are indexed in [README.md](README.md).

### Implemented fixes
- Direct-download filenames use exclusive filesystem reservations and durable ownership metadata. Unknown existing payloads/control files are preserved. Automatic stale-fragment deletion was removed. Fresh transfers cannot treat a late-arriving unrelated file as a resumable partial; owned partials resume only when payload/control identities match.
- Legacy database migration snapshots through SQLite, including committed WAL pages, and validates before atomic no-replace publication. Failure is explicit; the original database is retained. No schema migration was added; versions 1–5 remain intact.
- Privileged IPC requires the intended application WebContents, its current main frame and exact configured application location. Arbitrary file URLs, unrelated localhost pages and missing frames are rejected. Packaged builds ignore the development URL environment setting. Context isolation, renderer sandboxing, disabled Node integration and the restricted preload remain intact.
- Download dispatch/resume/retry decisions are coordinated. Live RPC/persistence failures propagate; engine settings are rolled back on failed persistence. Unconfirmed global rollback stops the engine and restores persisted startup options instead of claiming success.
- Failed submissions retain form values; queued/waiting messages reflect returned state. Unsupported metadata-extraction claims, unsourced catalogue ratings and fixed software version labels were corrected without undoing the visual design.

### Verification and release status
- Current source verification: TypeScript passed; **20 test files / 141 tests passed**; renderer/main/preload production build passed; all bundled checksums/license checks passed; **34 sandboxed Electron runtime assertions passed**; `git diff --check` passed. The approved Phase 05A stabilization scope is verified on Linux. Fixtures/profiles are isolated; no live user database was used.
- Historical `docs/phase05/` evidence is preserved. Existing `release/` installers date from 11 December and have not been regenerated with Phase 05/05A changes.
- Contrary to older pending statements below, committed revision `c2b72d8` passed both Linux and Windows packaging in [GitHub Actions run 48754059740](https://github.com/lucky0927/Dman_Download_Manager/actions/runs/48754059740). This does not verify the newer uncommitted renderer/stabilization code or Windows 11 manual installation/runtime.
- Electron remains **33.4.11**, outside its supported lifetime. [Phase 05B](docs/PHASE05B_ELECTRON_UPGRADE.md) proposes a supported runtime/native-addon assessment. No runtime/dependency upgrade was performed.
- Remaining blockers: fresh installers; Windows 10/11 and actual Ubuntu/Debian/Kali install/upgrade/uninstall/runtime evidence; native dialogs/shell/tray QA; final branding review and reconciliation with the older icon palette; Linux bundled-library/AppImage portability. Authenticated browser downloads still do not transfer cookies/headers to aria2 and remain future work.
- Git remains on `main` at `c2b72d8b` with the owner's original changes plus Phase 05A work uncommitted. Recovery archive and exact session changes are recorded in the development log. No push, commit, stash or destructive Git operation occurred.

**Historical record follows.** Earlier phase counts and pending-platform statements are historical; the current Phase 05B.1 status above is authoritative.

---

## 1A. Phase 05 – Reference-Based UI/UX Redesign

### Scope and plan
- Continued the existing application and the renderer changes already present in the workspace. No project replacement, database reset, schema change, engine replacement, or IPC contract changes.
- Inspected all four supplied HTML prototypes: `downloadhub_modern_dashboard_reference_style/code.html`, `downloadhub_modern_dashboard_dark_mode/code.html`, `new_download_light_mode/code.html`, and `new_download_dark_mode/code.html` from `stitch_modern_ui_download_manager.zip`. Prototype statistics, tasks and buttons remain reference material only.
- Detailed implementation plan: [PHASE05_PLAN.md](PHASE05_PLAN.md). Visual evidence and reproducible checks: [docs/phase05/VERIFICATION.md](docs/phase05/VERIFICATION.md).

### Design system and implemented pages
- **Shared shell and both themes**: reference teal `#0F3D3E`, mint `#9FE5D9`, lime `#D3EE9E`; light surfaces `#F2F8F7 / #EAF3F1 / #FFFFFF`; dark surfaces `#111215 / #16171B / #1C1D22`. Semantic foreground, background, status, pastel, border, radius, spacing and shadow tokens support all renderer routes. Sidebar uses the reference 256px width, grouped pill navigation, live badges, local account and real engine state. Header search, theme toggle, title bar and bandwidth/profile status bar remain connected.
- **Dashboard**: four reference metric cards, live throughput and retained session history, queued/active/failed/completed counts, record-derived storage donut, real filesystem free/total capacity, seven-day completed-file volume, recent-task filters and queue controls. Analytics use received bytes rather than expected file sizes; zero days remain zero. The weekly chart is explicitly completed-file volume, not an invented daily network history. Storage category proportions describe retained download records, not inferred disk allocation or system files. Recent tasks sort newest first.
- **New Download**: reference form with URL validation and accessible errors, clipboard handling, native destination picker, custom filename, eight categories, connections/speed/retry options, queue/start actions and persistent scheduling. Schedule for Later opens a dialog and saves every populated option through existing scheduler IPC. Errors retain the form. Missing desktop service cannot produce a fake success message; success notices no longer force delayed navigation away from a new task.
- **Library**: shared list/grid download cards, search/category/status/sort, selection and bulk confirmation, per-download pause/resume/cancel/retry, speed limits, file actions and empty/loading states. Individual cancellation uses the existing confirmation workflow. Unknown sizes are visible. Failed task actions display an error.
- **Browser**: existing isolated WebContentsView retained, with themed tab/address/navigation controls, bookmarks/history drawers and filters, capture notifications, loading/error states and browser settings. HTTP and failed favicons use a local fallback, preserving CSP instead of allowing extra content sources.
- **Torrents**: themed magnet/file confirmation, swarm metrics/status filters, progress/files/peers inspector, seeding/options and existing transfer actions. Task action errors are surfaced.
- **Scheduler**: themed creation/edit/cancel, persistent schedules, live countdowns, presets and status filters retained.
- **Settings**: consistent navigation, theme previews, existing download/browser/notifications/storage/bandwidth/tray settings retained. Save failures display errors rather than a success notice; saving disables repeat submissions.
- **Other routes**: Account, Search, Games, Software, Help and Supported Sites use the shared themes and controls; local profile, catalogues and browser-launch connections retained.
- **Accessibility/startup**: named dialogs, keyboard focus containment/restoration, Escape dismissal, focus rings, reduced motion, disabled states and native input color schemes. An external CSP-compatible bootstrap applies the cached theme before styles/React; initialization also runs before React mounts. Late SQLite theme reads cannot override a fresh user choice. Native window startup uses the saved theme background and waits for readiness before showing.

### Added and modified files
- **Added UI primitives**: `src/components/ui/{PageHeader,Card,Button,Badge,ProgressBar,EmptyState,LoadingState,Modal,ToastContainer,DownloadItemCard,SiteIcon}.tsx`, `src/components/ui/categoryMeta.ts`.
- **Added supporting files**: `src/store/useToastStore.ts`, `src/utils/cn.ts`, `src/utils/dashboard.ts`, `public/theme-init.js`, `tests/phase05-ui-modernization.test.tsx`, `PHASE05_PLAN.md`, `scripts/run-ui-verification.mjs`, `scripts/verify-ui.cjs`, and `docs/phase05/` evidence.
- **Modified shell/theme/state**: `index.html`, `tailwind.config.js`, `src/styles/index.css`, `src/main.tsx`, `src/app/App.tsx`, `src/store/{useThemeStore,useAppStatusStore,useNavStore}.ts`, `src/components/layout/{Layout,Sidebar,TitleBar,StatusBar}.tsx`, `src/components/AboutModal.tsx`.
- **Modified pages**: `src/pages/{Dashboard,NewDownload,Library,Browser,Torrents,Scheduler,Settings,Account,Search,Games,Software,Help,SupportedSites}/index.tsx`, Library `ConfirmDialog.tsx`, Torrents `TorrentConfirmModal.tsx`.
- **Modified runtime/tooling**: `electron/main/index.ts` only for native window background/readiness; `package.json` adds `verify:ui`. No dependency additions or lockfile changes.

### Preserved behavior
- SQLite v5 data/schema/repositories, aria2 download/RPC/queue integration, magnet metadata handoff and torrent controls, scheduler dispatch/recovery, bandwidth profiles/speed limits, bookmarks/history and tray lifecycle.
- Existing IPC/preload contracts, `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, navigation/permission guards and CSP script restrictions. No tests removed or weakened.

### Verification — 28 December 2026
- **TypeScript**: `npx tsc --noEmit` passed with zero errors. **Tests**: `npm test` passed, 16 files / 103 tests. **Build**: `npm run build` passed for renderer, Electron main and preload. **Checksums**: all three bundled assets and license files passed.
- **Sandboxed Linux runtime**: `npm run verify:ui` passed 32 assertions; no captured application/CSP errors. `git diff --check` passed.
- Detailed command results are recorded in [docs/phase05/VERIFICATION.md](docs/phase05/VERIFICATION.md); runtime evidence is in [runtime-results.json](docs/phase05/runtime-results.json).
- Checks cover TypeScript, the full automated suite, the renderer/Electron production build, bundled binary checksums and the actual sandboxed Linux Electron app. Integration tests require localhost binding; the initial restricted run could not bind its HTTP/torrent servers, so the suite was rerun with authorized local network access.
- Desktop evidence includes all 13 routes in both themes, minimum-window resizing, a real 262,144-byte aria2 download with SHA-256 verification, scheduling from New Download, actual WebContentsView navigation/bookmark UI and theme persistence after reload. Fixtures and SQLite files use a fresh temporary profile; existing user data is untouched.

### Remaining verification and limitations
- Phase 05 is **not declared fully complete across platforms**. Windows NSIS generation and Windows 10/11 runtime/install/upgrade/tray checks remain unverified on this Linux host. Existing cross-platform packaging/security tests pass, but do not substitute for Windows execution.
- `release/` installers predate this renderer work; production bundles were rebuilt, installers were not repackaged or published.
- Interactive OS-native folder/file dialogs, shell-open/reveal integration and physical tray interactions still need human desktop QA. Automated tests cover their wiring/services; headless runtime checks cover renderer controls and real backend operations.
- Session speed history is intentionally in-memory (last 30 engine/stat updates). SQLite has no daily network counters; seven-day completed-file volume is labelled accordingly. Recorded download bytes can include moved/deleted files or other destinations and are not claimed as disk allocation.
- The existing remote Google font links retain system fallbacks when unavailable. No new runtime font/CDN dependencies were added. Electron 33 browser navigation APIs emit existing deprecation notices in the desktop check.
- Phase 06 has not started. Earlier sections below describe historical phase/release checks and should not be read as verification of newly generated installers.

---

## 2. GitHub Actions Linux SUID Sandbox & Windows Checksum Fixes

### Confirmed CI Results & Root Causes
1. **Issue 1 — Linux Packaged Smoke Test (`exit code 133`) -> RESOLVED & PASSED IN GITHUB ACTIONS (`48752203849`)**:
   - On GitHub Actions `ubuntu-24.04`, `apparmor_restrict_unprivileged_userns=1` blocks unprofiled Chromium binaries from initializing unprivileged user namespaces, even when `util-linux`'s `unshare --user true` exits `0` under its own AppArmor profile.
   - Configuring `sudo chown root:root release/linux-unpacked/chrome-sandbox && sudo chmod 4755 release/linux-unpacked/chrome-sandbox` after `npm run verify:package` resolved the `SIGTRAP` (`133`) crash, and `Build & Verify Linux (AppImage + deb)` completed with `success` in run `48752203849`.
2. **Issue 2 — Windows CI (`npm run verify:checksums` & `tests/phase04a-packaging.test.ts:193, 244`)**:
   - **Checksums script**: `scripts/verify-checksums.mjs` now checks POSIX execute bits (`0o111`) on `linux/aria2c` only when `platform !== 'win32'`, while enforcing size, SHA-256 checksums for all 3 binaries, and all 4 GPL license files on all OSes.
   - **Tests failure on `windows-latest` (`48752203849`)**: Even after making `verify-checksums.mjs` platform-aware, `tests/phase04a-packaging.test.ts:193` tested `verifyBundledAssets({ platform: 'linux' })` against bare `fs.statSync` on Windows NTFS (where `fs.chmodSync(..., 0o755)` is a no-op and files remain `mode=100666`), causing `PERMISSION ERROR: linux/aria2c is not executable (mode=100666)`. Additionally, `scripts/verify-checksums.mjs` previously executed `continue;` upon `PERMISSION ERROR`, skipping SHA-256 verification and causing line `244` (`CHECKSUM MISMATCH: linux/aria2c`) to fail on Windows.

### Changes Applied
- `.github/workflows/package.yml`: In `Verify package contents & run headless smoke test` (after `npm run verify:package` and before `npm run smoke:linux`), unconditionally configures `sudo chown root:root release/linux-unpacked/chrome-sandbox && sudo chmod 4755 release/linux-unpacked/chrome-sandbox`, prints `stat -c '%U:%G %a %n'`, and asserts `root:4755` strictly within the ephemeral CI runner without disabling Chromium sandboxing.
- `scripts/smoke-test-packaged.mjs`: Removed `SMOKE_NO_SANDBOX`, kept `--no-sandbox` disabled, added `ELECTRON_ENABLE_STACK_DUMPING=1`, captured `xvfb-run -e` logs, tracked child `exitCode` and `signal`, and clarified diagnostics around `chrome-sandbox` permissions vs `util_linux_unshare_probe`.
- `scripts/verify-checksums.mjs` & `scripts/verify-checksums.d.mts`: Refactored verification into `verifyBundledAssets({ rootDir, platform, statFile, logger })`, checking SHA-256 even if a permission error is recorded, keeping SHA-256 + size + all 4 GPL license checks mandatory on both OSes, and enforcing POSIX execute-bit checks on `linux/aria2c` only when `platform !== 'win32'`.
- `scripts/verify-package.mjs`: Guarded `linux-unpacked/resources/bin/aria2c` and `.AppImage` POSIX `0o111` checks with `process.platform !== 'win32'`.
- `tests/phase04a-packaging.test.ts`: Used explicit `platform` and `statFile` injection in the fixture tests so Linux (`0o100755` pass vs `0o100644`/`0o100666` rejection), Windows (`0o100666` mode skipping POSIX execute check while verifying SHA-256 of all 3 binaries), tampered SHA-256 detection, and missing GPL license checks run identically on both Linux and Windows hosts.

### Verification Results
- **Linux Local Verification** (after latest code/test edits, exit code `0`):
  - `npm run verify:checksums` -> `3` assets + GPL license files verified (`OK`).
  - `npx tsc --noEmit` -> `0` TypeScript errors.
  - `npm test` -> `Test Files  15 passed (15)`, `Tests  88 passed (88)` (`23.81s`).
  - `npm run build` -> built `dist/index.html`, `dist-electron/main/index.js`, `dist-electron/preload/index.js`.
  - `npm run verify:package` -> verified unpacked `linux-unpacked`, `.deb`, and `.AppImage` from prior package build (`1562`); see below for push/remote status.
- **GitHub Actions Linux (`ubuntu-24.04`)**: Run `48752203849` (`4be2a858`) PASSED (`Build & Verify Linux (AppImage + deb)` -> `success`).
- **GitHub Actions Windows (`windows-latest`)**: `npm run package:win` cannot run natively on Linux (`wine` absent); awaiting push + `windows-latest` job completion to verify NSIS packaging and `verify:package` remotely.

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
