# DownloadHub roadmap

## Phase 05A — Data safety and stabilization

Scope: preserve the Phase 05 renderer baseline; protect existing files and SQLite WAL records; restrict privileged IPC to the intended application frame; coordinate dispatch; make engine/persistence failures and task status truthful; correct unsupported UI claims; establish durable documentation. Acceptance evidence is maintained in [phase05a/VERIFICATION.md](phase05a/VERIFICATION.md).

No dependency upgrade, new schema migration, Git history change or release publication is included.

## Phase 05B — Supported Electron runtime

The owner approved exact Electron 45.8.2 and better-sqlite3 13.2.0. Implementation and Linux evidence are recorded in [the assessment](PHASE05B_ELECTRON_UPGRADE.md) and [verification](phase05b/VERIFICATION.md). Existing security, data safety, UI and migrations 1–5 are retained. Windows packaging/runtime and the complete desktop matrix are still release gates.

## Recommended next phase — Platform acceptance

Use the available Windows 11 computer for NSIS/native-addon/tray/download/restart/upgrade/uninstall tests after an approved Windows build. Complete Ubuntu/Debian/Kali installer, AppImage/FUSE, native dialog, shell integration and display-server QA. Record fixture preservation and artifact identities. Resolve platform failures within separately approved dependency/tool scope before starting new features.

## Release verification

Generate installers from the approved stabilized source. Record the source revision/diff and artifact hashes. Complete Windows 11 clean install, download, resume/restart, scheduler, tray, upgrade and uninstall checks. Verify Windows 10 separately if it remains a supported target. Test actual Ubuntu, Debian and Kali installations, direct AppImage/FUSE behavior, native dialogs and shell-open/reveal operations. Complete branding review; reconcile the older icon specification with the Phase 05 palette. Public release requires separate approval.

## Later controlled phases

1. Browser improvements: authenticated download handoff with explicit security/privacy rules, redirect and cookie tests, clearer blob/download-library behavior, session restoration and resource limits.
2. Browser extension integration: define a versioned, authenticated local handoff contract before implementing an extension or native host. Do not expose unauthenticated loopback control.
3. Plugin architecture: define isolated execution, permission boundaries, lifecycle/versioning and compatibility before loading third-party code.
4. Advanced downloads and performance: resource measurements, bounded update payloads, richer queue policies and accurate persistent analytics based on actual measurements.
5. Installation/update reliability: artifact authenticity, platform compatibility, update rollback and user-data preservation. Automatic updating is not currently implemented.

Each phase needs explicit scope, behavioral acceptance tests and platform evidence. Catalogues remain curated links; do not invent current versions, scores or extraction capabilities.
