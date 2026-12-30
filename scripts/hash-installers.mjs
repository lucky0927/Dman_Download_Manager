import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// The caller must use a fresh release directory. Never hash historical installers
// recursively, and never overwrite an existing manifest from another build.
const [directory, platform] = process.argv.slice(2);
if (!directory || !['linux', 'win32'].includes(platform)) {
  throw new Error('Usage: node scripts/hash-installers.mjs <fresh-release-directory> <linux|win32>');
}
const required = platform === 'linux' ? ['.AppImage', '.deb'] : ['.exe'];
const allowed = [...required, ...(platform === 'win32' ? ['.exe.blockmap'] : [])];
const files = fs.readdirSync(directory, { withFileTypes: true })
  .filter(entry => entry.isFile() && allowed.some(extension => entry.name.endsWith(extension)))
  .map(entry => entry.name).sort();
for (const extension of required) {
  if (!files.some(name => name.endsWith(extension))) throw new Error(`Missing ${extension} installer`);
}
const lines = [];
for (const name of files) {
  if (/[\r\n\\]/.test(name)) throw new Error('Unsafe checksum filename');
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(path.join(directory, name))) hash.update(chunk);
  lines.push(`${hash.digest('hex')}  ${name}\n`);
}
fs.writeFileSync(path.join(directory, 'SHA256SUMS'), lines.join(''), { flag: 'wx' });
console.log(`SHA256SUMS: ${files.length} artifacts (${platform})`);
