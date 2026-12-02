import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const TARGETS = ['chromium'];
const { values } = parseArgs({ options: { target: { type: 'string' }, dev: { type: 'boolean', default: false } } });
const target = values.target;
if (!target || !TARGETS.includes(target)) {
  console.error(`Unknown target "${target ?? ''}". Use --target with one of: ${TARGETS.join(', ')}`);
  process.exit(1);
}

const root = join(import.meta.dirname, '..');
const out = join(root, 'dist', target);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
copyFileSync(join(root, 'src', `manifest.${target}.json`), join(out, 'manifest.json'));
await esbuild.build({
  entryPoints: { background: join(root, 'src/background.ts'), content: join(root, 'src/content.ts') },
  outdir: out,
  bundle: true,
  format: 'iife',
  target: 'chrome120',
});
console.log(`Built ${out}`);
