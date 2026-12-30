# Phase 05C.1 — Git readiness and approval report

**Phase 05C.2 update:** e7082fc36649b5eb2dc165610f337ad63bd5279e was already on main/origin/main when the next session began, containing the 206-file commit described below. The historical report is retained; it no longer describes current unstaged/uncommitted state. Personal-path publication copies have now been anonymized and a new follow-up inventory replaces COMMIT_FILES.txt. Use [PUBLICATION_PREPARATION.md](PUBLICATION_PREPARATION.md) and [publication-audit.json](publication-audit.json) for the current approval gate. No further commit/push was executed.

30 December 2026. Preparation is complete; **nothing has been staged, committed, pushed or published and no Actions run was triggered**. The commands below are proposals for owner approval. Windows/platform release acceptance remains pending.

## Repository and recovery

- Current branch: main. HEAD and origin/main: c2b72d8bdfba07435da4d055715489d3242013de. Tracking comparison is 0 ahead/0 behind; read-only git ls-remote also confirmed that exact live remote main. Remote fetch/push URL: https://github.com/lucky0927/Dman_Download_Manager.git. No fetch or ref rewrite was needed.
- Initial status matched the report exactly: **57 modified tracked /139 untracked files**, counted using git status --porcelain=v1 -uall. There were 108 tracked paths and 247 distinct existing source/evidence/assets/config files in the snapshot.
- Final proposed status: **58 modified tracked /148 untracked files**, all unstaged. The extra tracked modification is .gitignore. Nine additions are the hash script and eight Phase 05C report/inventory/evidence files. The inventory below includes all earlier owner work; it is not merely this session's small delta.
- Recovery: `~/DownloadHub-recovery/phase05c-x8_qtg5i/` contains the 247-file source archive, original dirty diff/status/inventory and per-file SHA-256. Earlier recoveries/dependencies/installers remain intact. No local file or Git history was deleted to resolve this audit.

## Exact proposed commit inventory

[COMMIT_FILES.txt](COMMIT_FILES.txt) is the sorted literal-path inventory: **206 pending files**, 58 tracked modifications plus 148 untracked additions. It includes itself. Review the earlier owner's changes as part of the same proposed commit; this task preserved them but is not a fresh line-by-line functional review of every earlier phase.

| Group | Proposed contents |
| --- | --- |
| Runtime/backend | Pending electron/main and service fixes, data ownership/settings services, EPIPE diagnostics and lifetime watcher. Preserve privileged main architecture and existing security contracts. |
| Renderer/UI | Pending src changes/shared UI primitives, public/theme-init.js, index.html and Tailwind changes, including the owner's App.tsx. No application or renderer bytes changed in Phase 05C.1. |
| Tests | All pending existing/Phase 05/05A/05B/hotfix tests, test helpers and isolated EPIPE fixture; all 152 test definitions retained. |
| Build/CI/config | Existing package.json/package-lock pins, Builder configuration, workflow, ignore rules and build/verification scripts; new scripts/hash-installers.mjs. |
| Documentation | AGENTS.md, PHASE05_PLAN.md, README/status, architecture/roadmap/testing/development log and historical Phase 05/05A/05B/hotfix reports/results/screenshots; new Phase 05C documents, audit and verification records. Known personal metadata is disclosed below. |

Required binaries, icons and licenses are already tracked and unchanged: resources/bin/linux/aria2c, libaria2.so.0, resources/bin/win32/aria2c.exe, checksum/provenance records, resources/icons and resources/licenses/aria2. They stay in the repository even though unchanged files do not appear in a pending-change inventory. No Git LFS migration or binary replacement is required by measured sizes.

## Excluded local material

node_modules/, release/, dist/ and dist-electron/ are ignored and have no tracked files. *.log remains ignored. All recovery archives/private verification logs and profiles remain local, outside this proposed commit. New ignore rules cover database files/sidecars (*.db, *.sqlite, *.sqlite3 and WAL/SHM), .env/.env.* (explicit example/sample exceptions), private-key/certificate-container extensions, root recovery directories and root archive extensions. No current candidate was silently removed by these new rules. Fixture databases must continue to use temporary directories; any intentional future source fixture needs explicit review rather than blanket force-add.

Never add the local release installers, full profiles/cookies, session RPC secrets, database contents, recovery source archives or raw private logs. Do not use git add -f, git add . or a push --all/--mirror to bypass this inventory. Ignore rules prevent new accidental staging; they do not protect a file already tracked, so the tracked-file audit was performed independently.

## Oversized files and sensitive evidence

