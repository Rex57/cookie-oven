import { chromium } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dist, test, expect } from './fixtures.ts';

test('cookies held before the install: _fbp and OptanonConsent are gone within 10 s after it, an unknown cookie stays (D2)', async ({ server }) => {
  const profile = mkdtempSync(join(tmpdir(), 'cookie-oven-profile-'));
  // The profile used first without the extension: persistent cookies, so they outlive the browser.
  const before = await chromium.launchPersistentContext(profile, { channel: 'chromium' });
  const page = await before.newPage();
  await page.goto(`${server}/blank.html`);
  await page.evaluate(() => ['_fbp', 'OptanonConsent', 'theme'].forEach((n) => (document.cookie = `${n}=1; path=/; max-age=3600`)));
  await before.close();

  const t0 = Date.now();
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const names = async () => (await worker.evaluate(() => chrome.cookies.getAll({}))).map((c) => c.name).sort();
    await expect.poll(names, { timeout: 10_000, intervals: [50] }).toEqual(['theme']);
    const ms = Date.now() - t0;
    test.info().annotations.push({ type: 'delete ms after launch', description: String(ms) });
    expect(ms).toBeLessThan(10_000); // slowest seen: 3,007 ms in the full parallel run (Triage stop 2: at least 2 times that)
    await new Promise((r) => setTimeout(r, Math.max(2 * ms, 1_000))); // rubric C: at least 2 times the measured delete time
    expect(await names()).toEqual(['theme']);
  } finally {
    await context.close();
  }
});
