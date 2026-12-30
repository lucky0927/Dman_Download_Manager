# Phase 05B.1 — EPIPE investigation and Linux hotfix verification

Date: 28 December 2026. This report supersedes the Phase 05B claim that verification success proved clean process termination. The prior behavioral tests/download checks passed, but the old smoke harness did not prove Electron or its descendants had exited. Historical evidence/installers remain preserved.

## Confirmed root cause

The smoke harness spawned a detached `xvfb-run` wrapper and sent SIGTERM to its whole process group. It waited only for the wrapper's `exit` event, then removed the test profile and exited, closing its stdout/stderr readers. Electron could still be alive and shutting down. The isolated reproduction observed a live Electron process after the wrapper exited; profile removal raced the running application and failed with `Directory not empty` in one probe. The prior verifier incorrectly described that state as clean exit.

The desktop session exports both DISPLAY=:0 and WAYLAND_DISPLAY=wayland-0. Merely running xvfb-run did not isolate Electron 45's automatic Wayland selection: its inherited Wayland connection could use the real desktop. This explains why verification error dialogs could appear there.

A late console/warning write to a closed pipe could raise an unhandled stream EPIPE, reaching Electron's default main-process exception dialog. Captured shutdown diagnostics included `Error sending from webContents: Render frame was disposed before WebFrameMain could be accessed`. Sending UI updates during shutdown contributed late warnings. See Node's [process I/O behavior](https://nodejs.org/api/process.html#a-note-on-process-io), [child close/exit lifecycle](https://nodejs.org/api/child_process.html#event-close), and Electron's [quit lifecycle](https://www.electronjs.org/docs/latest/api/app#event-before-quit).

There was also a reentrant quit gap: a second before-quit invocation could bypass preventDefault while the first asynchronous cleanup was running. aria2 termination waited for exit, or returned immediately after sending SIGKILL, rather than proving close. These paths are now coordinated and verified.

## Responsible processes and forensic limits

No matching DownloadHub, aria2, Xvfb or verifier process was still running at the initial investigation, so none was terminated. The original individual dialog PID cannot be recovered from `/proc`. The reported path identifies the extracted Phase 05B AppImage. GNOME's journal records `app-downloadhub-40081.scope` and `app-downloadhub-40240.scope` in the AppImage verification window, followed by DEB scopes 40645/40781; these are correlation evidence, not proof of which individual dialog came from which PID. See historical-process-scopes.json.

The original successful smoke harness discarded captured application stdout/stderr. Therefore the exact original settings exception or warning message is unavailable; the `getSettings` frame alone does not prove persisted database corruption. No owner database was opened or repaired. No schema/data reset was attempted.

The new reproducible comparison identifies exact probe PIDs: old AppImage bundle **57382**, hotfix AppImage bundle **57744**. The instrumented probes execute the corresponding real ASAR main/preload/SQLite code using isolated profiles and a real authorized renderer. Only the test adapter hides its window/captures native dialogs, closes pipes and injects a settings SELECT failure; production has no fault-injection code or IPC authorization bypass.

## Settings investigation and exact reproduction

`loadSettings` previously logged SQLite read errors and returned default settings. The fault probe closes actual stdout/stderr reader endpoints, emits a warning and makes an authorized renderer request encounter a controlled settings read failure. The old bundle returned default dark settings after that failure and produced **7 uncaught EPIPE errors/dialogs**. This reproduces both the output failure and the old misleading fallback; it does not assert that the injected SQL failure was the historical owner's error.

With the hotfix ASAR the identical probe produces **0 uncaught EPIPE errors and zero error dialogs**. The settings request rejects with the original failure, the warning and settings error remain in a mode-0600 session log, both broken output streams are recorded, and graceful shutdown completes with code 0 after the intentional fault is removed. Healthy settings persist across real repeated launches. Evidence: epipe-before.json, epipe-after.json; reproducible tools: scripts/verify-epipe.mjs and tests/fixtures/epipe-main.cjs.

Normal application launches are not inherently broken: the dangerous condition is loss of an inherited output consumer followed by a write, which can also happen outside tests with a terminated terminal/pipe reader. The verification wrapper made that condition likely and could leave a visible instance. Ordinary desktop display selection remains unchanged; automated Linux verification now always uses a private X11/Xvfb display. Main's narrow output protection and coordinated shutdown also apply to normal launches. Manual native-desktop certification remains separate.

## Implemented fix

- Main installs error listeners only on stdout/stderr. Only EPIPE is expected; unrelated stream errors are recorded and rethrown. `uncaughtExceptionMonitor` observes without replacing Electron's uncaught-exception behavior. No global suppression was added.
- Exclusive per-session JSONL diagnostics under userData/logs retain warnings, errors, process/runtime identity, aria2 PID and shutdown steps. Settings failures are recorded before any console write and propagate; they cannot silently become default-settings success. During shutdown only the last healthy snapshot is used for unavoidable callbacks.
- Shutdown stops renderer sends and new privileged IPC authorization, prevents every reentrant quit, and waits for startup, scheduler dispatch, settings decisions and monitor reads. aria2's actual close event is awaited; forced termination fails. SQLite closes after service cleanup, and shutdown errors produce nonzero exit.
- A separate verification host owns Electron's group independently of xvfb-run. It signals Electron first and keeps its display/output readers alive until actual close. Parent IPC disconnect, including parent SIGKILL, triggers cleanup. A verification-only lifetime pipe lets Electron notice host loss. This introduces no renderer privilege or raw IPC API.
- The supervisor scans only its owned process group, waits for closure and rejects forced cleanup or survivors. Both smoke instances are cleaned even after a check fails. Profiles are removed only after successful process closure; logs/PIDs are retained. Linux verification explicitly selects X11 and removes inherited Wayland selection.

## Verification results

| Check | Result |
| --- | --- |
| TypeScript / production build | Passed; packaging also rebuilt and typechecked final source |
| Full automated suite | **152 tests / 22 files passed**, all original 142 retained, no local skips |
| New regression group | **10 tests passed**: real closed stdout/stderr, retained diagnostics, unrelated errors, persisted/failed settings reads, settings/scheduler/monitor drain, repeated child shutdown, parent SIGTERM/SIGKILL, forced-descendant failure reporting |
| Existing focused engine/settings/scheduler tests | 22 tests / 3 files passed |
| Fresh sandboxed UI | **37 assertions passed**, renderer errors empty, exit 0, no forced cleanup/survivors |
| Exact EPIPE comparison | Old ASAR: 7 uncaught; fresh hotfix AppImage ASAR: 0; underlying warning/error preserved |
| Bundled assets/licenses | All 3 binary checksums and required GPL notices passed |
| Fresh Linux packaging | AppImage and DEB generated with exact Electron 45.8.2 / SQLite 13.2.0; no publish |
| Package identity | Main/preload and rebuilt native bytes match workspace; native ABI 150 / Node-API 10; SQLite 3.54.1 |
| Extracted contents | AppImage matches 181 common files; its expected difference is absence of DEB-only resources/package-type. DEB matches all 182 unpacked files |
| Actual lifecycle checks | **20 passed**: five cases each for source, unpacked, extracted AppImage and extracted DEB; zero remaining owned processes |
| Packaged smoke checks | **Six passed**: fresh-profile and old-runtime v5 fixture on unpacked/AppImage/DEB binaries |
| Preservation | 110 renderer/assets/historical Phase 05/05A/05B files match baseline hashes; migrations remain 1–5; manifest/lock/dependency pins unchanged |
| Whitespace/process audit | Passed; two final observations found zero live relevant processes, and all recorded PIDs exited |

Each real lifecycle run performs three launches/shutdowns of the same isolated profile plus verification-parent SIGTERM and SIGKILL cases. It checks persisted settings, migrations 1–5, integrity_check=ok, complete main shutdown logs, aria2 exit, application exit, wrapper exit and zero remaining recorded PIDs. No forced cleanup is accepted as success. Test-only forced-descendant coverage intentionally requires failure and verifies removal.

The old-runtime smoke fixture is copied using SQLite backup, never by copying a live DB without WAL. All fixture transfers use temporary destinations. The EPIPE/settings fault is injected only in the test adapter; ordinary runtime cases require no error/warning/output-error/uncaught entries. UI authorization-denial messages from the deliberately unauthorized second window are expected and remain rejected.

## Fresh hotfix installers

Command: `npm run package:linux -- --config.directories.output=release/phase05b-hotfix`.

Use **release/phase05b-hotfix/**. Earlier release/phase05b artifacts retain the known defect and are diagnostic history only. App version remains 1.0.0; neither installer was published.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `DownloadHub-1.0.0.AppImage` | 144,293,292 | `293da339f8c9bd5c14be9892960e40c7ce4bc19bad20996d26c910b01cb82081` |
| `downloadhub_1.0.0_amd64.deb` | 101,812,998 | `a7d19312face99936f09eda5a5b4e6e4d575baf44b9e13a0c89bfe83428c4d48` |

artifacts.json records source fingerprint **950c8a81bdeba5c3782ca6bb15d8eeea74f5fd9e40aaf5d0bcdcb36e0078b670**, dirty HEAD c2b72d8bdfba07435da4d055715489d3242013de and exact dependency versions for both artifacts. package-identity.json and packaged-versions.json record actual packaged bytes/runtime. Source inputs are in source-identity.json.

## Changed files and recovery

The exact delta from the already dirty Phase 05B snapshot is listed in changes.json. Final Git status: **57 modified tracked files / 139 untracked files**, including all prior owner work, on main at c2b72d8b; exact list in git-status.json. No previous owner changes were reverted. Source/build/native recovery is at `/home/ravana/DownloadHub-recovery/phase05b-hotfix-ycayi5l0`; its source archive contains 184 original file hashes plus Git diff/status/HEAD, original bundles and matching native addon. RECOVERY.md and recovery-sha256.json explain recovery. The earlier full Phase 05B/05A recovery material and installers remain retained. Review individual files in a separate recovery directory; never reset/stash Git or overwrite later owner edits.

No dependency, Electron, SQLite, schema, bundled aria2 or UI upgrade was performed. No commit, push, stash, reset, release publication or system installation occurred.

## Validation notes and remaining blockers

Initial prototype checks exposed a supervisor fd-3 collision with xvfb-run's own stream swapping; supervision now uses fd 4 and regression/lifecycle checks pass. An initial lifecycle fixture wrote JSON to a path the app does not import; it was corrected to seed the real SQLite schema/settings before launch. That was a verifier-fixture issue, not evidence of lost application settings. Earlier failed probes/logs remain in recovery.

Builder emits existing hard-link/autoupdate-metadata advice when building in a Git checkout. The DEB package-type marker is format metadata; automatic updating remains unimplemented and publishing stayed disabled. Headless C++ GTK/VAAPI messages and existing React act/PostCSS module-type warnings are retained rather than suppressed.

Windows NSIS/runtime, native Windows/Linux desktop QA, actual Ubuntu/Debian/Kali installation/version acceptance, Wayland behavior, AppImage/FUSE, dialogs/tray/notifications/shell integration and branding remain release gates. The existing Linux GLIBC 2.38 / libstdc++ portability limitation remains. Extracted launches do not certify system installation. No full cross-platform/public-release readiness is declared.
