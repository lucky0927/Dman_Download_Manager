import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { launchVerificationProcess } from './verification-process.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(root, 'scripts', 'verify-ui.cjs');
const managed = launchVerificationProcess(require('electron'), [script], { cwd: root,
  onOutput: (name, text) => process[name].write(text) });
try {
  const result = await managed.closed;
  const evidence = process.env.DOWNLOADHUB_VERIFICATION_OUTPUT || path.join(root, 'docs/phase05b-hotfix');
  fs.mkdirSync(evidence, { recursive: true });
  fs.writeFileSync(path.join(evidence, 'runtime-process.json'), JSON.stringify({ pid: result.pid, code: result.code,
    signal: result.signal, forced: result.forced, remaining: result.remaining }, null, 2));
  process.exitCode = result.code ?? 1;
} catch (error) {
  console.error(error);
  await managed.stop().catch(cleanup => console.error(cleanup));
  process.exitCode = 1;
}
