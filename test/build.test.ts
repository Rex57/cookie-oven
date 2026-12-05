import { test } from 'node:test';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pkg from '../package.json' with { type: 'json' };

const root = join(import.meta.dirname, '..');
const build = (...args: string[]) => spawnSync(process.execPath, ['scripts/build.ts', ...args], { cwd: root, encoding: 'utf8' });

test('the chromium target writes a manifest with the four design limits', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const m = JSON.parse(readFileSync(join(root, 'dist/chromium/manifest.json'), 'utf8'));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.host_permissions, ['*://*/*']);
  assert.deepEqual(m.permissions, ['scripting', 'storage', 'cookies']);
  assert.deepEqual(m.content_scripts, [{ matches: ['*://*/*'], js: ['content.js'], all_frames: true, run_at: 'document_start' }]);
  assert.equal(m.web_accessible_resources, undefined);
  assert.equal(m.externally_connectable, undefined);
  assert.equal(m.content_security_policy, undefined);
  for (const f of ['background.js', 'content.js']) assert.ok(readFileSync(join(root, 'dist/chromium', f)).length > 0);
});

// The store's automated review rejects a permission that the code does not name (v1.0.0 was rejected for scripting,
// which was reached only through the chrome object passed to handleConsentMessage).
test('the built background script names chrome.<permission>. for each manifest permission', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const m = JSON.parse(readFileSync(join(root, 'dist/chromium/manifest.json'), 'utf8'));
  const js = readFileSync(join(root, 'dist/chromium/background.js'), 'utf8');
  for (const p of m.permissions) assert.ok(js.includes(`chrome.${p}.`), `chrome.${p}. is not in background.js`);
});

test('the build copies _locales; the manifest reads its name, short name and description from it, in English by default (T-1, D8)', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const m = JSON.parse(readFileSync(join(root, 'dist/chromium/manifest.json'), 'utf8'));
  const messages = JSON.parse(readFileSync(join(root, 'dist/chromium/_locales/en/messages.json'), 'utf8'));
  assert.equal(m.default_locale, 'en');
  assert.deepEqual([m.name, m.short_name, m.description], ['__MSG_extName__', '__MSG_extShortName__', '__MSG_extDescription__']);
  assert.equal(messages.extName.message, 'Cookie Oven: cookie consent and cleanup');
  assert.equal(messages.extShortName.message, 'Cookie Oven');
});

