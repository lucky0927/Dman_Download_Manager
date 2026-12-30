# Phase 05B verification

Date: 28 December 2026. **Linux implementation and fresh local artifacts verified; full cross-platform release certification remains pending.** No live owner database/download was used. No commit, push, stash, reset, release publication, additional dependency upgrade or system installation was performed.

## Environment and identity

Baseline: dirty main at c2b72d8bdfba07435da4d055715489d3242013de, Electron 33.4.11 / better-sqlite3 12.11.1, 49 modified tracked and 46 untracked files. Recovery was created first outside the repository and temporary directories; see [ROLLBACK.md](ROLLBACK.md).

Isolated evaluation: `/home/ravana/Projects/DownloadHub-phase05b-evaluation-8uasans8`. Exact approved packages were installed there with lifecycle scripts disabled. Existing tooling explicitly fetched Electron and compiled SQLite using Electron 45.8.2 headers. After source/native/runtime checks passed, that dependency tree was copied into the owner workspace; its previous actual node_modules directory remains in durable recovery. No symlink to temporary dependencies is required.

Host: Kali rolling x64, kernel 7.2.15+kali-amd64, glibc 2.43, Python 3.14.10, GNU C++ 16.2.0, Make 4.4.1. Root shell used Node 24.20.0/npm 12.1.0; sibling shell selected Node 24.22.2/npm 12.2.0. Tests/app run under Electron's Node 24.24.0, ABI 150 / Node-API 10. Chromium 156.0.8078.159; V8 15.6.75.113-electron.c7ba4130c1049e77. SQLite library 3.54.1 (baseline 3.53.2). Builder 25.1.8 and Rebuild 4.2.1 are unchanged.

Final Git status: **55 modified tracked files / 76 untracked files**, on main at the same HEAD. This includes all prior owner changes; git-status.json records the exact list.

`source-identity.json` hashes 133 source/config/asset/test inputs, verifies equality between original and isolated workspaces, and records HEAD plus a canonical-map fingerprint. `artifacts.json` associates both installers with that dirty source baseline and exact dependency versions. `package-identity.json` verifies packaged main/preload bytes and the compiled addon against the adopted workspace. `packaged-versions.json` records the packaged binary's actual versions.

## Executed checks

| Check | Actual result |
| --- | --- |
| Exact npm metadata, official releases/support, x64 assets, engines/toolchain | Checked before installation; see DEPENDENCY_REPORT.md |
| Existing Builder/Rebuild compatibility | Verified through ABI mapping, source compilation and fresh Linux packaging; retained unchanged |
| Exact-version source native rebuild | Passed twice (initial evaluation and package script); target/nodedir/ABI/hash in native-build.json |
| TypeScript | Passed in isolated workspace and original workspace production build |
| Focused browser/data safety/IPC regression group | 32 tests / 4 files passed |
| Complete automated suite | **142 tests / 21 files passed**; all original 141 retained; final run 22.63 seconds |
| Production renderer/main/preload build | Passed in isolated evaluation, package build and adopted workspace |
| Bundled aria2 checksums and GPL/license files | All 3 binary assets and required notices passed; unchanged bytes |
| Cross-runtime SQLite fixture comparison | All rows/values in 10 tables preserved, original fixture hash unchanged; integrity/FK/rollback/restart passed |
| Sandboxed source runtime | **37 assertions passed**, errors array empty; runtime-results.json and screenshots/ |
| Preload bundle audit | Only runtime require is electron; no removed Node globals/shims found; preload-audit.json |
| Preservation audit | 83 renderer/asset/historical evidence files byte-for-byte unchanged; preservation-check.json |
| Fresh Linux AppImage and DEB generation | Passed after explicit homepage metadata correction; publish never |
| Package verifier | Passed on release/phase05b; icons/licenses/aria2/native unpacking/DEB desktop metadata/AppImage mode verified |
| Installer extraction/content identity | Both extracted installers match all **180** regular files from verified linux-unpacked, including app.asar and compiled native addon |
| Packaged sandbox smoke | **3 runs / 6 scenarios passed**: unpacked app, extracted AppImage, extracted DEB; fresh profile and older-runtime fixture in each |
| git diff --check | Passed; repeated at final review |

The final full suite includes live local HTTP and authenticated aria2 RPC, collision/race preservation, pause/resume/retry and restart recovery, deterministic torrent and magnet metadata/payload transfer, scheduler/bandwidth/tray services, browser popup/download interception/lifecycle/crash adapters, IPC authorization and existing UI regressions. No test was removed, skipped or weakened.

## SQLite preservation

`scripts/verify-sqlite-upgrade.cjs` created a disposable fixture under the preserved Electron 33/SQLite 12 runtime, with committed WAL writes. SQLite online backup produced baseline.db; only an exclusive clone was opened by the new runtime. All rows across categories, local profile, download history, settings, schedule, profiles, bookmarks/history, queue and schema tables compare exactly before/after initialization and reopen. Counts: downloads 1, schedules 1, bandwidth profiles 5, bookmarks 1, history 1, categories 8, profile 1, settings 2, migrations 5, queue 0. Separate suite regressions exercise nonempty queue recovery and owned partials.

