# Phase 05A verification — 28 December 2026

Checked on Linux with host Node 24.20.0, installed Electron 33.4.11, better-sqlite3 12.11.1 and the existing locked dependencies. No dependency installation, runtime upgrade, schema migration or installer generation was performed.

| Check | Actual result |
| --- | --- |
| TypeScript (`./node_modules/.bin/tsc --noEmit`) | Passed, zero errors |
| Complete suite (`npm test`) | Passed: **20 files / 141 tests** |
| Production build (`npm run build`) | Passed: renderer, Electron main and preload |
| Bundled checksums (`npm run verify:checksums`) | Passed: three aria2 assets and license files |
| Fresh sandboxed Electron UI (`npm run verify:ui`, temporary evidence output) | Passed: **34 assertions**, no captured primary application errors |
| Original file-collision regression | Passed; original contents preserved |
| Late filename race with real aria2 | Passed; file introduced after reservation preserved, actual final download SHA-256 verified |
| SQLite migration/WAL/failure/restart cases | Passed, including source DB/WAL hash preservation |
| IPC caller/location regressions | Passed, including wrong-window/main-frame rejection |
| Download dispatch/settings/error regressions | Passed |
| `git diff --check` | Passed |

The test suite needs localhost HTTP/RPC/peer listeners; it was run with authorized normal execution permissions. React `act(...)` warnings from existing UI tests, the PostCSS module-type warning and Electron navigation deprecation warnings remain. They did not fail verification.

One initial full run exposed an old UI fixture that returned an active record for Add to Queue while expecting a queued message. The fixture now returns a queued record, and the assertion checks the truthful queued message. No tests were removed or disabled. Earlier recovery tests assumed an unresumable fragment would be deleted/reused; they now hash the actual final output path, while dedicated regressions check preservation of the original fragment.

## New regression coverage

- `tests/phase05a-data-safety.test.ts`: 11 tests covering committed WAL pages, unchanged source DB/WAL, schema versions, corrupt source/snapshot, publication failure/retry, existing destinations, repeated startup, original file contents, orphaned controls, exclusive leases, independent same-name requests, owned partial identity/reopen, replacement preservation, retries and coordinated dispatch.
- `tests/phase05a-ipc-security.test.ts`: 12 tests/cases for exact production/dev location, expected sender/main frame, missing/destroyed callers, subframes/other windows and enforcement before privileged handlers.
- `tests/phase05a-reliability.test.ts`: 8 tests for live RPC rejection, persistence rollback, global settings consistency, engine stop on unconfirmed rollback, concurrent settings writes, bandwidth failure and queue pause/retry.
- `tests/phase05a-ui.test.tsx`: 6 tests/cases for returned failures, queued/waiting results, rejected IPC, stale success notices and inaccurate catalogue/feature claims.
- `tests/phase02-integration.test.ts`: one additional real aria2 filename-race test, plus retained byte-integrity tests for pause/resume/interruption/restart.

## Fresh runtime evidence

[Runtime results](runtime-results.json) record all thirteen routes in light/dark themes, the minimum window size, a 262,144-byte HTTP download, a second same-name download with both payloads verified, rejection of privileged IPC from a second window at the exact app URL, persistent scheduling, WebContentsView navigation/bookmarks/isolation and reload-persistent theme.

The second-window security test intentionally triggers `Unauthorized IPC sender` handler diagnostics. Those are expected negative-test results. Remote browser views were checked for absent `window.electronAPI`; sandbox, context isolation and disabled Node integration were checked for both UI and remote content.

Evidence was generated using:

```sh
DOWNLOADHUB_VERIFICATION_OUTPUT=/tmp/downloadhub-phase05a-runtime npm run verify:ui
```

The final six-test Phase 05A UI group was also rerun after refining catalogue checks to exercise rendered output. Screenshots remain in that temporary directory. Historical `docs/phase05/` evidence is preserved. The new production assets were `index-B8BDbgHU.js` (426.39 kB), `index-dy7sHjLs.css` (41.63 kB), main bundle 162.05 kB and preload 6.20 kB.

Local raw logs are `/tmp/downloadhub-phase05a-{full-tests,build,runtime}.log`. Temporary logs/screenshots are session artifacts; this document and the runtime JSON retain the verification record in the repository.

## Preservation and release boundaries

The pre-edit recovery snapshot is `/tmp/downloadhub-phase05a-baseline-cribqmso/`, containing 137 original tracked/untracked file hashes, a source archive, the binary Git diff, HEAD and Git status. The initial 31 modified tracked files and 29 untracked files were retained, with scoped stabilization edits layered on top. No original source files were deleted. Package/lockfile, bundled binaries/licenses, Phase 05 design primitives and original screenshots remain preserved.

No Phase 05A installer has been generated. Existing December 11 `release/` artifacts and earlier CI/package results do not verify these fixes. The prior committed revision `c2b72d8` had successful Linux/Windows packaging in [Actions run 48754059740](https://github.com/lucky0927/Dman_Download_Manager/actions/runs/48754059740); Windows 10/11 manual runtime and fresh installer verification remain pending.

The current Electron runtime remains unsupported; see the [Phase 05B proposal](../PHASE05B_ELECTRON_UPGRADE.md). Native dialogs, physical tray interaction, system installation, all named distro versions, public HTTPS/FTP endpoints and authenticated downloads were not newly verified here. Phase 05A completion concerns the approved stabilization scope, not public-release readiness.

Final working-tree inventory: 49 modified tracked files and 46 untracked files, including the original user changes. Relative to the pre-edit session baseline, 26 existing files were edited and 17 new files were created; see [CHANGES.md](CHANGES.md). HEAD remains `c2b72d8b`, with zero commits ahead/behind the local `origin/main` reference.