// The width and height in a PNG's IHDR chunk.
const pngSize = (file: string) => {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

test('the manifest names the oven icon at 16, 32, 48 and 128 px for the extension and the action, each PNG has its size, and no art sheet ships (D5)', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const m = JSON.parse(readFileSync(join(root, 'dist/chromium/manifest.json'), 'utf8'));
  const icons = { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' };
  assert.deepEqual(m.icons, icons);
  assert.deepEqual(m.action.default_icon, icons);
  for (const [size, file] of Object.entries(icons)) assert.deepEqual(pngSize(join(root, 'dist/chromium', file)), [+size, +size], file);
  const shipped = readdirSync(join(root, 'dist/chromium'), { recursive: true }).map(String);
  assert.deepEqual(shipped.filter((f) => /sheet/i.test(f)), []);
  for (const f of shipped.filter((f) => /\.(js|html)$/.test(f))) assert.doesNotMatch(readFileSync(join(root, 'dist/chromium', f), 'utf8'), /art sheet/i, f);
});

// Cookie Oven's own code in the unminified bundle: the sections esbuild marks with "// src/...".
const ownCode = (js: string) => js.split(/^ {2}\/\/ /m).filter((s) => s.startsWith('src/')).join('\n');

test('the --dev build logs answers, hidden pop-ups and refused evals, and turns on autoconsent logs', () => {
  const run = build('--target', 'chromium', '--dev');
  assert.equal(run.status, 0, run.stderr);
  const own = ownCode(readFileSync(join(root, 'dist/chromium/background.js'), 'utf8'));
  assert.ok(own.includes('src/consent.ts'));
  assert.match(own, /console\.log\(`Cookie Oven: \$\{msg\.cmp\} /);
  assert.match(own, /console\.log\(`Cookie Oven: hid /);
  assert.match(own, /console\.log\(`Cookie Oven: error on \$\{sender\.url\}`, msg\.details\)/);
  assert.match(own, /console\.log\(`Cookie Oven: refused eval /);
  assert.match(own, /console\.log\(`Cookie Oven: eval \$\{id\} failed on /);
  assert.match(own, /logs: \{ lifecycle: /);
  assert.match(own, /console\.log\(`Cookie Oven: \$\{deleted \? "deleted" : "failed to delete"\} \$\{cookie\.name\} on \$\{cookie\.domain\}`\)/);
});

test('the release build holds no console call of Cookie Oven\'s own code', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const own = ownCode(readFileSync(join(root, 'dist/chromium/background.js'), 'utf8'));
  assert.ok(own.includes('src/consent.ts') && own.includes('src/cleanup.ts') && own.includes('src/classifier.ts'));
  assert.doesNotMatch(own, /console\./);
  assert.doesNotMatch(own, /__DEV__/);
  // D9: the bundle holds the built cookie table, not the raw list.
  const all = readFileSync(join(root, 'dist/chromium/background.js'), 'utf8');
  assert.match(all, /_fbp: "marketing"/);
  assert.doesNotMatch(all, /dataController|retentionPeriod/);
});

for (const args of [['--target', 'safari'], [], ['--target', 'firefox']]) {
  test(`build ${args.join(' ') || 'with no target'} ends with exit code 1 and names the targets`, () => {
    const run = build(...args);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /chromium/);
  });
}

test('the 16 and 32 px icons are the simple oven: a bold dark outline and one window, not the full art scaled down (A4)', async () => {
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    const page = await browser.newPage();
    for (const size of [16, 32]) {
      const png = readFileSync(join(root, 'src/icons', `icon-${size}.png`)).toString('base64');
      // per row through the window: the first and the last opaque pixel (the outline) is dark ink, and the row reads as
      // outline, body, window, body, outline: at most 5 runs of the nearest palette colour (no cookie, no chips, no knobs)
      const rows = await page.evaluate(async ([src, n]) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = new OffscreenCanvas(n, n).getContext('2d')!;
        c.drawImage(img, 0, 0);
        const d = c.getImageData(0, 0, n, n).data;
        const palette = [[0x19, 0x03, 0x00], [0xfb, 0x5e, 0x0d], [0xff, 0xb3, 0x47], [0xff, 0xf8, 0xf2], [0xf2, 0xc9, 0x8e]];
        const near = (p: number[]) => palette.map((q, i) => [q.reduce((s, v, k) => s + (v - p[k]) ** 2, 0), i]).sort((a, b) => a[0] - b[0])[0][1];
        const out = [];
        for (let y = Math.round(n * 0.55); y < Math.round(n * 0.75); y++) {
          const row = Array.from({ length: n }, (_, x) => [...d.slice((y * n + x) * 4, (y * n + x) * 4 + 4)]).filter((p) => p[3] > 200);
          const runs = row.map(near).filter((v, i, a) => i === 0 || v !== a[i - 1]).length;
          out.push({ y, runs, edges: [row[0], row.at(-1)!].map(([r, g, b]) => r + g + b) });
        }
        return out;
      }, [`data:image/png;base64,${png}`, size] as const);
      for (const { y, runs, edges } of rows) {
        assert.ok(edges.every((s) => s < 240), `icon-${size} row ${y}: an outline pixel with r+g+b ${edges}`);
        assert.ok(runs <= 5, `icon-${size} row ${y}: ${runs} colour runs`);
      }
    }
  } finally {
    await browser.close();
  }
});

test('dist/chromium/privacy.html is byte-equal to docs/privacy.html and names each permission and host permission (T-3, D2)', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const page = readFileSync(join(root, 'dist/chromium/privacy.html'));
  assert.ok(page.equals(readFileSync(join(root, 'docs/privacy.html'))));
  const m = JSON.parse(readFileSync(join(root, 'dist/chromium/manifest.json'), 'utf8'));
  const text = page.toString('utf8');
  assert.deepEqual([...m.permissions, ...m.host_permissions].filter((p: string) => !text.includes(`<code>${p}</code>`)), []);
});

