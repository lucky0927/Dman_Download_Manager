# Phase 05B — supported Electron runtime upgrade

Implementation assessment: 28 December 2026. The owner approved exact Electron **45.8.2** and better-sqlite3 **13.2.0** following Phase 05A. Both targets were checked against official release/npm metadata before isolated installation. No unrelated dependency, system tool or schema migration was added. Application version remains 1.0.0.

The Linux implementation retains the Phase 05 renderer, all Phase 05A safety/security behavior and migrations 1–5. It replaces deprecated browser history calls, explicitly rebuilds SQLite for the installed Electron headers and prepares fresh Linux artifacts. Cross-platform release certification remains pending.

## Evidence and implementation

- [Dependency report and breaking-change review](phase05b/DEPENDENCY_REPORT.md): official sources, engines, platform/ABI checks, unchanged Builder/Rebuild versions and Linux library requirements.
- [Verification](phase05b/VERIFICATION.md): executed checks, runtime/security/database evidence, artifact identities, failed attempts and platform limitations.
- [Changes](phase05b/CHANGES.md): exact Phase 05B delta against the already dirty Phase 05A snapshot.
- [Recovery](phase05b/ROLLBACK.md): durable source/dependency/native/build/archive preservation and safe rollback procedure.

Electron 45.8.2 contains Chromium 156.0.8078.159, Node 24.24.0, V8 15.6.75.113-electron.c7ba4130c1049e77 and module ABI 150. better-sqlite3 13.2.0 uses Node-API 10 and SQLite 3.54.1. Existing @electron/rebuild 4.2.1 and electron-builder 25.1.8 were retained. Source compilation is forced because SQLite 13 otherwise skips compilation when a bundled prebuild is present. The loaded build/Release addon and target configuration are recorded.

## Acceptance boundaries

Linux source/runtime checks, database fixture preservation and fresh package checks are distinct from target-OS installation QA. Windows NSIS configuration is prepared but has not been executed for this dirty source baseline. No push was made to trigger CI. The available Windows 11 computer is the next manual-verification target; Windows 10 remains unverified if retained.

Actual Ubuntu/Debian/Kali distribution/version compatibility, AppImage/FUSE launch, native dialogs/shell/tray/notifications, install/upgrade/uninstall and branding review remain release gates. Local SQLite and preserved aria2 binaries have GLIBC 2.38 requirements, so broad older-distro claims are unsupported. Authenticated browser credential transfer, new architecture and additional dependency changes remain outside this phase. No public release readiness is declared.
