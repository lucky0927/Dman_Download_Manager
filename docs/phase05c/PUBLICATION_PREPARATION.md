# Phase 05C.2 — Privacy cleanup and commit approval gate

30 December 2026. **Prepared and staged; stop before commit/push pending explicit owner approval.** This report concerns a privacy/documentation follow-up, not a new application feature, runtime upgrade or UI redesign.

## Observed starting state

The workspace started clean at **e7082fc36649b5eb2dc165610f337ad63bd5279e** on main, tracking origin/main. A read-only live remote query confirmed that same SHA. This existing commit has the requested title, `Preserve Phase 05 stabilization and prepare Windows acceptance CI`, and includes all 206 files proposed in Phase 05C.1. It was already committed and pushed before this session; those actions were not performed here. The old readiness documents are retained with a current-state notice.

Consequently this session prepares a **follow-up** on e7082fc3. It does not stage the same 206 source changes again, amend an existing commit, reset the branch or rewrite history. The proposed new commit uses the exact title requested by the owner again. No new commit SHA exists yet and no new push/workflow was triggered here.

## Privacy cleanup

- Reviewed all 16 text files identified by the Phase 05C.1 audit. Replaced **134 absolute personal path occurrences** with portable placeholders; no personal home/source prefix remains in the publication text. [publication-audit.json](publication-audit.json) lists every file and count.
- `${WORKSPACE}` denotes the source checkout; `${RECOVERY_ROOT}` denotes the private recovery parent; `${USER_HOME}` denotes the operator's home; `${PHASE05B_EVALUATION_WORKSPACE}` denotes the earlier isolated evaluation checkout. These are documentation placeholders, not paths automatically expanded by JSON readers. Resolve them locally when following a procedure.
- Prepared anonymized publication copies at the four historical PNG paths: phase05/screenshots/new-download-{light,dark}.png and phase05b/screenshots/new-download-{light,dark}.png. The user explicitly approved deterministic ImageMagick editing. An opaque rectangle covers only the personal destination-path text; image metadata is stripped. Dimensions are unchanged and every decoded RGBA pixel outside the inclusive rectangle **(334,378)–(514,410)** is identical to the original. Each copy also passed OCR for the removed personal path. No generated UI or fabricated runtime evidence was substituted.
- A broader repeat OCR review found an additional Phase 05 dark screenshot with the same path split across OCR lines, missed by the earlier three-image audit. It received the same bounded redaction; the earlier audit remains a historical record, not the final count.
- Preserved original text/screenshots in a private recovery directory before editing, plus a full **256-file source archive/hash snapshot**, original HEAD/status/diff and private fresh test logs at `${RECOVERY_ROOT}/phase05c2-ou33bfo8`. Its root permissions are 0700. Earlier recovery archives remain untouched outside the repository. The private absolute-location mapping is not published.
- All existing 64-character recorded hash strings in the 16 text files were preserved during path normalization. Historical results, counts, stack frames, controlled error messages and technical findings remain intact. The JSON edits and three historical Markdown report edits were verified as exact path substitutions; new current-state sections are separately identified in status/development documents.
- Historical source/log/preservation hashes still describe the **original evidence bytes**, available in private recovery. They are not recalculated to pretend that anonymized copies are originals. Redacted PNG hashes necessarily differ and are recorded separately in the current audit; installer hashes do not change. Process IDs, timestamps and fixture ports needed to correlate the EPIPE/lifecycle evidence remain technical evidence.

**Existing remote history:** e7082fc3 already contains the original path-bearing evidence. A normal follow-up commit anonymizes the branch's current copies after an approved push but does not remove those older blobs from history. No history rewrite/deletion/force-push was attempted. Do not represent this preparation as erasing previously published workstation metadata.

## Reviewed staged inventory

The regenerated [COMMIT_FILES.txt](COMMIT_FILES.txt) contains **26 literal paths**: **23 modified tracked files and three new reports/records**. No application/configuration/test/dependency/binary/icon/license file is part of this follow-up.

| Group | Files |
| --- | --- |
| Historical text publication copies | 14 path-only report/JSON edits under docs/phase05b and docs/phase05b-hotfix |
| Historical screenshot publication copies | Four PNGs listed above |
| Current status/history | PROJECT_STATUS.md and docs/DEVELOPMENT_LOG.md, including path cleanup and dated Phase 05C.2 findings |
| Readiness/inventory | docs/phase05c/GIT_READINESS.md, CI_READINESS.md and COMMIT_FILES.txt; notices distinguish historical reports from current state |
| New current evidence | This report, publication-audit.json and publication-verification.json |

All 150 pre-existing non-documentation source/config/test/asset files match the session baseline, including App.tsx, Card.tsx and DownloadItemCard.tsx. Electron **45.8.2**, better-sqlite3 **13.2.0**, all **152 existing test definitions**, SQLite migrations **1–5**, bundled aria2 binaries, icons and licenses are preserved. No owner database/download was used. No dependencies were installed or upgraded.

Before staging, the entire candidate list was checked against the scope, ignore rules, current files, protected hashes and live branch. Only the literal inventory was added. The full staged diff was reviewed: exact path transformations for historical text, pixel-bounded PNG changes, and explicit current documentation/evidence updates. The staged name/status/stat outputs and complete binary diff are retained privately. Staged blob hashes were compared with the reviewed working copies, and no unstaged tracked changes were left behind.

## Repeated security and size audit

