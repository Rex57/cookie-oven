import { test, expect } from './fixtures.ts';

const stored = (worker: import('@playwright/test').Worker): Promise<Record<string, any>> =>
  worker.evaluate(() => chrome.storage.local.get(['preset', 'paused']));

test('choosing Plain saves Plain, and a new popup shows Plain chosen', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/complianz.html`);
  const popup = await openPopup();
  await expect(popup.getByRole('heading', { name: 'Cookie Oven' })).toBeVisible();
  await popup.getByRole('radio', { name: /^Plain/ }).check();
  await expect.poll(async () => (await stored(worker)).preset?.kind).toBe('plain');
  await popup.close();
  const again = await openPopup();
  await expect(again.getByRole('radio', { name: /^Plain/ })).toBeChecked();
  await expect(again.getByRole('radio', { name: /^Ordinary/ })).not.toBeChecked();
});

test('choosing Custom shows Analytics on and Marketing off; Marketing on saves both on', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/complianz.html`);
  const popup = await openPopup();
  await expect(popup.getByRole('switch', { name: 'Analytics' })).toHaveCount(0);
  await popup.getByRole('radio', { name: /^Custom/ }).check();
  await expect(popup.getByRole('switch', { name: 'Analytics' })).toBeChecked();
  await expect(popup.getByRole('switch', { name: 'Marketing' })).not.toBeChecked();
  await popup.getByRole('switch', { name: 'Marketing' }).check();
  await expect.poll(async () => (await stored(worker)).preset).toEqual({ kind: 'custom', analytics: true, marketing: true });
});

test('the pause switch names 127.0.0.1; on, it saves the pause and the reloaded Complianz copy gets no click', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['deny']);
  const [clickMs] = await page.evaluate(() => (window as any).clickTimes);
  test.info().annotations.push({ type: 'unpaused click ms', description: String(Math.round(clickMs)) });
  expect(clickMs).toBeLessThan(2_500); // half the 5 s no-click window below (flake rule: a bound at least 2 times the slowest seen)
  const popup = await openPopup();
  const pause = popup.getByRole('switch', { name: 'Pause on this site: 127.0.0.1' });
  await expect(pause).not.toBeChecked();
  await pause.check();
  await expect.poll(async () => (await stored(worker)).paused).toEqual(['127.0.0.1']);
  await page.reload();
  await page.waitForTimeout(5_000);
  expect(await page.evaluate(() => (window as any).clicks)).toEqual([]);
  await expect(page.locator('.cmplz-cookiebanner')).toBeVisible();
});

test('beside a page that is not http or https, the pause switch is off and disabled with the D6 text', async ({ context, openPopup }) => {
  await (await context.newPage()).goto('about:blank');
  const popup = await openPopup();
  await expect(popup.getByText('Cookie Oven does not run on this page.', { exact: true })).toBeVisible();
  const pause = popup.getByRole('switch', { name: /^Pause on this site/ });
  await expect(pause).toBeDisabled();
  await expect(pause).not.toBeChecked();
});

test('keyboard only: Tab reaches each control, arrows change the preset, Space flips a switch; names equal visible text', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/complianz.html`);
  await worker.evaluate(() => chrome.storage.local.set({ preset: { kind: 'plain', analytics: true, marketing: false } }));
  const popup = await openPopup();
  await expect(popup.getByRole('radio', { name: /^Plain/ })).toBeChecked();

  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('radio', { name: /^Plain/ })).toBeFocused();
  await popup.keyboard.press('ArrowDown');
  await expect(popup.getByRole('radio', { name: /^Custom/ })).toBeChecked();
  await expect.poll(async () => (await stored(worker)).preset?.kind).toBe('custom');

  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('switch', { name: 'Analytics' })).toBeFocused();
  await popup.keyboard.press('Space');
  await expect(popup.getByRole('switch', { name: 'Analytics' })).not.toBeChecked();
  await expect.poll(async () => (await stored(worker)).preset).toEqual({ kind: 'custom', analytics: false, marketing: false });
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('switch', { name: 'Marketing' })).toBeFocused();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('switch', { name: /^Pause on this site/ })).toBeFocused();
  await popup.keyboard.press('Space');
  await expect.poll(async () => (await stored(worker)).paused).toEqual(['127.0.0.1']);

  for (const control of await popup.locator('input').all()) {
    const visible = (await control.locator('xpath=ancestor::label').innerText()).replace(/\s+/g, ' ').trim();
    await expect(control).toHaveAccessibleName(visible);
  }
});
