import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultRootDir = path.resolve(__dirname, '..');

export const REQUIRED_ARIA2_LICENSE_FILES = [
  'COPYING',
  'LICENSE.OpenSSL',
  'AUTHORS',
  'SOURCE_AVAILABILITY.txt',
];

/**
 * Verifies bundled aria2 binary sizes, SHA-256 checksums, platform-appropriate
 * executable permissions, and GPL license files.
 *
 * On Windows, NTFS/Node.js reports synthetic POSIX modes (e.g. 100666) that do not
 * encode Linux execute bits, so POSIX execute-bit checks on `linux/aria2c` are
 * enforced on non-Windows hosts while SHA-256 and size checks always run on all OSes.
 */
export function verifyBundledAssets({
  rootDir = defaultRootDir,
  platform = process.platform,
  statFile = (filePath) => fs.statSync(filePath),
  logger = console,
} = {}) {
  const binDir = path.join(rootDir, 'resources', 'bin');
  const checksumsPath = path.join(binDir, 'checksums.json');
  const errors = [];

  if (!fs.existsSync(checksumsPath)) {
    const msg = `ERROR: Missing checksum manifest at ${checksumsPath}`;
    logger.error(msg);
    return { ok: false, verifiedCount: 0, errors: [msg] };
  }

  const manifest = JSON.parse(fs.readFileSync(checksumsPath, 'utf8'));
  const entries = Object.entries(manifest.files || {});
  if (entries.length === 0) {
    const msg = 'ERROR: checksums.json contains no file entries.';
    logger.error(msg);
    return { ok: false, verifiedCount: 0, errors: [msg] };
  }

  const checkPosixExec = platform !== 'win32';
  let verifiedCount = 0;

  for (const [relPath, info] of entries) {
    const fullPath = path.join(binDir, relPath);
    if (!fs.existsSync(fullPath)) {
      const msg = `MISSING: ${relPath} (${fullPath})`;
      logger.error(msg);
      errors.push(msg);
      continue;
    }

    const stat = statFile(fullPath);
    if (typeof info.sizeBytes === 'number' && stat.size !== info.sizeBytes) {
      const msg = `SIZE MISMATCH: ${relPath} (expected ${info.sizeBytes}, got ${stat.size})`;
      logger.error(msg);
      errors.push(msg);
      continue;
    }

    let entryFailed = false;
    if (checkPosixExec && relPath.startsWith('linux/') && relPath.endsWith('aria2c')) {
      if ((stat.mode & 0o111) === 0) {
        const msg = `PERMISSION ERROR: ${relPath} is not executable (mode=${stat.mode.toString(8)})`;
        logger.error(msg);
        errors.push(msg);
        entryFailed = true;
      }
    }

    const actualSha = crypto.createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex');
    if (actualSha !== info.sha256) {
      const msg = `CHECKSUM MISMATCH: ${relPath}\n  expected: ${info.sha256}\n  actual:   ${actualSha}`;
      logger.error(msg);
      errors.push(msg);
      entryFailed = true;
    }

    if (entryFailed) {
      continue;
    }

    verifiedCount += 1;
    logger.log(`OK [sha256=${actualSha.slice(0, 12)}...] ${relPath} (${stat.size} bytes)`);
  }

  for (const lic of REQUIRED_ARIA2_LICENSE_FILES) {
    const licPath = path.join(rootDir, 'resources', 'licenses', 'aria2', lic);
    if (!fs.existsSync(licPath)) {
      const msg = `MISSING LICENSE FILE: ${licPath}`;
      logger.error(msg);
      errors.push(msg);
    }
  }

  if (errors.length > 0) {
    logger.error('FAILED: Checksum or license verification failed.');
    return { ok: false, verifiedCount, errors };
  }

  const execModeNote = checkPosixExec ? '' : ' (POSIX execute-bit check skipped on win32)';
  logger.log(`Verified ${entries.length} bundled aria2 asset checksums and GPL license files.${execModeNote}`);
  return { ok: true, verifiedCount, errors: [] };
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  const result = verifyBundledAssets();
  if (!result.ok) {
    process.exit(1);
  }
}