WAL mode, enabled foreign keys (including rejected invalid update), integrity_check=ok, empty foreign_key_check and an intentionally failing transaction rollback passed. Migrations remain exactly 1–5; DatabaseService/schema source is unchanged. The loaded addon is build/Release/better_sqlite3.node, compiled against Electron headers; Node-API compatibility alone was not treated as build-target proof. See sqlite-baseline.json and sqlite-upgrade-results.json. No newer-runtime database was opened with the old runtime.

## Runtime/security/browser results

The runtime exercised all thirteen routes in both themes, minimum window layout, two real same-name downloads with verified SHA-256 and preserved original bytes, a persistent schedule and theme persistence through reload. Browser tests navigate two local pages through renderer/IPC and navigationHistory, reload, stop a streaming slow page, open bookmarks and verify a separate session with no privileged preload. Existing browser regressions retain tab creation/closure, popups, download handling, visibility/bounds and crash cleanup.

Both privileged UI and remote view report sandbox:true, contextIsolation:true, nodeIntegration:false. A second window at the exact app URL cannot invoke privileged IPC. The 12 IPC regressions reject unrelated files/origins, wrong or missing senders/frames and subframes while authorizing real-shaped intended-main-frame events. CSP, permission/navigation guards, restricted named bridge and authenticated loopback aria2 remain unchanged. Production ignores the dev URL environment variable. No browser cookies/credentials are transferred to aria2.

Each packaged smoke uses fresh temporary profiles and a generated old-runtime v5 fixture copied via SQLite online backup. Fresh startup applies migrations 1–5, starts aria2, downloads 131072 bytes and verifies SHA-256; upgrade startup preserves the completed download's important values and a sentinel schedule. Chromium sandboxing remains enabled with no --no-sandbox and no helper permission/system changes (local namespace sandbox; helper mode 0755). Extracted installer launches verify their actual contained binaries; they do not claim installation or AppImage/FUSE acceptance.

## Fresh artifacts

Location: `release/phase05b/`. Earlier installers directly under release/ remain untouched. Local files are ignored by Git and unpublished.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `DownloadHub-1.0.0.AppImage` | 144,289,592 | `90c36cd1f8aaa97896f0220527d57415b0c474c7cce6ad337a2b385b19ac4941` |
| `downloadhub_1.0.0_amd64.deb` | 101,823,378 | `391cc32efe9e19a9b53a8d72d0843c891931c214f99d283d0163203c524c405a` |

Source fingerprint, Git HEAD, dependency versions and artifact hashes are also recorded in artifacts.json. The first package command ran rebuild/checksums/build then Builder. DEB failed solely on missing homepage inference in the Git-free isolated checkout; explicit actual repository metadata fixed it. The final Builder invocation reused the verified bundles/addon with `--linux AppImage deb --x64 --publish never`. No further native compilation or dependency change was needed.

## Warnings, failed attempts and remaining gates

- First source-runtime attempt timed out during screenshot capture and emitted UnknownVizError. A diagnostic rerun and clean final rerun passed 37 assertions. Capture now has a specific 15-second timeout. Headless VAAPI/GTK/Viz warnings remain recorded; no renderer error was accepted as success.
- Existing React act warnings, Node module-type warning for postcss config and Builder's generic duplicate-rebuild/postinstall advice remain. No unrelated config/dependency change was made to suppress them.
- The first DEB failure and partial AppImage remain preserved in recovery/package-first-attempt. Full logs are under the durable recovery directory: isolated-install/rebuild/types/build, focused-tests, full-tests-final, runtime (failed), runtime-debug, runtime-final, package-linux (failed DEB), package-linux-final, verify-package, packaged-smoke, appimage-smoke, deb-smoke and workspace-build logs.
- Linux symbol requirements: compiled SQLite needs GLIBC 2.38 / GLIBCXX 3.4.31; existing aria2 library needs GLIBC 2.38 / GLIBCXX 3.4.32. Older Ubuntu/Debian releases are not certified and may fail. See linux-symbol-requirements.json. No bundled binary or system library was changed.
- Windows NSIS and Windows 11/10 runtime remain **not executed** for this source baseline. Local Wine/MSVC are unavailable. CI is prepared and still targets x64/Node 22, but no push/dispatch or new CI result is claimed. Existing historical CI success does not validate these artifacts.
- Actual Ubuntu/Debian/Kali installations, Wayland/X11 and native desktop behavior, install/upgrade/uninstall, AppImage/FUSE, dialogs, clipboard, notifications, shell-open/reveal, tray clicks and branding review remain manual gates. Browser PDF/site/authenticated-download behavior is not comprehensively certified.

## Exact Windows next steps

On the available Windows 11 machine with an approved existing Node >=22.12 and MSVC/Python toolchain, use a clean copy of this exact dirty source snapshot (or a later separately approved commit). Preserve the owner's profile and use disposable fixture profiles. Run `npm ci`, `npm run rebuild:electron`, `node node_modules/typescript/bin/tsc --noEmit`, `npm test`, `npm run package:win`, then `npm run verify:package`. If tools/dependency alternatives are missing, request approval before installation. Record actual runtime/ABI/native load, installer hash/source identity and NSIS install/upgrade/uninstall/data-preservation, download/restart/scheduler/tray/dialog results. Test Windows 10 separately if it remains a target. A CI build alone does not replace those tests; pushing or publishing requires approval.

Recommended next phase: platform acceptance and portability validation before adding new product features or claiming public-release readiness.
