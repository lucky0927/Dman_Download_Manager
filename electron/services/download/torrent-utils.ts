import crypto from 'node:crypto';
import path from 'node:path';
import type { TorrentFileItem, TorrentPreviewMetadata } from './download-types';

type BencodeValue =
  | number
  | Buffer
  | BencodeValue[]
  | { [key: string]: BencodeValue };

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32ToHex(base32: string): string | null {
  const clean = base32.trim().toUpperCase().replace(/=+$/, '');
  if (!/^[A-Z2-7]{32}$/.test(clean)) return null;

  let bits = '';
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) return null;
    bits += idx.toString(2).padStart(5, '0');
  }

  let hex = '';
  for (let i = 0; i + 4 <= bits.length; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex.length === 40 ? hex.toLowerCase() : null;
}

export function isMagnetUri(raw: string): boolean {
  return typeof raw === 'string' && raw.trim().toLowerCase().startsWith('magnet:?');
}

export function parseMagnetUri(rawUri: string): TorrentPreviewMetadata {
  if (typeof rawUri !== 'string' || !rawUri.trim()) {
    throw new Error('Magnet URI cannot be empty.');
  }

  const trimmed = rawUri.trim();
  if (!trimmed.toLowerCase().startsWith('magnet:?')) {
    throw new Error('Invalid magnet URI: must start with "magnet:?".');
  }

  const queryPart = trimmed.slice('magnet:?'.length);
  if (!queryPart) {
    throw new Error('Malformed magnet URI: missing query parameters.');
  }

  const params = new URLSearchParams(queryPart);
  const xtValues = params.getAll('xt');
  if (xtValues.length === 0) {
    throw new Error('Invalid magnet URI: missing required "xt" (exact topic) info-hash.');
  }

  let infoHash = '';
  for (const xt of xtValues) {
    const lower = xt.trim().toLowerCase();
    if (lower.startsWith('urn:btih:')) {
      const hashPart = xt.trim().slice('urn:btih:'.length);
      if (/^[a-fA-F0-9]{40}$/.test(hashPart)) {
        infoHash = hashPart.toLowerCase();
        break;
      }
      const decodedHex = base32ToHex(hashPart);
      if (decodedHex) {
        infoHash = decodedHex;
        break;
      }
      throw new Error('Invalid magnet URI: "urn:btih:" hash must be 40 hex or 32 base32 characters.');
    } else if (lower.startsWith('urn:btmh:')) {
      const hashPart = xt.trim().slice('urn:btmh:'.length);
      if (/^[a-fA-F0-9]{68}$/.test(hashPart)) {
        infoHash = hashPart.toLowerCase();
        break;
      }
      throw new Error('Invalid magnet URI: "urn:btmh:" multihash must be 68 hex characters.');
    }
  }

  if (!infoHash) {
    throw new Error('Unsupported magnet URI: missing valid BitTorrent "urn:btih:" or "urn:btmh:" topic.');
  }

  const dn = params.get('dn')?.trim() || '';
  const xlRaw = params.get('xl');
  const xlNum = xlRaw && /^\d+$/.test(xlRaw) ? Number(xlRaw) : 0;
  const trackers = params
    .getAll('tr')
    .map((t) => t.trim())
    .filter(Boolean);

  return {
    sourceType: 'magnet',
    magnetUri: trimmed,
    name: dn || `Torrent ${infoHash.slice(0, 12)}`,
    infoHash,
    totalSizeBytes: Number.isFinite(xlNum) && xlNum > 0 ? xlNum : 0,
    files: [],
    trackers,
  };
}

interface DecodeState {
  buf: Buffer;
  pos: number;
  infoStart?: number;
  infoEnd?: number;
}

