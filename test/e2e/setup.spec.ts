import { test, expect } from './fixtures.ts';

test('keyboard only: Tab reaches the card, arrows change it, Custom shows the Toppings as switches, Enter on Start baking saves', async ({ worker, setupPage }) => {
  const page = setupPage;
  await expect(page.getByRole('group', { name: /^Ordinary/ })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('group', { name: /^Ordinary/ })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('group', { name: /^Plain/ })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('group', { name: /^Ordinary/ })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('group', { name: /^Extra Chocochip/ })).toBeFocused();
  await page.keyboard.press('ArrowLeft'); // wraps round to the last card
  await expect(page.getByRole('group', { name: /^Custom/ })).toBeFocused();

  await expect(page.getByRole('switch', { name: /^Analytics chips/ })).toBeChecked();
  await expect(page.getByRole('switch', { name: /^Marketing chips/ })).not.toBeChecked();
  await expect(page.getByRole('switch', { name: /^Site settings/ })).toBeDisabled();
  for (const name of ['Previous card', 'Next card']) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name })).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(page.getByRole('switch', { name: /^Analytics chips/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('switch', { name: /^Marketing chips/ })).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab'); // Site settings is locked (disabled), so Tab skips it
  await expect(page.getByRole('button', { name: 'Start baking' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => worker.evaluate(() => chrome.storage.local.get(['preset', 'setupDone']))).toEqual({ preset: { kind: 'custom', analytics: true, marketing: true }, setupDone: true });
});

test('the buttons change the card: Next card from Ordinary shows Plain, Previous card goes back', async ({ setupPage: page }) => {
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.getByRole('group', { name: /^Plain/ })).toBeVisible();
  await page.getByRole('button', { name: 'Previous card' }).click();
  await expect(page.getByRole('group', { name: /^Ordinary/ })).toBeVisible();
});

test('the popup shows Finish setup before Start baking, which opens setup.html; after Start baking it does not show', async ({ context, server, openPopup, setupPage }) => {
  await setupPage.close();
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  const [setup] = await Promise.all([context.waitForEvent('page'), popup.getByRole('button', { name: 'Finish setup' }).click()]);
  await expect(setup).toHaveURL(/\/setup\.html$/);
  await setup.getByRole('button', { name: 'Start baking' }).click();
  await expect(setup.getByText('Your oven is on.')).toBeVisible();
  const again = await openPopup();
  await expect(again.getByRole('heading', { name: 'Cookie Oven' })).toBeVisible();
  await expect(again.getByRole('button', { name: 'Finish setup' })).toHaveCount(0);
});

test('the setup page makes no request outside the extension, uses the bundled font, and runs no animation with reduced motion', async ({ setupPage: page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.getByRole('group', { name: /^Ordinary/ })).toBeVisible();
  // fix F9: a FontFace of the bundled Bodoni Moda has loaded (document.fonts.check is true even with no such face)
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [...document.fonts].filter((f) => f.family.replace(/["']/g, '') === 'Bodoni Moda').map((f) => f.status))).toContain('loaded');
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.getByRole('group', { name: /^Plain/ })).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.getByRole('group', { name: /^Plain/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('switch', { name: /^Analytics chips/ })).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  // fix F8: a Toppings switch has a CSS transition; with reduced motion none runs, right after the click
  expect(await page.getByRole('switch', { name: /^Marketing chips/ }).evaluate((s) => ((s as HTMLElement).click(), document.getAnimations().length))).toBe(0);
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.filter((u) => !u.startsWith('chrome-extension://'))).toEqual([]);
});

test('reduced motion turned on while the setup page is open: a card change runs no animation (fix F7)', async ({ setupPage: page }) => {
  await expect(page.getByRole('group', { name: /^Ordinary/ })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' }); // no reload
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.getByRole('group', { name: /^Plain/ })).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
