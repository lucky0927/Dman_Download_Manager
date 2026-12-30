# Phase 05C.1 — Linux portability assessment

30 December 2026. No binaries were replaced, dependencies rebuilt for another distribution, system packages installed or GLIBC changed. The normal required source rebuild was performed on the existing Kali host for regression testing.

## Measured binary requirements

Fresh readelf version/dynamic-section inspection is recorded in [linux-elf-audit.json](linux-elf-audit.json). These are direct ELF requirements, not a complete distro certification or a claim that Electron's executable alone defines the application's floor.

| Component, Linux x64 | Highest GLIBC | Highest GLIBCXX | Highest CXXABI |
| --- | --- | --- | --- |
| Bundled aria2c launcher | 2.34 | 3.4.21 | 1.3.9 |
| Bundled libaria2.so.0 | **2.38** | **3.4.32** | 1.3.9 |
| Locally rebuilt better_sqlite3.node | **2.38** | **3.4.31** | 1.3.9 |
| Electron 45.8.2 main executable | 2.25 | none directly | none directly |

The bundled path therefore needs at least GLIBC 2.38 and a libstdc++.so.6 exporting GLIBCXX_3.4.32 (plus the listed CXXABI symbols). A libc++/compiler version label alone is insufficient; inspect actual exported symbols. Transitive dependencies can impose stricter requirements. SQLite's native bytes match the previously packaged hotfix addon (SHA-256 385fd459d48453416d8c5f6a96035cede3fd3a4669e31735a57f4744597fd309).

libaria2 additionally needs **libxml2.so.16**, libz.so.1, libsqlite3.so.0, libgnutls.so.30, libnettle.so.8, libgmp.so.10, libssh2.so.1, libcares.so.2, libstdc++.so.6, libm.so.6, libc.so.6 and libgcc_s.so.1. Only aria2c/libaria2 are bundled from this dependency chain. The SONAME libxml2.so.16 is an additional gate beyond the previously recorded GLIBC floor. Never symlink libxml2.so.2 to .16: they are different ABIs.

Current host resolution has no missing shared libraries: Kali, libc6 2.43-7, libstdc++6 16.2.0-4, libxml2-16 2.15.4+dfsg-1+b1, libgnutls30t64 3.8.13-1, libnettle8t64 3.10.2-1+b1, libssh2-1t64 1.11.1-6 and libcares2 1.34.9-1. These observed versions describe a working host, not minimum versions for every library.

## What minimum Linux support can actually be claimed

No whole-distribution minimum has been certified. The measured lower bound is the ELF/SONAME requirement set above; the tested environment is the current Kali host. Calling Ubuntu 24.04 or Debian 13 a certified minimum from GLIBC alone would be incorrect.

| Distribution | Current local artifacts / next qualification |
| --- | --- |
| Ubuntu 22.04 LTS | GLIBC 2.35 is below the local SQLite/aria2 2.38 requirement. Current local artifacts cannot be advertised for this baseline. |
| Ubuntu 24.04 LTS | GLIBC 2.39 clears that floor, but its normal libxml2 package supplies .so.2, not .so.16. Bundled aria2 is not self-contained here. Existing system-aria2 fallback is a separate possible operating path that must be tested. |
| Ubuntu 26.04 LTS | First currently available LTS candidate in this assessment with packaged libxml2.so.16 as well as a sufficiently new libc/libstdc++; full dependency resolution and install/runtime acceptance still required. No claim about every interim Ubuntu release is made. |
| Debian 12 | GLIBC 2.36 is too old for these locally built artifacts. |
| Debian 13 (trixie) | GLIBC 2.41 clears the numeric floor, but base libxml2 still supplies .so.2. libxml2-16 is available in trixie-backports; that is an explicit extra-package qualification path, not stock Debian 13 acceptance. No stable Debian version with all bundled-path requirements has been tested here. |
| Kali rolling | Current host works. There is no durable minimum Kali release number derivable from a moving rolling label. Qualify dated image/package snapshots with libc>=2.38, required GLIBCXX exports, .so.16 and every transitive dependency resolved. |

