import { test, expect } from './fixtures.ts';

for (const [kind, click] of [['ordinary', 'reject-all'], ['extra', 'accept-all']]) {
  test(`with ${kind} saved, the test pop-up gets the click on ${click}`, async ({ context, worker, server }) => {
    await worker.evaluate((kind) => chrome.storage.local.set({ preset: { kind, analytics: true, marketing: false } }), kind);
    const page = await context.newPage();
    await page.goto(`${server}/testcmp.html`);
    await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual([click]);
  });
}

test('with Ordinary, the hide-only airtrfx pop-up is hidden and no button gets a click', async ({ context, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/airtrfx.html`);
  await expect(page.locator('.gdpr__cta')).toBeHidden({ timeout: 10_000 });
  await expect(page.locator('#gdpr-portal-root')).toHaveCount(1);
  expect(await page.evaluate(() => (window as any).clicks)).toEqual([]);
});
