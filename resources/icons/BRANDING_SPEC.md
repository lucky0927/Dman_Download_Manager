# DownloadHub – Final Branding & Icon Asset Specification

> **Status**: Current icons in `resources/icons/` are programmatically generated **temporary branding assets** implementing the DownloadHub palette below. Keep these assets in place until final vector/designer artwork is approved and exported into every required target path.

---

## 1. Visual Identity & Palette
- **Primary Background**: `#0B1326` (Deep Navy)
- **Elevated Surface**: `#111C32` (Midnight Indigo)
- **Secondary Surface / Card**: `#16243A`
- **Border Accent**: `#1F2E4A`
- **Primary Brand Accent**: `#63A4FF` (Cyan-Blue)
- **Success / Tray Highlight Accent**: `#8AD7A5` (Emerald Mint)
- **Primary Typography**: `Inter` (UI), `JetBrains Mono` (Telemetry & Technical Values)

---

## 2. Conceptual Symbol Guidelines
- **App Glyph**: Rounded squircle badge (`22%` corner radius, `6%` outer safe margin) containing a bold downward transfer arrow (`#63A4FF` / `#38BDF8`) above a horizontal receiver base bar (`#8AD7A5` / `#34D399`).
- **Clear Silhouette**: Must stay legible at `16x16` pixels in Linux taskbars, Windows Explorer list views, and desktop system trays without thin sub-1px strokes.
- **No Copyright Infringement**: Original DownloadHub geometric emblem.

---

## 3. Required Icon Deliverables & Exact Paths

| Asset Path | Format | Required Dimensions | Consumer |
| --- | --- | --- | --- |
| `resources/icons/icon.png` | RGBA PNG | `512x512` | App Window (`BrowserWindow` Linux) |
| `resources/icons/hicolor/16x16.png` | RGBA PNG | `16x16` | Linux `.deb` hicolor theme |
| `resources/icons/hicolor/32x32.png` | RGBA PNG | `32x32` | Linux `.deb` hicolor theme |
| `resources/icons/hicolor/48x48.png` | RGBA PNG | `48x48` | Linux `.deb` hicolor theme |
| `resources/icons/hicolor/64x64.png` | RGBA PNG | `64x64` | Linux `.deb` hicolor theme |
| `resources/icons/hicolor/128x128.png` | RGBA PNG | `128x128` | Linux `.deb` hicolor theme |
| `resources/icons/hicolor/256x256.png` | RGBA PNG | `256x256` | Linux `.deb` / AppImage icon |
| `resources/icons/hicolor/512x512.png` | RGBA PNG | `512x512` | Linux `.deb` hicolor theme |
| `resources/icons/icon.ico` | Multi-frame ICO (PNG-encoded) | `16x16`, `32x32`, `48x48`, `256x256` | Windows EXE, Shortcut, NSIS Installer & Uninstaller |
| `resources/icons/tray-icon.png` | RGBA PNG | `32x32` (resized to `22x22` on Linux if needed) | System Tray (`TrayManager`) |
| `resources/icons/tray-icon@2x.png` | RGBA PNG | `64x64` | HiDPI System Tray |

---

## 4. Designer Export Checklist Before Replacing Temporary Icons
1. Supply high-contrast color emblem for app icons (`icon.png`, `hicolor/*.png`, `icon.ico`).
2. Verify `tray-icon.png` maintains clear contrast on both dark panels (GNOME/Kali/Windows Dark) and light panels (Ubuntu Light/Windows Light).
3. Keep `resources/icons/tray-icon.png`, `resources/icons/icon.png`, and `resources/icons/icon.ico` filenames identical so `electron-builder.json5` and `scripts/verify-package.mjs` require zero config changes.
4. Re-run `npm run package:linux` (and `package:win` on Windows) plus `npm run verify:package` after replacing icons.