- Largest working candidate and reachable Git blob: required Windows aria2 EXE, **5,649,408 bytes**; Linux libaria2 is 4,229,504 bytes. No working candidate or reachable blob is >=50 MiB, therefore none reaches GitHub's 100 MiB file limit. HEAD has zero objects absent from remote-tracking refs. All reachable objects, including tool-owned refs/codex checkpoint refs, were also size checked. Those private checkpoint refs are not part of the proposed main push; do not publish them with --mirror.
- No tracked or proposed database, WAL/SHM, credentials/environment file, private log, recovery archive or generated dependency/build/install directory was found. Binary/license checks passed. Filename and text scans found no private-key headers, known credential token patterns or suspicious literal credential assignments; this is a scoped repository audit, not a guarantee against every possible secret format.
- Historical JSON/Markdown evidence was reviewed for URLs, authentication labels, owner data and local paths. It describes generated fixtures/process IDs/ports, controlled faults and artifact hashes. No real download payload, owner DB content, cookie/header capture or authentication token was identified.
- **Known personal metadata:** 16 text files contain absolute local home/recovery/source paths; three PNGs show the owner's Downloads path: docs/phase05/screenshots/new-download-light.png and docs/phase05b/screenshots/new-download-{light,dark}.png. OCR covered all 21 historical screenshots; the flagged UI was visually inspected. Local process timestamps/PIDs and ephemeral ports also occur in historical evidence. These are not credentials, but they expose workstation metadata.
- The proposed inventory currently includes that historical evidence, with these disclosures explicit for the owner's publication decision. Do not describe it as anonymized. If the owner wants anonymized publication, prepare reviewed public copies/redactions in a separate follow-up and regenerate the inventory before staging; preserve the original evidence. No historical evidence was silently altered or deleted.

[audit.json](audit.json) records exact path disclosures, size results and final inventory counts. Log hashes and actual fresh check results are in [verification.json](verification.json). Private raw logs and screenshot OCR text stay in recovery and are not in the commit list.

Size thresholds were compared with [GitHub's documented file limits](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github).

## Changes made in this task

Only four pre-existing files differ from the recovery snapshot: .github/workflows/package.yml, .gitignore, PROJECT_STATUS.md and docs/DEVELOPMENT_LOG.md. Nine source/report/evidence additions are listed above. All other original 243 files, including manifest/lock, every application/test/UI file, icons, binaries and historical evidence, remain byte-identical. There were no dependency/action upgrades, schema changes or installer rebuilds. Existing hotfix AppImage/DEB hashes were independently rechecked and match their records.

## Verification and remaining gates

Fresh installed-version source rebuild, TypeScript, **152 tests /22 files**, production build, all three binary checksums/licenses, six isolated checksum-script checks, workflow YAML parsing, **37 sandboxed Linux runtime assertions** and git diff --check passed. Runtime exit 0, no forced cleanup, no renderer errors or surviving relevant application processes. No owner live data was opened. See [CI readiness](CI_READINESS.md) for precise limitations.

Remaining gates: owner review of this full dirty-tree inventory and the known metadata disclosure; approved Git/CI action; actual Node 22 clean install and Windows MSVC/NSIS job; fresh Windows installer/hash; Windows 11 manual acceptance; Windows supervisor parent-loss parity; Linux bundled-library/fallback, distro/FUSE/Wayland/native desktop qualification. There is no newly available Windows installer to download before an approved successful build.

## Proposed commands — execute only after approval

These commands intentionally stage the reviewed inventory, including earlier owner work. Re-audit if files or the inventory changed since this report. First run the read-only checks and inspect the diff; approval must cover the disclosed historical metadata or an approved redacted inventory. The file list uses literal pathspecs to prevent wildcard interpretation.

```sh
git status --short --untracked-files=all
git diff --check
git diff --stat
git --literal-pathspecs add --pathspec-from-file=docs/phase05c/COMMIT_FILES.txt
git diff --cached --check
git diff --cached --stat
git diff --cached --name-status
git diff --cached
git commit -m "Preserve Phase 05 stabilization and prepare Windows acceptance CI"
git push origin main
```

Inspect staged files before committing. If anything is unexpected, stop and review; no stash/reset/history rewrite is part of this procedure. The explicit push to main triggers the configured packaging workflow automatically; approval to push must include that CI consequence. No tag/release creation or publishing command is proposed. Download **downloadhub-win-x64** from the approved commit's successful Windows job and verify SHA256SUMS using [the download instructions](CI_READINESS.md#download-after-approval-and-a-successful-windows-job), then follow [Windows acceptance](WINDOWS_TEST_PLAN.md).
