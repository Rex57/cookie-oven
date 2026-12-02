import { test, expect } from './fixtures.ts';

test('Ordinary rejects a Complianz pop-up @smoke', async ({ context, extensionId, server }) => {
  expect(extensionId).toBeTruthy();
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['deny']);
  await expect(page.locator('.cmplz-cookiebanner')).toHaveCount(0);
});

for (const [kind, click] of [['extra', 'accept'], ['plain', 'deny']]) {
  test(`with ${kind} saved, the Complianz copy gets the click on ${click}`, async ({ context, worker, server }) => {
    await worker.evaluate((kind) => chrome.storage.local.set({ preset: { kind, analytics: true, marketing: false } }), kind);
    const page = await context.newPage();
    await page.goto(`${server}/complianz.html`);
    await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual([click]);
  });
}