function decodeValue(state: DecodeState, depth = 0): BencodeValue {
  if (depth > 64) {
    throw new Error('Invalid torrent file: nesting too deep.');
  }
  if (state.pos >= state.buf.length) {
    throw new Error('Invalid torrent file: unexpected end of data.');
  }

  const ch = state.buf[state.pos];

  // Integer: i<num>e
  if (ch === 0x69) {
    state.pos++;
    const endIdx = state.buf.indexOf(0x65, state.pos);
    if (endIdx < 0) {
      throw new Error('Invalid torrent file: unterminated integer.');
    }
    const numStr = state.buf.subarray(state.pos, endIdx).toString('ascii');
    if (!/^-?\d+$/.test(numStr) || (numStr.length > 1 && numStr.startsWith('0')) || numStr === '-0') {
      throw new Error('Invalid torrent file: malformed integer.');
    }
    state.pos = endIdx + 1;
    return Number(numStr);
  }

  // List: l...e
  if (ch === 0x6c) {
    state.pos++;
    const list: BencodeValue[] = [];
    while (state.pos < state.buf.length && state.buf[state.pos] !== 0x65) {
      list.push(decodeValue(state, depth + 1));
    }
    if (state.pos >= state.buf.length || state.buf[state.pos] !== 0x65) {
      throw new Error('Invalid torrent file: unterminated list.');
    }
    state.pos++;
    return list;
  }

  // Dictionary: d...e
  if (ch === 0x64) {
    state.pos++;
    const dict: Record<string, BencodeValue> = Object.create(null) as Record<string, BencodeValue>;
    while (state.pos < state.buf.length && state.buf[state.pos] !== 0x65) {
      const keyVal = decodeValue(state, depth + 1);
      if (!Buffer.isBuffer(keyVal)) {
        throw new Error('Invalid torrent file: dictionary key must be a byte string.');
      }
      const key = keyVal.toString('utf8');
      const valStart = state.pos;
      const val = decodeValue(state, depth + 1);
      const valEnd = state.pos;
      if (depth === 0 && key === 'info') {
        state.infoStart = valStart;
        state.infoEnd = valEnd;
      }
      dict[key] = val;
    }
    if (state.pos >= state.buf.length || state.buf[state.pos] !== 0x65) {
      throw new Error('Invalid torrent file: unterminated dictionary.');
    }
    state.pos++;
    return dict;
  }

  // Byte string: <len>:<bytes>
  if (ch >= 0x30 && ch <= 0x39) {
    const colonIdx = state.buf.indexOf(0x3a, state.pos);
    if (colonIdx < 0) {
      throw new Error('Invalid torrent file: missing string length delimiter.');
    }
    const lenStr = state.buf.subarray(state.pos, colonIdx).toString('ascii');
    if (!/^\d+$/.test(lenStr)) {
      throw new Error('Invalid torrent file: malformed string length.');
    }
    const len = Number(lenStr);
    const start = colonIdx + 1;
    const end = start + len;
    if (!Number.isSafeInteger(len) || len < 0 || end > state.buf.length) {
      throw new Error('Invalid torrent file: string length out of bounds.');
    }
    state.pos = end;
    return state.buf.subarray(start, end);
  }

  throw new Error('Invalid torrent file: unexpected bencode token.');
}

export function encodeBencode(value: unknown): Buffer {
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new Error('Bencode integers must be whole numbers.');
    }
    return Buffer.from(`i${value}e`, 'ascii');
  }
  if (typeof value === 'string') {
    const strBuf = Buffer.from(value, 'utf8');
    return Buffer.concat([Buffer.from(`${strBuf.length}:`, 'ascii'), strBuf]);
  }
  if (Buffer.isBuffer(value)) {
    return Buffer.concat([Buffer.from(`${value.length}:`, 'ascii'), value]);
  }
  if (Array.isArray(value)) {
    const parts = value.map((item) => encodeBencode(item));
    return Buffer.concat([Buffer.from('l', 'ascii'), ...parts, Buffer.from('e', 'ascii')]);
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    const parts: Buffer[] = [Buffer.from('d', 'ascii')];
    for (const k of keys) {
      if (obj[k] === undefined) continue;
      parts.push(encodeBencode(k), encodeBencode(obj[k]));
    }
    parts.push(Buffer.from('e', 'ascii'));
    return Buffer.concat(parts);
  }
  throw new Error('Unsupported bencode value type.');
}

