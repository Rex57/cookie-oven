// D5: renders src/icons/oven.svg to the toolbar PNGs (16, 32, 48 and 128 px) with Playwright's Chromium.
// Run it after a change to oven.svg and commit the PNGs: node scripts/icons.ts
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, '..', 'src', 'icons');
const svg = readFileSync(join(dir, 'oven.svg')).toString('base64');
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();
for (const size of [16, 32, 48, 128]) {
  await page.setContent(`<style>body { margin: 0 }</style><img width="${size}" height="${size}" src="data:image/svg+xml;base64,${svg}">`);
  await page.locator('img').screenshot({ path: join(dir, `icon-${size}.png`), omitBackground: true });
}
await browser.close();
