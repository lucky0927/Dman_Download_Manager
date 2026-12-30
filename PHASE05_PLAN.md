# Phase 05 implementation plan

The existing renderer redesign is the starting point. Preserve its working features and all main-process services, SQLite records, IPC contracts, aria2 integration, sandboxing, and WebContentsView architecture.

## Reference inspection

Inspected all four `code.html` files in `stitch_modern_ui_download_manager.zip` (extracted outside the repository under `/tmp/downloadhub-phase05-reference`). Treat their markup and sample records as design evidence only.

- Shared shell: 256px sidebar, grouped pill navigation, cloud brand, engine state, global search, theme and local profile controls.
- Dashboard: 26/34px heading, four pastel 18px-radius metrics, storage donut beside bandwidth bars, recent download tasks.
- New Download: 896px maximum form, 24px card radius, 28px section gaps, URL/paste, destination/name grid, eight categories, advanced options, three actions.
- Palette: light `#F2F8F7 / #EAF3F1 / #FFFFFF`, dark `#111215 / #16171B / #1C1D22`, teal `#0F3D3E`, mint `#9FE5D9`, lime `#D3EE9E`; rose/lavender are reference semantic accents.
- Typography: Plus Jakarta Sans and Spline Sans Mono with local system fallbacks. No dependency on prototype CDN scripts or icon fonts.

## Implementation sequence

1. Reuse existing semantic CSS variables, Tailwind aliases, shared Button/Card/PageHeader/Modal/DownloadItemCard/EmptyState/LoadingState/Toast primitives. Complete focus behavior, button contrast, named radii/spacing, and startup theme handling.
2. Preserve the reference shell proportions and all existing navigation. Keep the browser viewport bounds behavior and tray/status/profile integration.
3. Correct Dashboard analytics: actual received bytes, zero-valued bars, bounded donut fractions, truthful labels for record-derived history, recent sorting, and live session throughput history. Never invent historical bandwidth samples.
4. Complete New Download: retain validation, clipboard, native folder picker, filename/category/connections/limits/retries; create persistent schedules directly from the populated form through existing scheduler IPC.
5. Review Library, Browser, Torrents, Scheduler, Settings and secondary routes against the shared design system. Preserve search/filter/sort, queue actions, file actions, torrent inspection, browser capture/bookmarks/history, schedule edit/cancel/countdowns, bandwidth and settings persistence.
6. Add focused regression coverage for behavioral gaps. Run TypeScript, every automated test, checksum verification, production build, and available sandboxed runtime/visual checks. Record actual results and platform limitations in PROJECT_STATUS.md. No Phase 06 work.

## Verification boundaries

Existing tests exercise real local HTTP/aria2 downloads, local torrent/magnet handoff, SQLite preservation, scheduler dispatch, and browser service behavior. Renderer tests cover controls and state connections. Linux interactive/visual checks and Windows runtime verification must be reported separately; successful builds do not establish either one.
