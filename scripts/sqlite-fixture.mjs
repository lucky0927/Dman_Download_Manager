import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

// Verification uses the real schema/migrations without importing Electron main.
const filename = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../electron/services/database.ts');
const code = transformSync(fs.readFileSync(filename, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
const module = { exports: {} };
new Function('require', 'module', 'exports', '__dirname', '__filename', code)(
  createRequire(filename), module, module.exports, path.dirname(filename), filename);
export const FixtureDatabaseService = module.exports.DatabaseService;
