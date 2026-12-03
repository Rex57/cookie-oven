import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import pkg from '../package.json' with { type: 'json' };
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
// D7: package.json holds the one version.
const manifest = JSON.parse(readFileSync(join(root, 'src', `manifest.${target}.json`), 'utf8'));
writeFileSync(join(out, 'manifest.json'), JSON.stringify({ ...manifest, version: pkg.version }, null, 2));
copyFileSync(join(root, 'LICENSE'), join(out, 'LICENSE'));
cpSync(join(root, '_locales'), join(out, '_locales'), { recursive: true });
copyFileSync(join(root, 'src/popup/popup.html'), join(out, 'popup.html'));
copyFileSync(join(root, 'src/setup/setup.html'), join(out, 'setup.html'));
copyFileSync(join(root, 'docs/privacy.html'), join(out, 'privacy.html')); // D2: the same file GitHub Pages serves from docs
cpSync(join(root, 'src/icons'), join(out, 'icons'), { recursive: true, filter: (f) => !f.endsWith('.svg') }); // D5: the committed PNGs
const result = await esbuild.build({
  metafile: true,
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
// D10: the notices: Cookie Oven's NOTICE, then the license file of each npm package with code in the bundle, then the
// vendored list's license. The metafile stays outside the package, for the notices test.
writeFileSync(join(root, 'dist', `${target}.meta.json`), JSON.stringify(result.metafile));
const dirs = [...new Set(Object.keys(result.metafile.inputs).map((f) => f.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter((d) => d !== undefined))].sort();
const licenseOf = (dir: string) => {
  const name = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  if (!name) throw new Error(`No license file in ${dir}`);
  return readFileSync(join(dir, name), 'utf8').trim();
};
const sections = dirs.map((d) => {
  const p = JSON.parse(readFileSync(join(d, 'package.json'), 'utf8'));
  return `== ${p.name} ${p.version} (${p.license}) ==\n\n${licenseOf(d)}`;
});
const ocd = readFileSync(join(root, 'vendor/open-cookie-database.LICENSE'), 'utf8').trim();
writeFileSync(join(out, 'NOTICE.txt'), [readFileSync(join(root, 'NOTICE'), 'utf8').trim(), readFileSync(join(root, 'LICENSE'), 'utf8').trim(), ...sections, `== Open Cookie Database (Apache-2.0) ==\n\n${ocd}`].join('\n\n') + '\n');

// D11: the release zip, with the manifest at its root; a --dev build is not for a store.
if (!values.dev) {
  const zip = join(root, 'dist', `cookie-oven-${target}-${pkg.version}.zip`);
  rmSync(zip, { force: true });
  const z = spawnSync('zip', ['-qrX', zip, '.'], { cwd: out, stdio: 'inherit' });
  if (z.error || z.status !== 0) {
    console.error(`The release zip needs the zip command: ${z.error?.message ?? `zip exited with ${z.status}`}`);
    process.exit(1);
  }
  console.log(`Built ${zip}`);
}
console.log(`Built ${out}`);
