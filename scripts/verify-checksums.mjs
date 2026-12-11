import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const binDir = path.join(rootDir, 'resources', 'bin');
const checksumsPath = path.join(binDir, 'checksums.json');

if (!fs.existsSync(checksumsPath)) {
  console.error(`ERROR: Missing checksum manifest at ${checksumsPath}`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(checksumsPath, 'utf8'));
const entries = Object.entries(manifest.files || {});
if (entries.length === 0) {
  console.error('ERROR: checksums.json contains no file entries.');
  process.exit(1);
}

let hasFailure = false;
for (const [relPath, info] of entries) {
  const fullPath = path.join(binDir, relPath);
  if (!fs.existsSync(fullPath)) {
    console.error(`MISSING: ${relPath} (${fullPath})`);
    hasFailure = true;
    continue;
  }

  const stat = fs.statSync(fullPath);
  if (typeof info.sizeBytes === 'number' && stat.size !== info.sizeBytes) {
    console.error(`SIZE MISMATCH: ${relPath} (expected ${info.sizeBytes}, got ${stat.size})`);
    hasFailure = true;
    continue;
  }

  if (relPath.startsWith('linux/') && relPath.endsWith('aria2c')) {
    if ((stat.mode & 0o111) === 0) {
      console.error(`PERMISSION ERROR: ${relPath} is not executable (mode=${stat.mode.toString(8)})`);
      hasFailure = true;
      continue;
    }
  }

  const actualSha = crypto.createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex');
  if (actualSha !== info.sha256) {
    console.error(`CHECKSUM MISMATCH: ${relPath}\n  expected: ${info.sha256}\n  actual:   ${actualSha}`);
    hasFailure = true;
    continue;
  }

  console.log(`OK [sha256=${actualSha.slice(0, 12)}...] ${relPath} (${stat.size} bytes)`);
}

// Verify GPL license files exist
for (const lic of ['COPYING', 'LICENSE.OpenSSL', 'AUTHORS', 'SOURCE_AVAILABILITY.txt']) {
  const licPath = path.join(rootDir, 'resources', 'licenses', 'aria2', lic);
  if (!fs.existsSync(licPath)) {
    console.error(`MISSING LICENSE FILE: ${licPath}`);
    hasFailure = true;
  }
}

if (hasFailure) {
  console.error('FAILED: Checksum or license verification failed.');
  process.exit(1);
}

console.log(`Verified ${entries.length} bundled aria2 asset checksums and GPL license files.`);
