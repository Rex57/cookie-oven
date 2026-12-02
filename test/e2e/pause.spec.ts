import { test, expect } from './fixtures.ts';

test('a paused site keeps its pop-up', async ({ context, worker, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 5_000 }).toEqual(['deny']);
  const [clickMs] = await page.evaluate(() => (window as any).clickTimes);
  test.info().annotations.push({ type: 'unpaused click ms', description: String(Math.round(clickMs)) });
  expect(clickMs).toBeLessThan(2_500); // half the 5 s no-click window below (flake rule: a bound at least 2 times the slowest seen)

  await worker.evaluate(() => chrome.storage.local.set({ paused: ['127.0.0.1'] }));
  await page.reload();
  await page.waitForTimeout(5_000);
  expect(await page.evaluate(() => (window as any).clicks)).toEqual([]);
  await expect(page.locator('.cmplz-cookiebanner')).toBeVisible();
});
