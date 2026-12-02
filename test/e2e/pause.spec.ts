import { test, expect } from './fixtures.ts';

test('a paused site keeps its pop-up', async ({ context, worker, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 5_000 }).toEqual(['deny']);

  await worker.evaluate(() => chrome.storage.local.set({ paused: ['127.0.0.1'] }));
  await page.reload();
  await page.waitForTimeout(5_000);
  expect(await page.evaluate(() => (window as any).clicks)).toEqual([]);
  await expect(page.locator('.cmplz-cookiebanner')).toBeVisible();
});
