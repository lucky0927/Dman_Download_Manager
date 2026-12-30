# Phase 05C.1 — CI readiness

**Phase 05C.2 update:** baseline commit e7082fc36649b5eb2dc165610f337ad63bd5279e was already published when privacy preparation began. Its Actions results/artifacts have not been inspected in this session. The privacy follow-up is awaiting a separate commit/push approval; no new workflow was triggered. Statements below about uncommitted state or absent Windows hashes describe Phase 05C.1's verification boundary, not proof of current remote job/artifact absence. Current instructions/results: [PUBLICATION_PREPARATION.md](PUBLICATION_PREPARATION.md).

Reviewed 30 December 2026. Configuration is prepared for an approved push; no workflow was dispatched. Windows execution and Windows 11 acceptance remain pending.

## Locked toolchain

| Component | Finding |
| --- | --- |
| Host Node | Workflow selects Node 22. Every declared Node engine in all 682 lockfile package entries accepts 22.12.0 and 22.24.0. Use at least 22.12.0; Node 22.0 is insufficient. Local execution used installed Node 24.20.0, not Node 22. |
| Electron | Exact 45.8.2 in manifest/lock/installed tree; runtime ABI 150, Node-API 10. Host Node's ABI is not the rebuild target. |
| SQLite | Exact better-sqlite3 13.2.0; binding.gyp targets Node-API 10, C++20. Migrations remain 1–5. |
| Source rebuild | Existing @electron/rebuild 4.2.1, node-gyp 12.4.0, node-abi 4.43.0. Script derives the installed Electron version, checks its exact pin, passes buildFromSource/force and GYP_DEFINES force_build=1. The latter prevents SQLite 13's bundled prebuild from turning compilation into a no-op. |
| Builder | Existing 25.1.8. npmRebuild=false deliberately avoids its nested older rebuild/node-gyp 9.4.1. Package scripts explicitly rebuild first; do not remove that ordering. |
| Windows tools | Runner windows-2022 supplies VS 2022 C++ tools, Windows SDK and Python 3.12. Python >=3.12 needs node-gyp >=10; the explicit rebuild uses 12.4.0. No global node-gyp, Python module or npm dependency installation was added. |

