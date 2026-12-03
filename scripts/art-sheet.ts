// D3: renders the art sheet (src/art/Sheet.svelte: every piece at real size and at 4x) to a PNG for the owner.
// node scripts/art-sheet.ts <out.png>. It builds into a temp folder, never into dist/, so the release build holds no sheet.
import { chromium } from '@playwright/test';
import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const outPng = process.argv[2];
if (!outPng) {
  console.error('Usage: node scripts/art-sheet.ts <out.png>');
  process.exit(1);
}
const root = join(import.meta.dirname, '..');
const dir = mkdtempSync(join(tmpdir(), 'cookie-oven-art-'));
await esbuild.build({
  stdin: { contents: "import '../ui/base.css'; import { mount } from 'svelte'; import Sheet from './Sheet.svelte'; mount(Sheet, { target: document.body });", resolveDir: join(root, 'src/art'), loader: 'ts' },
  outfile: join(dir, 'sheet.js'),
  bundle: true,
  format: 'iife',
  conditions: ['svelte', 'browser'],
  plugins: [sveltePlugin()],
  loader: { '.woff2': 'file', '.woff': 'file' },
  logLevel: 'error',
});
cpSync(join(root, 'src/icons'), join(dir, 'icons'), { recursive: true });
writeFileSync(join(dir, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="sheet.css"></head><body><script src="sheet.js"></script></body></html>');

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
await page.goto(pathToFileURL(join(dir, 'index.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1_500); // the tray and door transitions settle
await page.screenshot({ path: resolve(outPng), fullPage: true });
await browser.close();
console.log(`Saved ${resolve(outPng)}`);
