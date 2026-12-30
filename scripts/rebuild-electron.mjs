import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { rebuild } from '@electron/rebuild';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = require('electron/package.json').version;
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (manifest.devDependencies.electron !== version) {
  throw new Error(`Installed Electron ${version} differs from exact manifest pin`);
}
// Electron 42+ fetches its binary on first require. Fetch the pinned runtime here,
// before tests/builds, rather than letting a later verification download it implicitly.
require('electron');
// better-sqlite3 13 bundles Node-API prebuilds. Its binding.gyp otherwise makes
// compilation a no-op; force a source build with the installed Electron headers.
process.env.GYP_DEFINES = `${process.env.GYP_DEFINES || ''} force_build=1`.trim();
console.log(`Rebuilding better-sqlite3 from source for Electron ${version} (${process.platform}/${process.arch})`);
await rebuild({ buildPath: root, electronVersion: version, force: true,
  buildFromSource: true, onlyModules: ['better-sqlite3'] });
const binding = path.join(root, 'node_modules/better-sqlite3/build/Release/better_sqlite3.node');
if (!fs.statSync(binding).size) throw new Error('Electron native rebuild produced an empty addon');
console.log(`Native addon: ${binding}`);
