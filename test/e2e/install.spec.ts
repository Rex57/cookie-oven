import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pkg from '../../package.json' with { type: 'json' };
import { dist, test, expect } from './fixtures.ts';

test('chrome://extensions shows the name from _locales (T-1, D8)', async ({ context, worker }) => {
  const page = await context.newPage();
  await page.goto('chrome://extensions');
  await expect(page.getByText('Cookie Oven: cookie consent and cleanup', { exact: true })).toBeVisible();
});

test('the release zip, unpacked into a new folder, loads as an extension: the service worker starts and the popup shows the cookie (T-2, D11)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cookie-oven-zip-'));
  execFileSync('unzip', ['-q', join(dist, '..', `cookie-oven-chromium-${pkg.version}.zip`), '-d', dir]);
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`] });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    expect(await worker.evaluate(() => chrome.runtime.getManifest().version)).toBe(pkg.version);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
    await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('cookies held before the install stay until Start baking; after Plain and Start baking, _fbp, _ga and OptanonConsent are gone within 10 s, an unknown cookie stays (run 4, D2)', async ({ server }) => {
  const profile = mkdtempSync(join(tmpdir(), 'cookie-oven-profile-'));
  // The profile used first without the extension: persistent cookies, so they outlive the browser.
  const before = await chromium.launchPersistentContext(profile, { channel: 'chromium' });
  const page = await before.newPage();
  await page.goto(`${server}/blank.html`);
  await page.evaluate(() => ['_fbp', '_ga', 'OptanonConsent', 'theme'].forEach((n) => (document.cookie = `${n}=1; path=/; max-age=3600`)));
  await before.close();

  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const names = async () => (await worker.evaluate(() => chrome.cookies.getAll({}))).map((c) => c.name).sort();
    const setup = context.pages().find((p) => p.url().endsWith('/setup.html')) ?? (await context.waitForEvent('page', (p) => p.url().endsWith('/setup.html')));
    await expect(setup.getByRole('group', { name: /^Ordinary/ })).toBeVisible();
    expect(await names()).toEqual(['OptanonConsent', '_fbp', '_ga', 'theme']);
    // No sweep at install: wait 10 s, at least 2 times the slowest delete time this test accepts below (rubric C).
    await setup.waitForTimeout(10_000);
    expect(await names()).toEqual(['OptanonConsent', '_fbp', '_ga', 'theme']);

    // Plain by a drag to the left, twice (Ordinary, Plain): the mouse path.
    const card = setup.getByRole('group', { name: /^Ordinary/ });
    const box = (await card.boundingBox())!;
    await setup.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await setup.mouse.down();
    await setup.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2, { steps: 5 });
    await setup.mouse.up();
    await expect(setup.getByRole('group', { name: /^Plain/ })).toBeVisible();

    const t0 = Date.now();
    await setup.getByRole('button', { name: 'Start baking' }).click();
    await expect.poll(names, { timeout: 10_000, intervals: [50] }).toEqual(['theme']);
    const ms = Date.now() - t0;
    test.info().annotations.push({ type: 'delete ms after Start baking', description: String(ms) });
    expect(ms).toBeLessThan(5_000); // keeps the 10 s no-sweep wait above at least 2 times this time
    expect(await worker.evaluate(() => chrome.storage.local.get(['preset', 'setupDone']))).toEqual({ preset: { kind: 'plain', analytics: true, marketing: false }, setupDone: true });
  } finally {
    await context.close();
  }
});
