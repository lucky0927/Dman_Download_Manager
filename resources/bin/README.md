# Bundled aria2 Binaries & Provenance

DownloadHub bundles `aria2c` (`1.37.0`) as an external resource (`process.resourcesPath/bin`) so the desktop application works immediately without requiring users to install `aria2` separately.

## Version & Sources

| Target | File(s) | Version | Source | SHA-256 |
| --- | --- | --- | --- | --- |
| Linux (x64) | `linux/aria2c` | `1.37.0` | Debian/Kali package `aria2` (`1.37.0+debian-4+b1`, `amd64`, `/usr/bin/aria2c`) — [tracker.debian.org/pkg/aria2](https://tracker.debian.org/pkg/aria2) | `23b37a4e55cceab98e1b1576d5739d4f0aa36f38e3fd000140ba2e67680a79c1` |
| Linux (x64) | `linux/libaria2.so.0` | `1.37.0` | Debian/Kali package `libaria2-0` (`1.37.0+debian-4+b1`, `amd64`) | `bbb35cf22d041504d82dfbd786c08c910f410925642923f13006e0ef38ec44d2` |
| Windows (x64) | `win32/aria2c.exe` | `1.37.0` | Official upstream release [aria2-1.37.0-win-64bit-build1.zip](https://github.com/aria2/aria2/releases/download/release-1.37.0/aria2-1.37.0-win-64bit-build1.zip) (archive SHA-256: `67d015301eef0b612191212d564c5bb0a14b5b9c4796b76454276a4d28d9b288`) | `be2099c214f63a3cb4954b09a0becd6e2e34660b886d4c898d260febfe9d70c2` |

## Portability & License Notes
- **Linux Portability**: The bundled `linux/aria2c` executable was sourced from Debian/Kali `amd64` and links system shared libraries (`libaria2.so.0`, `libgnutls.so.30`, `libxml2.so.16`, `libcares.so.2`, etc.). `Aria2Manager` prepends `resources/bin` to `LD_LIBRARY_PATH` when launching bundled `aria2c`, declares `aria2` in `.deb` `depends`, and falls back to `/usr/bin/aria2c` if the bundled binary fails to start on another Linux distribution.
- **License (GPL-2.0-or-later)**: Full license texts (`COPYING`, `LICENSE.OpenSSL`, `AUTHORS`, and `SOURCE_AVAILABILITY.txt`) are bundled in `resources/licenses/aria2/` and installed alongside every package. Corresponding source code is available upstream at https://github.com/aria2/aria2/releases/tag/release-1.37.0.
- **Checksum Enforcement**: `npm run verify:checksums` runs automatically before packaging scripts and fails the build on any SHA-256 mismatch.
