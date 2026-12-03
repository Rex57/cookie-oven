// D5: renders the toolbar PNGs with Playwright's Chromium: src/icons/oven-small.svg at 16 and 32 px (A4: clear at real
// size), src/icons/oven.svg at 48 and 128 px. Run it after a change to either SVG and commit the PNGs: node scripts/icons.ts
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, '..', 'src', 'icons');
const svg = (name: string) => readFileSync(join(dir, name)).toString('base64');
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();
for (const size of [16, 32, 48, 128]) {
  await page.setContent(`<style>body { margin: 0 }</style><img width="${size}" height="${size}" src="data:image/svg+xml;base64,${svg(size < 48 ? 'oven-small.svg' : 'oven.svg')}">`);
  await page.locator('img').screenshot({ path: join(dir, `icon-${size}.png`), omitBackground: true });
}
await browser.close();