function asUtf8(val: BencodeValue | undefined): string {
  if (Buffer.isBuffer(val)) return val.toString('utf8');
  return '';
}

export function parseTorrentBuffer(
  buffer: Buffer,
  fallbackName = 'Untitled Torrent'
): TorrentPreviewMetadata {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Torrent file is empty.');
  }
  if (buffer.length > 20 * 1024 * 1024) {
    throw new Error('Torrent file exceeds maximum allowed size (20 MB).');
  }

  const state: DecodeState = { buf: buffer, pos: 0 };
  const root = decodeValue(state, 0);

  if (
    !root ||
    typeof root !== 'object' ||
    Array.isArray(root) ||
    Buffer.isBuffer(root)
  ) {
    throw new Error('Invalid torrent file: root element must be a bencode dictionary.');
  }

  const rootDict = root as Record<string, BencodeValue>;
  const info = rootDict.info;
  if (
    !info ||
    typeof info !== 'object' ||
    Array.isArray(info) ||
    Buffer.isBuffer(info) ||
    state.infoStart === undefined ||
    state.infoEnd === undefined
  ) {
    throw new Error('Invalid torrent file: missing "info" metadata dictionary.');
  }

  const infoDict = info as Record<string, BencodeValue>;
  if (!Buffer.isBuffer(infoDict.pieces) || typeof infoDict['piece length'] !== 'number') {
    throw new Error('Invalid torrent file: missing piece hash metadata.');
  }

  const infoHash = crypto
    .createHash('sha1')
    .update(buffer.subarray(state.infoStart, state.infoEnd))
    .digest('hex')
    .toLowerCase();

  const rawName = asUtf8(infoDict['name.utf-8']) || asUtf8(infoDict.name);
  const name = rawName ? path.basename(rawName) : fallbackName;

  const files: TorrentFileItem[] = [];
  let totalSizeBytes = 0;

  if (Array.isArray(infoDict.files)) {
    let idx = 1;
    for (const entry of infoDict.files) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) || Buffer.isBuffer(entry)) {
        continue;
      }
      const fDict = entry as Record<string, BencodeValue>;
      const len = typeof fDict.length === 'number' && fDict.length >= 0 ? fDict.length : 0;
      const pathPartsRaw = Array.isArray(fDict['path.utf-8'])
        ? fDict['path.utf-8']
        : Array.isArray(fDict.path)
        ? fDict.path
        : [];
      const relParts = pathPartsRaw
        .map((part) => asUtf8(part))
        .filter((part) => part && part !== '.' && part !== '..');
      const filePath = relParts.length > 0 ? relParts.join('/') : `file-${idx}`;

      files.push({
        index: idx++,
        path: filePath,
        length: len,
        selected: true,
      });
      totalSizeBytes += len;
    }
  } else if (typeof infoDict.length === 'number' && infoDict.length >= 0) {
    totalSizeBytes = infoDict.length;
    files.push({
      index: 1,
      path: name,
      length: infoDict.length,
      selected: true,
    });
  } else {
    throw new Error('Invalid torrent file: missing file length metadata.');
  }

  const trackerSet = new Set<string>();
  const primaryAnnounce = asUtf8(rootDict.announce);
  if (primaryAnnounce) trackerSet.add(primaryAnnounce);

  if (Array.isArray(rootDict['announce-list'])) {
    for (const tier of rootDict['announce-list']) {
      if (!Array.isArray(tier)) continue;
      for (const item of tier) {
        const url = asUtf8(item);
        if (url) trackerSet.add(url);
      }
    }
  }

  return {
    sourceType: 'torrent',
    name,
    infoHash,
    totalSizeBytes,
    files,
    trackers: Array.from(trackerSet),
    isPrivate: infoDict.private === 1,
  };
}
