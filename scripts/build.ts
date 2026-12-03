import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import list from '../vendor/open-cookie-database.json' with { type: 'json' };
import { buildCookieTable } from '../src/classifier.ts';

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
cpSync(join(root, '_locales'), join(out, '_locales'), { recursive: true });
copyFileSync(join(root, 'src/popup/popup.html'), join(out, 'popup.html'));
copyFileSync(join(root, 'src/setup/setup.html'), join(out, 'setup.html'));
cpSync(join(root, 'src/icons'), join(out, 'icons'), { recursive: true, filter: (f) => !f.endsWith('.svg') }); // D5: the committed PNGs
await esbuild.build({
  entryPoints: { background: join(root, 'src/background.ts'), content: join(root, 'src/content.ts'), popup: join(root, 'src/popup/popup.ts'), setup: join(root, 'src/setup/setup.ts') },
  outdir: out,
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  loader: { '.woff2': 'file', '.woff': 'file' }, // D6: the bundled font files
  conditions: ['svelte', 'browser'],
  plugins: [
    sveltePlugin(),
    // D9: the background ships the built cookie table in place of src/cookie-table.ts, not the raw list.
    { name: 'cookie-table', setup: (b) => b.onLoad({ filter: /[\\/]src[\\/]cookie-table\.ts$/ }, () => ({ contents: `export default () => (${JSON.stringify(buildCookieTable(list))});` })) },
  ],
  define: { 'globalThis.__DEV__': String(values.dev) },
  minifySyntax: true, // drops the dev-only branches from a release build
});
console.log(`Built ${out}`);
