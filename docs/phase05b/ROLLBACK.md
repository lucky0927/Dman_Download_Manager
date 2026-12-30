# Phase 05B recovery and rollback

Durable baseline: `/home/ravana/DownloadHub-recovery/phase05b-20261228-883dxaqz`.
Isolated evaluation: `/home/ravana/Projects/DownloadHub-phase05b-evaluation-8uasans8`.

The recovery directory is outside the repository and temporary directories. `source.tar.gz` contains all 154 tracked/untracked baseline files, including the exact manifest and lockfile. `source-sha256.json` records each original source hash; `git-status.txt`, `git-diff.patch` and `git-head.txt` preserve the original dirty state. `recovery-sha256.json` hashes the source archive, patch, Electron binary, native addon and main/preload bundles. `known-good/node_modules`, `known-good/dist`, `known-good/dist-electron` and `known-good/release` preserve the Electron 33 dependency/native runtime and known build/installers. `original-workspace-node_modules` additionally retains the actual former workspace dependency directory after the verified Electron 45 tree was adopted. `phase05a-recovery` retains the complete previous Phase 05A recovery directory. `RECOVERY.md` explains the original snapshot layout.

The snapshot predates Phase 05B changes and preserves the owner's 49 modified tracked and 46 untracked files at HEAD c2b72d8b. No Git reset, stash, commit or history rewrite is needed or authorized.

## Procedure

1. Stop DownloadHub cleanly. Preserve all newer working edits and create a new recovery copy before any rollback. Do not overwrite the current working directory wholesale.
2. Extract source.tar.gz into a new, empty recovery workspace. Validate its file hashes against source-sha256.json. Compare only Phase 05B-modified files against current files; retain intervening owner edits. Restore individual files only after reviewing that comparison.
3. Use the preserved known-good/node_modules together with the matching old manifest/lockfile in that separate workspace. It includes the matching Electron 33 binary and SQLite 12 Electron ABI 130 addon. Use known-good/dist and dist-electron together, or build from matching recovered source. Never mix the new addon with the old runtime.
4. Use a disposable profile or a validated pre-upgrade SQLite-consistent backup. **Do not open a database modified by SQLite 3.54.1 with the older SQLite runtime.** Keep the newer profile and its WAL untouched; restoring an older application is not authorization to discard newer records. Data rollback requires a separately verified export/restore procedure.
5. Verify source/native/binary hashes, typecheck, tests and a sandboxed isolated-profile launch. Electron 33 is EOL and is only an emergency development fallback, never the public-release target.

The baseline compatibility fixture was generated under Electron 33 through SQLite online backup while WAL records were committed. Only an exclusive clone was opened by Electron 45. The baseline fixture hash and exact rows are in sqlite-baseline.json; sqlite-upgrade-results.json records preservation/integrity/FK/rollback/restart results. Neither fixture uses the owner's data.

Do not remove recovery directories or prior release artifacts automatically. No live user database or download was read, modified, replaced or deleted during this evaluation.
