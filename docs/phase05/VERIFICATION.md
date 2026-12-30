# Phase 05 verification

Checked on Linux on 28 December 2026. The original four HTML prototypes were inspected before implementation; their static example values were not imported into application state.

## Reproduce

```sh
npx tsc --noEmit
npm test
npm run build
npm run verify:checksums
npm run verify:ui
```

The tests start localhost HTTP, aria2 RPC and torrent peers. `verify:ui` launches the actual production app in Electron, using Xvfb on Linux without a display. It requires a working Chromium sandbox and the existing Electron-compatible SQLite addon. It never disables the sandbox. All runtime fixtures, downloads, settings and SQLite records use a fresh temporary profile. Screenshots and `runtime-results.json` are refreshed by this command. Build before running it.

## Results

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Passed, zero TypeScript errors |
| `npm test` | Passed: 16 files, 103 tests, including 15 Phase 05 UI/behavior checks |
| `npm run build` | Passed: renderer, Electron main and preload bundles |
| `npm run verify:checksums` | Passed: three bundled aria2 assets and GPL license files |
| `npm run verify:ui` | Passed: 32 runtime assertions, including all 13 routes in both themes; no captured application/CSP errors |
| `git diff --check` | Passed |

The renderer build outputs are `index-dy7sHjLs.css` (41.63 kB) and `index-CzJL_eZb.js` (426.49 kB); Electron main is 155.70 kB and preload is 6.20 kB. The intentionally external theme bootstrap is copied to `dist/theme-init.js` and runs before the module bundle.

Runtime actions use actual IPC and backend state: a 262,144-byte local HTTP file is submitted through the New Download form, downloaded by aria2 and SHA-256 verified; scheduling saves the custom filename; WebContentsView navigates to a local page, adds a bookmark and opens its drawer. Both the privileged renderer and browser view retain sandboxing, context isolation and disabled Node integration. Theme choice survives renderer reload. The full runtime action record is in [runtime-results.json](runtime-results.json).

The automated suite also exercises real HTTP progress, pause/resume, recovery/concurrency, local torrent-file submission, BEP-10 magnet metadata/payload download, scheduler dispatch/restart persistence, browser isolation, SQLite preservation, IPC security, bandwidth/tray services and cross-platform packaging rules. It runs with authorized localhost access; restricted network binding produces `EPERM` and is not a valid integration-test environment.

Existing development output includes React `act(...)` warnings in older UI tests, a PostCSS package module-type warning during build, and Electron 33 navigation deprecation notices. These did not fail the checks.

## Reference comparison

| Element | Reference | Implementation |
| --- | --- | --- |
| Sidebar | 256px, grouped pill navigation | 256px, collapsible; all existing destinations retained |
| Main heading | 26px / 34px, −0.3px tracking | Dashboard and New Download match |
| Dashboard metrics | Four pastel cards, 18px radius, 20px padding/gap | Same palette, proportions and spacing; live backend values |
| Analytics | Storage donut beside seven pill bars | Record-derived donut, completed-volume bars and live throughput view |
| New Download | 896px form, 24px radius, 24–32px padding, eight categories | Same form structure; actual download/scheduler options |
| Light surfaces | `#F2F8F7`, `#EAF3F1`, `#FFFFFF` | Shared semantic tokens |
| Dark surfaces | `#111215`, `#16171B`, `#1C1D22` | Shared semantic tokens |
| Primary accents | Teal, mint and lime | Teal light-theme CTA; mint dark-theme CTA; lime success/speed |

The desktop shell adds native window controls and the existing transfer/profile status bar. Charts show zero when the temporary profile has no data. More application destinations require a scrolling sidebar at smaller window heights. No reference sample tasks or statistics are used to fill empty space.

## Screenshots from the running app

| View | Dark | Light |
| --- | --- | --- |
| Dashboard | [Dark dashboard](screenshots/dashboard-dark.png) | [Light dashboard](screenshots/dashboard-light.png) |
| New Download | [Dark form](screenshots/new-download-dark.png) | [Light form](screenshots/new-download-light.png) |

Additional evidence: [1024 × 680 window](screenshots/dashboard-light-1024.png), [real completed download](screenshots/dashboard-light-completed.png), [embedded browser](screenshots/embedded-browser-light.png).

## Limits

Windows packaging/runtime, installer upgrade/install/uninstall, interactive native dialogs and physical desktop tray actions remain pending. Existing installers in `release/` were not rebuilt. Session bandwidth samples are retained in memory; completed-file volume is not represented as daily network traffic. Category bytes describe download records, separately from real filesystem free/total capacity.
