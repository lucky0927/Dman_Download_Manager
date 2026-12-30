# DownloadHub development instructions

## Architecture
- Continue this repository; never recreate the application. Electron main owns SQLite, aria2, filesystem operations, native dialogs, scheduling, bandwidth and tray services.
- React 18 / TypeScript / Vite / Tailwind renderer components use Zustand stores and the typed preload bridge. Keep privileged operations out of the renderer.
- `electron/types/ipc.ts` defines shared contracts. `electron/main/ipc-handlers.ts` validates requests; preload exposes individual methods, never raw IPC or Node APIs.
- Electron is pinned to 45.8.2 and better-sqlite3 to 13.2.0. Run the installed-version source rebuild before tests/packaging; SQLite 13 requires `force_build=1` to compile despite bundled Node-API prebuilds. SQLite uses WAL, foreign keys and versioned migrations (currently 1–5). aria2 runs as a separate authenticated loopback RPC process. Remote browser tabs use isolated WebContentsView instances and a separate session.

## Safety and implementation
- Preserve existing user changes, databases, downloads, bundled aria2 binaries and license files. Inspect Git status and establish a recovery snapshot before substantial edits.
- Never silently delete/overwrite a file to resolve a collision. Reserve filenames atomically, persist ownership, and verify identity before reusing partial files. Unknown files and control files must be preserved.
- Migrate legacy databases through SQLite-consistent snapshots, validate before publishing, and retain the original. Never reset data or silently accept migration failure. Add a non-destructive schema migration only when required.
- Authorize IPC against the intended window, its current main frame, and its exact expected production/development location. Reject missing information. Tests must provide real-shaped authorized events; no production bypasses.
- Preserve `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, CSP and permission/navigation guards. Browser tabs must never receive the privileged preload.
- Serialize download dispatch and settings decisions across asynchronous operations. Surface RPC/persistence failures; never report queued or failed work as started.
- Keep code modular, strongly typed and consistent with nearby conventions. Do not add dependencies without user approval.
- Preserve the Phase 05 semantic light/dark tokens and shared UI primitives. No dummy features, fabricated ratings, unsupported claims or success placeholders.

## Verification
- Use temporary fixtures/profiles for file deletion, database migration and runtime checks. Never test against the owner's live data.
- Verify each implementation group with relevant regressions, then run TypeScript, the complete automated suite, build, binary checksums, sandboxed UI verification and `git diff --check`.
- Existing tests run inside Electron to match the native SQLite ABI. Local HTTP/RPC/torrent tests require localhost access. Request normal permissions if the execution sandbox blocks those checks; never disable Chromium sandboxing to pass them.
- Build before UI verification. Its screenshots/results default to `docs/phase05b-hotfix`; preserve historical Phase 05, 05A and 05B evidence.
- Distinguish fresh source/build/runtime checks from existing installer checks, CI packaging, and manual OS verification. Do not declare a phase complete without evidence for its acceptance criteria.

## Git and documentation
- No commit, push, stash, reset, history rewrite or release publication without explicit approval. Do not undo unrelated work. Avoid generated dependencies, bundles and installers in Git.
- Maintain `PROJECT_STATUS.md` as current verified status; keep architecture in `docs/ARCHITECTURE.md`, future phases in `docs/ROADMAP.md`, procedures in `docs/TESTING.md`, and dated changes/evidence in `docs/DEVELOPMENT_LOG.md`.
- Record remaining risks and blocked checks explicitly. Phase 05B specifically approves Electron 45.8.2 and better-sqlite3 13.2.0. Further dependency upgrades and system-level changes require separate approval.
