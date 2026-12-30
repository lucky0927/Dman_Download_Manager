# DownloadHub

DownloadHub is an Electron desktop download manager for Windows 10/11 and Linux (Kali, Debian and Ubuntu), using React, TypeScript, SQLite and aria2. Electron is pinned to 45.8.2 and better-sqlite3 to 13.2.0. Current release-readiness and platform evidence are tracked in [PROJECT_STATUS.md](PROJECT_STATUS.md).

Implemented features include direct HTTP/HTTPS/FTP downloads, queue and transfer controls, torrent/magnet downloads, an isolated multi-tab browser, bookmarks/history, scheduling, tray integration and bandwidth profiles. Browser links requiring login cookies/headers may not transfer successfully to aria2. There is no browser-extension bridge, plugin host, automatic updater or site-specific video extractor yet.

## Development

Existing installations can use `npm run dev`. For a fresh environment, install the locked dependencies with `npm ci`, then run `npm run rebuild:electron` before running tests or the desktop app. These commands install dependencies/rebuild the native addon; agents must obtain approval first. Node 22 is used by the current CI workflow. The native SQLite addon must target the installed Electron runtime rather than the host Node ABI. The rebuild script derives the exact installed target and forces SQLite 13 source compilation; Electron 42+ downloads its pinned binary on first require during this step.

```sh
./node_modules/.bin/tsc --noEmit
npm test
npm run build
npm run verify:checksums
```

See [testing procedures](docs/TESTING.md) for sandboxed UI verification, isolated profiles, packaging and manual platform checks. Tests run in Electron's Node mode and need localhost listeners. Do not disable Chromium sandboxing to make checks pass.

## Project guidance

- [Architecture and persistence](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Development log](docs/DEVELOPMENT_LOG.md)
- [Agent development rules](AGENTS.md)
- [Phase 05B Electron upgrade assessment](docs/PHASE05B_ELECTRON_UPGRADE.md)

Application data belongs under Electron's userData directory. `DOWNLOADHUB_USER_DATA_DIR` or `--user-data-dir` selects a separate profile. Do not delete a profile or copy a live SQLite `.db` file without its committed WAL state. DownloadHub's one-time legacy migration uses a validated SQLite snapshot and retains the original database.

Fresh EPIPE hotfix artifacts and verification are recorded in [docs/phase05b-hotfix/VERIFICATION.md](docs/phase05b-hotfix/VERIFICATION.md), using `release/phase05b-hotfix/`. Earlier Phase 05B artifacts under `release/phase05b/` are retained for diagnosis and have a known verification-lifecycle/EPIPE defect. Earlier files directly under `release/` remain historical. Nothing has been published. Windows packaging and native desktop QA remain pending. Bundled aria2 provenance and license notices are in [resources/bin/README.md](resources/bin/README.md) and `resources/licenses/aria2/`.
