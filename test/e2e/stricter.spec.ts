import type { Worker } from '@playwright/test';
import { test, expect, front } from './fixtures.ts';

const cookieNames = async (worker: Worker) => (await worker.evaluate(() => chrome.cookies.getAll({}))).map((c) => c.name).sort();
const setPreset = (worker: Worker, kind: string) => worker.evaluate((kind) => chrome.storage.local.set({ preset: { kind, analytics: true, marketing: false } }), kind);

test('with Extra Chocochip the Complianz copy gets accept and no banner on reload; after an order of Ordinary, the reload shows the banner and it gets deny', async ({ context, worker, server, openPopup }) => {
  await setPreset(worker, 'extra');
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html?remember`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['accept']);
  const [clickMs] = await page.evaluate(() => (window as any).clickTimes);
  await page.reload();
  await page.waitForTimeout(Math.max(2 * clickMs, 1_000)); // rubric C: at least 2 times the measured click time
  await expect(page.locator('#cmplz-cookiebanner-container')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).clicks)).toEqual([]);

  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Make an order' }).click();
  await popup.getByRole('button', { name: 'Next card' }).click(); // Extra Chocochip to Ordinary
  await popup.getByRole('button', { name: 'Place order: Ordinary' }).click();
  await expect.poll(() => cookieNames(worker), { timeout: 5_000 }).not.toContain('cmplz_banner-status');
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['deny']);
});

test('_ga set before Ordinary to Plain is gone within 2 s after the change; Ordinary to Extra Chocochip deletes no cookie', async ({ context, worker, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  const set = () => page.evaluate(() => ['_ga', 'theme', 'OptanonConsent'].forEach((n) => (document.cookie = `${n}=1; path=/`)));
  await set();
  await page.waitForTimeout(500);
  expect(await cookieNames(worker)).toEqual(['OptanonConsent', '_ga', 'theme']); // Ordinary keeps them

  const t0 = Date.now();
  await setPreset(worker, 'plain');
  await expect.poll(() => cookieNames(worker), { timeout: 5_000, intervals: [25] }).toEqual(['theme']);
  const ms = Date.now() - t0;
  test.info().annotations.push({ type: 'delete ms after the change', description: String(ms) });
  expect(ms).toBeLessThan(2_000);

  await setPreset(worker, 'ordinary'); // not stricter: deletes nothing
  await set();
  await setPreset(worker, 'extra');
  await page.waitForTimeout(Math.max(2 * ms, 1_000)); // rubric C: at least 2 times the measured delete time
  expect(await cookieNames(worker)).toEqual(['OptanonConsent', '_ga', 'theme']);
});

test('through the order: _ga set under Ordinary is gone within 2 s after an order of Plain', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  await page.evaluate(() => ['_ga', 'theme'].forEach((n) => (document.cookie = `${n}=1; path=/`)));
  await page.waitForTimeout(500);
  expect(await cookieNames(worker)).toEqual(['_ga', 'theme']); // Ordinary keeps them
  const popup = await openPopup();
  await front(popup);
  await popup.getByRole('button', { name: 'Make an order' }).click();
  await popup.getByRole('button', { name: 'Next card' }).click();
  const t0 = Date.now();
  await popup.getByRole('button', { name: 'Place order: Plain' }).click();
  await expect.poll(() => cookieNames(worker), { timeout: 5_000, intervals: [25] }).toEqual(['theme']);
  const ms = Date.now() - t0;
  test.info().annotations.push({ type: 'delete ms after the order', description: String(ms) });
  expect(ms).toBeLessThan(2_000);
});