Engine compatibility is a static check, not proof of a fresh Node 22 npm ci or Windows compiler run. Electron/native modules must be rebuilt for the Electron target, as explained by [Electron](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules). Python/compiler requirements come from [node-gyp](https://github.com/nodejs/node-gyp#installation); the selected runner's existing components are listed in the [runner manifest](https://github.com/actions/runner-images/blob/main/images/windows/Windows2022-Readme.md). Runner patches remain mutable; preflight output records what CI actually finds.

## Configuration changes applied after explanation

1. Replace windows-latest with windows-2022 and select GYP_MSVS_VERSION=2022. This avoids following latest's moving Visual Studio generation while using the documented C++20 toolchain. A Server 2022 build is not Windows 11 runtime acceptance.
2. Validate existing Python 3.12, VS 2022 x86/x64 C++ tools and SDK headers before npm ci. Export the resolved Python path via GITHUB_ENV as NODE_GYP_FORCE_PYTHON. Paths containing spaces stay PowerShell arguments, not shell fragments. Missing tools fail; nothing is installed by this preflight.
3. Split checksum/type/test commands into separate steps on both platforms. PowerShell otherwise can return the final successful command's exit code after an earlier native command failed.
4. After packaging and package verification, generate release/SHA256SUMS with scripts/hash-installers.mjs. Upload it with installers; fail artifact upload when no files are found. The script streams SHA-256, requires EXE on Windows and both DEB/AppImage on Linux, includes blockmaps when present, ignores directories/symlinks/unrelated files, sorts filenames, rejects unsafe names and refuses an existing manifest. It must run in a fresh build directory: clean hosted checkouts provide this. Local reruns must select a new output directory, never mix old installers.
5. Limit workflow token permission to contents:read. Packaging still uses --publish never; no release/upload-to-Releases step was added. Actions versions and all npm dependencies are unchanged.

The existing Linux-only ephemeral SUID chrome-sandbox setup remains intact; no sandbox disable flags were added. The Linux runner and apt dependency list are unchanged.

## Windows package and script inspection

- package:win uses npm run, Node scripts and Builder's --win nsis --x64; it contains no POSIX environment assignment. run-vitest.mjs spawns the Electron executable directly, sets ELECTRON_RUN_AS_NODE in its environment and uses the repository cwd. Native SQLite tests therefore run in Electron, not host Node.
- Node launch/build utilities use path.join/resolve, fileURLToPath and argument arrays. Windows aria2 selection uses aria2c.exe; the bundled upstream x64 EXE is 5,649,408 bytes and matches its checked-in SHA-256. Icons, COPYING, LICENSE.OpenSSL, AUTHORS and source notice remain included. No binary/license change occurred.
- Builder keeps asar=true and explicitly unpacks better-sqlite3. verify-package.mjs requires the unpacked build/Release/better_sqlite3.node, Windows aria2 hash, icons/licenses and a nontrivial NSIS EXE. The complete test suite loads the root rebuilt native module. Actual installed native loading remains a Windows acceptance gate.
- NSIS remains assisted, per-user by default, allows an installation directory choice, and sets deleteAppDataOnUninstall=false. Signatures/certificates are not configured; acceptance should record the actual signature/SmartScreen behavior without disabling protection. No signed-installer claim is made.
- verify-package's dpkg-deb/sh/tar branches only run when linux-unpacked exists. Fresh Windows CI contains only win-unpacked. Do not point Windows verification at a mixed historical Linux/Windows release directory.
- smoke:linux intentionally uses POSIX syntax and runs only in the Linux job. verify-epipe, sqlite upgrade and lifecycle developer commands require the documented Electron Node mode; they are not Windows CI acceptance steps.

## Linux supervisor and platform-specific tests

verification-process.mjs uses Xvfb only on Linux; verification-host.mjs guards /proc enumeration, X11 environment changes and negative process-group killing by platform. Importing the helper in Windows tests does not start it. Four existing process-ownership tests explicitly run only on Linux because their fixtures use /bin/sh, POSIX signals and process groups. The other six hotfix tests remain enabled on Windows. Expected baseline: **152 passed on Linux; 148 enabled plus four Linux-only skips on Windows**, subject to actual CI results. All 152 definitions are retained; none was disabled for this task.

Do not use this supervisor as proof of graceful Windows shutdown. Its stop path calls child.kill('SIGTERM'), which [Node documents as abrupt termination on Windows](https://nodejs.org/api/child_process.html#subprocesskillsignal), and descendant enumeration is Linux-only. The fd-3 lifetime pipe also needs Windows validation. The workflow does not invoke the supervisor on Windows; manual acceptance uses normal application/tray Quit and verifies the entire owned process tree. Windows automatic parent-loss supervision requires a separately tested graceful control channel/process ownership implementation before claiming parity. Normal launches do not set the verification-only fd environment variable.

Linux CI installs system aria2. Existing startup fallback can make tests/smoke pass even when the bundled libaria2's libxml2.so.16 is unavailable. Such a result verifies fallback, not bundled-binary portability. [Linux assessment](LINUX_PORTABILITY.md) explains the distinction.

## Actual local verification

Fresh installed-version source rebuild passed. TypeScript, **152 tests /22 files**, production build and all three binary checksums/licenses passed. Six isolated hash-script checks passed (both target formats/known digest/spaced filenames/unrelated-file exclusion; existing-manifest preservation on each platform; missing-installer failure; symlink rejection). Workflow YAML parsed locally; Windows PowerShell/MSVC execution was not available. A fresh sandboxed Linux UI run passed **37 assertions**, errors=[], application exit 0, forced=false, remaining=[]. No live Electron/DownloadHub/aria2/Xvfb candidates remained. git diff --check passed. Details and log hashes: [verification.json](verification.json).

The fresh in-memory native probe reports Electron 45.8.2, embedded Node 24.24.0, ABI 150, Node-API 10 and SQLite 3.54.1. Existing PostCSS module-type and React test act warnings remain visible in the logs; no configuration was changed to suppress them.

The previous 20 lifecycle cases, six packaged scenarios and EPIPE 7→0 evidence remain historical Phase 05B.1 results; this task did not rerun all packaging/lifecycle scenarios or regenerate installers. Application source, package.json/lock, tests, migrations, assets and binaries match the pre-task recovery snapshot.

## Download after approval and a successful Windows job

1. An approved push to main automatically runs Cross-Platform Packaging. No separate dispatch is needed. Open [repository Actions](https://github.com/lucky0927/Dman_Download_Manager/actions/workflows/package.yml), select the run for the exact newly approved commit and inspect the Windows job's rebuild/tests/package/hash/upload steps. A previous c2b72d8b run does not contain this working tree.
2. Sign in with repository read access. Download the run's **downloadhub-win-x64** artifact and extract its ZIP into a new test directory. Check both the run commit and artifact name; do not use an old installer merely because it says 1.0.0. See [GitHub artifact instructions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts).
3. Optional CLI download, only after approval/run existence: `gh run download RUN_ID --repo lucky0927/Dman_Download_Manager --name downloadhub-win-x64 --dir NEW_EMPTY_DIRECTORY`.
4. Verify every SHA256SUMS line, including the EXE, before executing. In PowerShell in the extracted directory:

```powershell
Get-Content .\SHA256SUMS | ForEach-Object {
  if ($_ -notmatch '^([a-f0-9]{64})  (.+)$') { throw 'Malformed manifest' }
  $expected = $Matches[1]
  $name = $Matches[2]
  if ($name -match '[/\\]' -or $name -eq '..') { throw 'Unsafe manifest path' }
  $actual = (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($actual -ne $expected) { throw "Checksum mismatch: $name" }
  "Verified $name"
}
```

SHA-256 binds files to the selected build's manifest; it is not a publisher signature. Windows installer hashes do not exist yet and must come from that fresh run. Then execute [the Windows plan](WINDOWS_TEST_PLAN.md), keeping evidence local until reviewed.