- node_modules/, release/, dist/ and dist-electron/ remain ignored and untracked. Database/WAL/SHM, environment/credential/key/container, private log and recovery/archive exclusion probes passed. No tracked or staged sensitive/generated path was found. Required bundled aria2 assets remain tracked and checksum verified.
- Reviewed current publication text for personal workstation names/paths, private-key blocks, common provider tokens, credential-labelled literals and authenticated URL patterns. No remaining personal workstation path or credential candidate was found. OCR reviewed all **21 historical screenshots**; no remaining owner-path/credential candidate was found. Metadata was stripped from the four edited PNGs. This is a scoped audit, not a guarantee against every possible secret format.
- Checked working/index file sizes, HEAD-only unpushed objects and all reachable Git blobs, including tool checkpoint refs. No blob/candidate reaches **50 MiB**. Largest remains the required Windows aria2 EXE at **5,649,408 bytes**. HEAD has no objects absent from remote-tracking refs; there is no large-file/history-rewrite requirement. Personal paths still present in historical Git blobs are the disclosed prior-publication limitation, not a false claim that current-copy scanning removed history.

## Actual verification before approval

| Check | Result |
| --- | --- |
| Installed-version Electron SQLite source rebuild | Passed, force_build=1 / exact installed Electron target |
| TypeScript | Passed |
| Complete automated suite | **152 passed /22 files**, zero failures/skips; definitions unchanged |
| Production build | Passed |
| Bundled binary SHA-256 and GPL notices | All three binaries and required licenses passed |
| Existing Phase 05B and hotfix installer hashes | Rechecked; all match existing records; no installer regeneration |
| Sandbox UI | Fresh retry: **37 assertions**, errors=[], application and outer command exit 0, forced=false, remaining=[] |
| Git whitespace | git diff --check and git diff --cached --check passed |
| Staged scope | Only the exact 26 reviewed literal paths; source/tests/assets unchanged |

The first extra UI attempt recorded all 37 assertions, no renderer errors and application exit 0, but the outer npm command returned 143. Its cause is not established; that attempt is retained and is **not** counted as overall command success. A fresh run of the same command in another private evidence directory completed with outer/application exit 0. No source or harness change was made between attempts. Existing PostCSS module-type and React test act warnings remain visible in private logs, not suppressed. Log hashes and both attempt outcomes are in [publication-verification.json](publication-verification.json).

These are fresh Linux source/build/runtime checks. The earlier 20 lifecycle cases, six packaged smoke scenarios and EPIPE 7→0 evidence remain prior hotfix results. No Windows test, MSVC build, NSIS generation or Windows runtime acceptance is claimed in this session. Expected Windows suite baseline remains **148 enabled tests and four existing Linux-only skips**; additional skips or failures require investigation.

## Exact proposed commands — not executed

Review [the current audit](publication-audit.json) and [literal inventory](COMMIT_FILES.txt) before approval. Staging is complete and authorized; **commit and push still require explicit approval**. Recheck the live remote immediately before any approved push. Stop if it changed; do not force-push or silently merge new work.

```sh
git ls-remote --heads origin main
git status --short
git diff --cached --check
git diff --cached --stat
git diff --cached --name-status
git diff --cached
git commit -m "Preserve Phase 05 stabilization and prepare Windows acceptance CI"
git push origin main
```

The expected remote before the proposed follow-up is **e7082fc36649b5eb2dc165610f337ad63bd5279e**. A successful approved push to main will automatically trigger the existing Cross-Platform Packaging workflow. No force-push, amend, tag, release creation/publication or independent workflow dispatch is proposed.

## GitHub Actions and Windows artifact handoff

GitHub CLI (`gh`) is unavailable locally. No installation/authentication change was attempted. No workflow run ID/URL, Linux/Windows job result or Windows artifact existence was verified here. This is an approval-gated preparation report; any run created by the already-published baseline is separate from a future privacy-cleaned commit's run.

After an approved push:

1. Open [Cross-Platform Packaging](https://github.com/lucky0927/Dman_Download_Manager/actions/workflows/package.yml). Select the push run whose **full commit SHA** matches the newly created follow-up commit. Record its run URL, numeric run ID and full SHA; do not choose by the duplicated commit title or product version alone.
2. Inspect **both Linux and Windows jobs**. Windows must show existing tool validation, npm ci, exact-target rebuild, checksums, TypeScript, expected suite result, NSIS packaging, package verification, hashing and upload. On failure record the failed step and relevant logs; report the actual cause before changing code/config. Do not treat a successful Linux job as a Windows pass.
3. In that run's Artifacts, confirm **downloadhub-win-x64** exists and contains an NSIS `.exe`, `SHA256SUMS`, and `.exe.blockmap` when generated. Also record the Linux job/artifact result. Nothing in this preparation asserts an artifact already exists.
4. Download/extract the Windows artifact into a fresh directory while signed into GitHub with repository read access. Verify **each SHA256SUMS entry**, including the EXE, using the PowerShell verification block in [CI_READINESS.md](CI_READINESS.md#download-after-approval-and-a-successful-windows-job). It parses the expected digest, uses Get-FileHash -LiteralPath -Algorithm SHA256, and fails on any mismatch. Record the actual fresh NSIS filename, bytes and SHA-256; do not copy a Linux or older build's hash. A checksum is not a publisher signature.
5. Run [WINDOWS_TEST_PLAN.md](WINDOWS_TEST_PLAN.md) on an isolated Windows 11 test account/VM. Packaging success does not establish startup, persistence, download integrity, security, native dialogs/tray, upgrade/uninstall preservation, graceful cleanup or Windows supervision acceptance.

## Remaining blockers

Explicit owner approval for this staged follow-up commit/push and its CI consequence; review of the already-published-history limitation; exact-commit CI monitoring/results and artifact/hash confirmation; Windows 11 manual acceptance; Windows graceful-supervision qualification; Linux distro/library/fallback/FUSE/Wayland/native desktop qualification. No additional feature work or UI redesign is part of this preparation.
