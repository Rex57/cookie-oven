import { test, expect } from './fixtures.ts';

const overflow = (page: import('@playwright/test').Page) =>
  page.evaluate(() => [document.documentElement, document.body].map((el) => getComputedStyle(el).overflowY));

test('after a hide, the scroll lock is gone and the page scrolls', async ({ context, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/airtrfx-scroll-lock.html`);
  await expect(page.locator('.gdpr__cta')).toBeHidden({ timeout: 10_000 });
  await expect.poll(() => overflow(page)).not.toContain('hidden');
  await page.mouse.move(200, 200);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test('with Extra Chocochip, a hide-only pop-up answered by its accept click leaves the scroll lock alone', async ({ context, worker, server }) => {
  await worker.evaluate(() => chrome.storage.local.set({ preset: { kind: 'extra', analytics: true, marketing: false } }));
  const page = await context.newPage();
  await page.goto(`${server}/airtrfx-scroll-lock.html`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 5_000 }).toEqual(['gdpr__cta']);
  await page.waitForTimeout(5_000);
  expect((await overflow(page))[1]).toBe('hidden');
});

test('a page with a scroll lock and no pop-up keeps its lock', async ({ context, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/scroll-lock.html`);
  await page.waitForTimeout(5_000);
  expect((await overflow(page))[1]).toBe('hidden');
});

test('a pop-up answered by a click leaves the scroll lock alone', async ({ context, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html?scroll-lock`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['deny']);
  await page.waitForTimeout(1_000);
  expect((await overflow(page))[1]).toBe('hidden');
});

test('a paused site keeps its scroll lock', async ({ context, worker, server }) => {
  await worker.evaluate(() => chrome.storage.local.set({ paused: ['127.0.0.1'] }));
  const page = await context.newPage();
  await page.goto(`${server}/airtrfx-scroll-lock.html`);
  await page.waitForTimeout(5_000);
  expect((await overflow(page))[1]).toBe('hidden');
});