The distro libc versions above identify baseline comparisons; actual installed security updates must be recorded during qualification. Official libc baselines: [Ubuntu jammy](https://packages.ubuntu.com/jammy/libc6), [Ubuntu noble](https://packages.ubuntu.com/noble/libs/libc6), [Debian bookworm](https://packages.debian.org/bookworm/libc6), [Debian trixie](https://packages.debian.org/trixie/libc6). Official SONAME evidence: [Ubuntu noble libxml2 file list](https://packages.ubuntu.com/noble/amd64/libxml2/filelist), [Ubuntu resolute libxml2-16 file list](https://packages.ubuntu.com/resolute/amd64/libxml2-16/filelist), [Debian trixie libxml2 file list](https://packages.debian.org/trixie/amd64/libxml2/filelist), [Debian trixie-backports libxml2-16](https://packages.debian.org/stable-backports/libxml2-16).

## Fallback, DEB and CI implications

Aria2Manager tries a detected system aria2 after bundled startup exits early. The Ubuntu 24.04 CI job installs aria2, and the DEB explicitly depends on aria2. This can allow downloads via the system executable; it does not establish that the bundled engine loaded. Record the actual executable/loaded library path and version during acceptance. Tests and package-content hashes alone do not prove that selection.

DEB dependency metadata lists GTK/NSS/audio/desktop libraries and aria2 but does not explicitly encode GLIBC>=2.38, the GLIBCXX symbol floor or libxml2-16. Installer dependency resolution is therefore not proof that the current Kali-built native module and bundled engine will load. Future package metadata must reflect the chosen supported baseline and fallback policy after actual target testing. No such policy change was made here.

Ubuntu CI compiles SQLite on Ubuntu rather than reusing this host's addon; its symbols must be measured independently. Linux installers under release/phase05b-hotfix retain their original hashes and local-host requirements. Build-origin differences must remain visible in artifact records.

## Future compatibility work (separate approval)

1. Choose an explicit oldest supported baseline, for example evaluating Ubuntu 22.04/24.04 and Debian 12/13 separately. In clean VMs/containers, measure all native modules and both direct/transitive shared libraries before promising support. Consider source-building the same aria2 engine and SQLite on the selected baseline, or a documented system-aria2 policy. Preserve provenance/licenses and compare every download/data-safety regression. This is a proposal, not permission to replace binaries or upgrade dependencies now.
2. Qualify Ubuntu 24.04/system fallback, Ubuntu 26.04/bundled path, Debian 13 stock and separately backports, and a pinned Kali snapshot. Include a negative missing-library startup test with an actionable diagnostic. Use VM snapshots and isolated profiles, never modify the owner's GLIBC or install random shared libraries into /usr/lib.
3. Test DEB clean install, dependency installation, launch, upgrade, uninstall/data preservation and desktop integration. Record native symbol audit and installer SHA-256 per build. Retest SQLite integrity/migrations and HTTP/torrent/magnet pause/resume/restart on each actual target.
4. Test AppImage normal FUSE launch as an ordinary user, alongside extracted launch. FUSE 3 alone may not provide the FUSE 2 interface required by a given AppImage runtime. Follow [AppImage's FUSE guidance](https://docs.appimage.org/user-guide/troubleshooting/fuse.html) in disposable VMs; record installed FUSE packages and mount behavior. Extraction is a diagnostic/fallback, not a substitute for FUSE acceptance. AppImage does not erase system GLIBC/SONAME requirements.
5. Test native Wayland and X11 sessions independently: renderer and remote WebContentsView, GPU/software rendering, scaling, multiple monitors, native dialogs, tray/restore, notifications, theme persistence, downloads and full shutdown. Current automated screenshots deliberately use X11/Xvfb; they do not certify Wayland. Keep sandbox/context isolation/CSP/permissions enabled; investigate sandbox or portal integration failures rather than adding --no-sandbox.

Remaining Linux release blockers are a supported-baseline decision, bundled dependency/fallback qualification, correct target metadata and actual distro/FUSE/Wayland/native desktop evidence.
