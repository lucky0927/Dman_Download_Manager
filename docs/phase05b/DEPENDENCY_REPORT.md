# Phase 05B dependency and compatibility report

Assessment: 28 December 2026. Approved exact targets: Electron **45.8.2**, better-sqlite3 **13.2.0**. Application version stays 1.0.0. No unrelated direct dependency was upgraded.

## Official evidence

- [Electron 45.8.2 release](https://releases.electronjs.org/release/v45.8.2): latest stable at verification; Chromium 156.0.8078.159, Node 24.24.0, V8 15.6.75.113-electron.c7ba4130c1049e77.
- [Official schedule](https://releases.electronjs.org/schedule): branches 43, 44 and 45 supported; 45 tentative EOL 27 April 2027. Electron 33 is EOL. Version 46 remains prerelease; it was not installed.
- [Electron GitHub release](https://github.com/electron/electron/releases/tag/v45.8.2): Linux x64 and Windows x64 archives and upstream checksums exist.
- [better-sqlite3 13.2.0 release](https://github.com/WiseLibs/better-sqlite3/releases/tag/v13.2.0) and exact npm registry metadata were checked before installation. The [13.0 major release](https://github.com/WiseLibs/better-sqlite3/releases/tag/v13.0.0) migrated to Node-API; inspected 13.2.0 binding.gyp selects Node-API 10 and C++20, and its package contains platform prebuilds. APIs used by DownloadHub remain covered by existing declarations.
- Exact npm package metadata: [Electron](https://registry.npmjs.org/electron/45.8.2), [SQLite](https://registry.npmjs.org/better-sqlite3/13.2.0). Electron requires host Node >=22.12.0; SQLite >=22. Runtime Node 24.24.0 satisfies Node-API 10. Electron module ABI is 150 (baseline 130).

| Component | Baseline | Phase 05B |
| --- | --- | --- |
| Electron | 33.4.11 installed; ^33.2.1 manifest | 45.8.2 exact |
| better-sqlite3 | 12.11.1 installed; ^12.11.1 manifest | 13.2.0 exact |
| @electron/rebuild | 4.2.1 | unchanged |
| electron-builder | 25.1.8 | unchanged |
| React / Vite / Tailwind / Zustand / TypeScript / Vitest | existing lockfile | unchanged |

The lockfile changes only the two approved packages and their necessary dependency subtrees. New dependencies belong to Electron's binary downloader and SQLite's Node-API binding. Unused old subtree entries are removed by npm. Existing `esbuild@0.25.12` allowScripts permission remains; Electron permission now matches `electron@45.8.2` exactly. Initial evaluation used `npm install --ignore-scripts --no-audit --no-fund` in a sibling workspace, then explicitly fetched the pinned Electron binary and rebuilt SQLite.

## Build tooling

Host toolchain: Python 3.14.10, GNU C++ 16.2.0, Make 4.4.1, glibc 2.43; Node 24.x satisfies package engines. Shell initialization selects Node 24.20.0/npm 12.1.0 in the original workspace and Node 24.22.2/npm 12.2.0 in the isolated sibling; neither host runtime is the addon target. Both installed node-abi maps (rebuild 4.2.1 and Builder's rebuild 3.6.1) recognize Electron 45.8.2 as ABI 150. No tool installation was needed. Windows MSVC/Wine are unavailable locally; Windows native compilation remains a CI/Windows task.

`scripts/rebuild-electron.mjs` checks the installed Electron against the exact manifest pin, fetches its binary if absent (Electron 42+ lazy installation), and invokes existing rebuild 4.2.1 with source compilation and Electron headers. `GYP_DEFINES=force_build=1` is necessary: SQLite 13's binding.gyp otherwise makes rebuilding a no-op when a prebuild exists. Its loader prefers build/Release over bundled prebuilds. Packaging scripts always run this rebuild; Builder's redundant internal rebuild is disabled with npmRebuild:false. Publish remains disabled in all package commands. Build logs/configuration and native-load results establish the actual target rather than merely trusting a host-Node load.

## Breaking-change review, Electron 34–45

Reviewed the [official breaking-change history](https://www.electronjs.org/docs/latest/breaking-changes/) and the version-pinned upstream document. Source inspection covered main startup, IPC, preload, browser factory/wrapper/session, tray, launchers and package checks.

| Major | Applicable assessment / action |
| --- | --- |
| 34 | Windows fullscreen hides menu bar; frameless application has no dependent menu behavior. Windows manual QA remains. |
| 35 | console-message now puts details on its first event argument; verification harness migrated. Native dialogs use no unsupported hidden-file behavior. No service-worker/session preload/filtered webRequest dependency. |
| 36 | app.commandLine switches set before ready. GNOME GTK4 default and Linux dialog path behavior need actual desktop QA. No extension, printer, bitmap or removed storage quota API usage. |
| 37 | No utilityProcess API, null protocol session or all-workspaces dependence. WebUSB/serial remain denied by permission handlers. |
| 38 | No removed Ozone/desktop environment variables, plugin-crashed or deprecated frame lookup usage. Crash handling uses render-process-gone. |
| 39 | Popups are denied and converted to managed tabs; popup resize change does not grant native windows. No host-rules, shared-texture or desktop-capture usage. |
| 40 | Renderer uses browser clipboard APIs; no Electron clipboard module. macOS dSYM is outside target scope. |
| 41 | PDF viewer now shares WebContents; no logic counting PDF WebContents. No cookie-change dependence or authenticated credential handoff. Generic remote browsing remains subject to site/manual PDF QA. |
| 42 | Electron has lazy binary download; explicit rebuild prepares the pinned runtime. No removed clearStorageData quotas, offscreen rendering or macOS image/notification usage. |
| 43 | NativeImage bitmap normalization not used; no showHiddenFiles flag. Linux rounded corners/window controls and dialog defaults require native desktop QA. |
| 44 | Linux x64/Windows x64 targets retained; removed 32-bit targets and macOS 12 are outside supported targets. Unity is no longer a supported desktop environment. No Electron renderer clipboard, client certificate callback or net.request frame-destination use. ANGLE packaging validated through fresh artifacts/runtime. |
| 45 | Sandboxed preload imports only electron and uses supported process.platform/process.versions; emitted bundle audited for removed Buffer/events/timers/url/setImmediate shims. Native EventEmitter on/removeListener pattern remains supported. Subframe Node integration stays disabled. No capture/tracing/safeStorage dependence. Storage access remains restricted. Native addon stays outside ASAR. All windows remain sandboxed. |

The older deprecated direct WebContents history calls were migrated to navigationHistory. The managed test interface keeps its stable methods, while a new adapter regression rejects use of deprecated Electron methods. WebContentsView, popup/download handling, bounds/visibility, browser session partition and crash cleanup retain the existing architecture. No security setting or IPC contract was relaxed.

See [verification](VERIFICATION.md) for executed checks and remaining platform limits.

## Linux portability limits

`linux-symbol-requirements.json` records inspected symbol versions. This host-built SQLite addon requires GLIBC 2.38 and GLIBCXX 3.4.31; the preserved bundled aria2 library already requires GLIBC 2.38 and GLIBCXX 3.4.32. These local artifacts therefore cannot certify older distributions such as Debian 12 or Ubuntu 22.04 with older glibc. AppImage extraction does not remove glibc requirements. Validate actual target distro releases and consider a separately scoped compatible build baseline; no system library or bundled binary was changed here. Symbol inspection is a lower-bound diagnostic, not a complete dependency compatibility proof.

Builder's first isolated DEB attempt could not infer project homepage without Git metadata. Explicit homepage now matches the existing Git remote. Packaging was retried with the already verified bundles/native addon and no dependency change. Builder's generic postinstall/rebuild advice was deliberately left unapplied: this project performs explicit exact-version source rebuilds.
