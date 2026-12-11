import fs from 'node:fs';
import path from 'node:path';
import type { BrowserSearchEngine } from '../../types/ipc';

const BLOCKED_PROTOCOL_RE =
  /^(javascript|data|file|vbscript|about|chrome|chrome-extension|devtools|view-source|blob):/i;

const EXPLICIT_HTTP_RE = /^https?:\/\//i;
const LOCALHOST_RE = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?(?:[/?#].*)?$/i;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?(?:[/?#].*)?$/;
const DOMAIN_RE =
  /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?::\d{1,5})?(?:[/?#].*)?$/;

export type NavigationResolution =
  | { ok: true; url: string; isSearch: boolean }
  | { ok: false; error: string };

export function buildSearchUrl(
  query: string,
  engine: BrowserSearchEngine = 'duckduckgo'
): string {
  const encoded = encodeURIComponent(query.trim());
  switch (engine) {
    case 'brave':
      return `https://search.brave.com/search?q=${encoded}`;
    case 'google':
      return `https://www.google.com/search?q=${encoded}`;
    case 'duckduckgo':
    default:
      return `https://duckduckgo.com/?q=${encoded}`;
  }
}

export function isAllowedBrowserNavigationUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isSupportedDownloadProtocol(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'ftp:'
    );
  } catch {
    return false;
  }
}

export function isMagnetUrl(rawUrl: string): boolean {
  return /^magnet:\?/i.test(rawUrl.trim());
}

export function isBlobOrDataUrl(rawUrl: string): boolean {
  return /^(blob|data):/i.test(rawUrl.trim());
}

export function resolveNavigationTarget(
  rawInput: string,
  searchEngine: BrowserSearchEngine = 'duckduckgo'
): NavigationResolution {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a URL or search query.' };
  }

  if (BLOCKED_PROTOCOL_RE.test(trimmed)) {
    const scheme = trimmed.split(':')[0]?.toLowerCase() || 'unknown';
    return {
      ok: false,
      error: `Blocked protocol "${scheme}:". Only http:// and https:// web pages are permitted.`,
    };
  }

  if (/^ftp:/i.test(trimmed)) {
    return {
      ok: false,
      error: 'FTP links cannot be rendered as web pages. Use New Download to download FTP files.',
    };
  }

  if (EXPLICIT_HTTP_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (!parsed.hostname || /\s/.test(trimmed)) {
        return { ok: false, error: 'The entered URL is invalid.' };
      }
      return { ok: true, url: parsed.toString(), isSearch: false };
    } catch {
      return { ok: false, error: 'The entered URL could not be parsed.' };
    }
  }

  // Reject unknown custom schemes (e.g. "customproto://foo") that are not host:port
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):(.*)$/);
  if (schemeMatch) {
    const rest = schemeMatch[2] || '';
    const isHostPort = /^\d{1,5}(?:[/?#].*)?$/.test(rest);
    if (!isHostPort) {
      return {
        ok: false,
        error: `Unsupported URL scheme "${schemeMatch[1].toLowerCase()}:". Only http:// and https:// are permitted.`,
      };
    }
  }

  if (!/\s/.test(trimmed)) {
    if (LOCALHOST_RE.test(trimmed) || IPV4_RE.test(trimmed)) {
      try {
        const parsed = new URL(`http://${trimmed}`);
        return { ok: true, url: parsed.toString(), isSearch: false };
      } catch {
        return { ok: false, error: 'Invalid local address.' };
      }
    }

    if (DOMAIN_RE.test(trimmed)) {
      try {
        const parsed = new URL(`https://${trimmed}`);
        return { ok: true, url: parsed.toString(), isSearch: false };
      } catch {
        return { ok: false, error: 'Invalid domain address.' };
      }
    }
  }

  return {
    ok: true,
    url: buildSearchUrl(trimmed, searchEngine),
    isSearch: true,
  };
}

export function sanitizeDownloadFilename(rawName: string, fallbackUrl?: string): string {
  const cleaned = path
    .basename((rawName || '').trim())
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .trim();

  if (cleaned && cleaned !== '.' && cleaned !== '..') {
    return cleaned;
  }

  if (fallbackUrl) {
    try {
      const parsed = new URL(fallbackUrl);
      const fromPath = path
        .basename(decodeURIComponent(parsed.pathname || ''))
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .trim();
      if (fromPath && fromPath !== '.' && fromPath !== '..') {
        return fromPath;
      }
    } catch {
      // Ignore fallback URL parse error
    }
  }

  return `download-${Date.now()}`;
}

export function resolveUniqueFilePath(
  directory: string,
  filename: string,
  existsSyncFn: (target: string) => boolean = fs.existsSync
): string {
  const safeName = sanitizeDownloadFilename(filename);
  const parsed = path.parse(safeName);
  let candidate = path.join(directory, safeName);
  let counter = 1;

  while (existsSyncFn(candidate)) {
    candidate = path.join(directory, `${parsed.name} (${counter})${parsed.ext}`);
    counter += 1;
  }

  return candidate;
}