// T-2: the release package (D7, D10, D11).
const zipFile = join(root, `dist/cookie-oven-chromium-${pkg.version}.zip`);
const unzip = (...args: string[]) => spawnSync('unzip', args, { encoding: 'utf8' }).stdout;

test('the release build writes dist/cookie-oven-chromium-<version>.zip: the manifest at its root with the version of package.json, the notices, LICENSE and _locales, and no source map', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const names = unzip('-Z1', zipFile).trim().split('\n');
  for (const f of ['manifest.json', 'NOTICE.txt', 'LICENSE', '_locales/en/messages.json', 'background.js', 'popup.html']) assert.ok(names.includes(f), `${f} not in the zip: ${names}`);
  assert.deepEqual(names.filter((f) => f.endsWith('.map')), []);
  assert.equal(JSON.parse(unzip('-p', zipFile, 'manifest.json')).version, pkg.version);
});

test('the notices file holds the license text of each npm package with code in the bundle (esbuild metafile), the font and the vendored list', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const notices = readFileSync(join(root, 'dist/chromium/NOTICE.txt'), 'utf8');
  const meta = JSON.parse(readFileSync(join(root, 'dist/chromium.meta.json'), 'utf8'));
  // each package folder under node_modules that an input of the bundle comes from
  const dirs = [...new Set(Object.keys(meta.inputs).map((f: string) => f.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter((d): d is string => !!d))];
  const names = dirs.map((d) => d.split('node_modules/').at(-1)!);
  for (const p of ['@duckduckgo/autoconsent', 'tldts', 'svelte', '@fontsource/bodoni-moda']) assert.ok(names.includes(p), `${p} is not in the metafile: ${names}`);
  const text = (d: string) => readFileSync(join(root, d, readdirSync(join(root, d)).find((f) => /^licen[cs]e/i.test(f))!), 'utf8').trim();
  assert.deepEqual(names.filter((p, i) => !notices.includes(text(dirs[i]))), []);
  assert.match(notices, /SIL Open Font License, Version 1\.1/);
  assert.ok(notices.includes(readFileSync(join(root, 'vendor/open-cookie-database.LICENSE'), 'utf8').trim()), 'the Open Cookie Database license');
  assert.match(notices, /Open Cookie Database[\s\S]*commit [0-9a-f]{40}/);
  assert.ok(notices.includes(readFileSync(join(root, 'LICENSE'), 'utf8').trim()), 'Cookie Oven LICENSE');
});

test('the release background.js holds none of the log lines that a --dev build holds', () => {
  const dev = build('--target', 'chromium', '--dev');
  assert.equal(dev.status, 0, dev.stderr);
  const lines = [...ownCode(readFileSync(join(root, 'dist/chromium/background.js'), 'utf8')).matchAll(/console\.log\([^\n]*/g)].map((m) => m[0]);
  assert.ok(lines.length >= 5, `only ${lines.length} dev log lines found`);
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const release = readFileSync(join(root, 'dist/chromium/background.js'), 'utf8');
  assert.deepEqual(lines.filter((l) => release.includes(l)), []);
  assert.doesNotMatch(release, /Cookie Oven: /);
});

test('with no zip command on PATH the build exits non-zero and its message names zip', () => {
  // The failed build removes the old zip: keep a copy and put it back, so the test leaves dist/ as it found it.
  const had = existsSync(zipFile);
  const kept = join(mkdtempSync(join(tmpdir(), 'cookie-oven-zip-')), 'kept.zip');
  if (had) copyFileSync(zipFile, kept);
  try {
    const run = spawnSync(process.execPath, ['scripts/build.ts', '--target', 'chromium'], { cwd: root, encoding: 'utf8', env: { PATH: '/nonexistent' } });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /zip command/);
    assert.equal(existsSync(zipFile), false);
  } finally {
    if (had) copyFileSync(kept, zipFile);
  }
  assert.equal(existsSync(zipFile), had);
});
