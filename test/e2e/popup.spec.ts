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

test('the popup shows 127.0.0.1 and the cookie; Pause on this site saves the pause, shows two pieces, and the reloaded Complianz copy gets no click', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['deny']);
  const [clickMs] = await page.evaluate(() => (window as any).clickTimes);
  test.info().annotations.push({ type: 'unpaused click ms', description: String(Math.round(clickMs)) });
  expect(clickMs).toBeLessThan(2_500); // half the 5 s no-click window below (flake rule: a bound at least 2 times the slowest seen)
  const popup = await openPopup();
  await expect(popup.getByText('127.0.0.1', { exact: true })).toBeVisible();
  await expect(popup.getByRole('img', { name: 'Ordinary cookie' })).toBeVisible();
  await expect(popup.locator('.half')).toHaveCount(0);
  const pause = popup.getByRole('button', { name: 'Pause on this site' });
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await stored(worker)).paused).toEqual(['127.0.0.1']);
  await expect(popup.getByRole('img', { name: 'Ordinary cookie, broken in two: Cookie Oven is paused on this site' })).toBeVisible();
  await expect(popup.locator('.half')).toHaveCount(2);
  await expect(popup.getByText('Paused on this site', { exact: true })).toBeVisible();
  await page.reload();
  await page.waitForTimeout(5_000);
  expect(await page.evaluate(() => (window as any).clicks)).toEqual([]);
  await expect(page.locator('.cmplz-cookiebanner')).toBeVisible();
});

test('keyboard: a reopened popup of a paused site shows the pieces apart; Enter on Pause resumes, joins them and removes the pause', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('button', { name: 'Help: what each control does' })).toBeFocused();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('button', { name: 'Pause on this site' })).toBeFocused();
  await popup.keyboard.press('Enter');
  await expect.poll(async () => (await stored(worker)).paused).toEqual(['127.0.0.1']);
  await popup.close();

  const again = await openPopup();
  await expect(again.getByRole('button', { name: 'Pause on this site' })).toHaveAttribute('aria-pressed', 'true');
  await expect(again.locator('.half')).toHaveCount(2);
  // apart at once: each piece has its gap transform, with no split animation
  expect(await again.locator('.half').evaluateAll((els) => els.map((e) => getComputedStyle(e).transform !== 'none' && e.getAnimations().length === 0))).toEqual([true, true]);
  await again.getByRole('button', { name: 'Pause on this site' }).focus();
  await again.keyboard.press('Space');
  await expect.poll(async () => (await stored(worker)).paused).toEqual([]);
  await expect(again.locator('.half')).toHaveCount(0);
  await expect(again.getByRole('img', { name: 'Ordinary cookie' })).toBeVisible();
  await expect(again.getByRole('button', { name: 'Pause on this site' })).toHaveAttribute('aria-pressed', 'false');
});

test('beside a page that is not http or https, Pause on this site is disabled, with a text that says why', async ({ context, openPopup }) => {
  await (await context.newPage()).goto('about:blank');
  const popup = await openPopup();
  await expect(popup.getByText('Cookie Oven does not run on this page.', { exact: true })).toBeVisible();
  const pause = popup.getByRole('button', { name: 'Pause on this site' });
  await expect(pause).toBeDisabled();
  await expect(pause).toHaveAccessibleDescription('Cookie Oven does not run on this page.');
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
});

test('"?" shows a note for each control; Esc closes it and the focus is on "?" again', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  const helpButton = popup.getByRole('button', { name: 'Help: what each control does' });
  await helpButton.click();
  const help = popup.getByRole('dialog', { name: 'What each control does' });
  await expect(help.getByRole('listitem')).toHaveText([
    /The site in this tab\./,
    /Turn Cookie Oven off on this site only\./,
    /Your cookie\./,
    /Finish the setup/, // setupDone is false in a new profile
    /Pick a new cookie/,
    /See what Cookie Oven did\./,
  ]);
  await expect(help.getByRole('button', { name: 'Got it' })).toBeFocused();
  await popup.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
  await expect(helpButton).toBeFocused();
  await helpButton.press('Enter');
  await help.getByRole('button', { name: 'Got it' }).click();
  await expect(help).toHaveCount(0);
  await expect(helpButton).toBeFocused();
});

test('reduced motion: the cookie does not turn, and after pause and resume no animation runs', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.emulateMedia({ reducedMotion: 'reduce' });
  await popup.reload();
  const none = () => popup.evaluate(() => document.getAnimations().length);
  await expect(popup.getByRole('img', { name: 'Ordinary cookie' })).toBeVisible();
  expect(await none()).toBe(0);
  await popup.getByRole('button', { name: 'Pause on this site' }).click();
  await expect(popup.locator('.half')).toHaveCount(2);
  expect(await none()).toBe(0);
  await popup.getByRole('button', { name: 'Pause on this site' }).click();
  await expect(popup.locator('.half')).toHaveCount(0);
  expect(await none()).toBe(0);
  await expect.poll(async () => (await stored(worker)).paused).toEqual([]);
});

test('without reduced motion the cookie turns', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await expect(popup.getByRole('img', { name: 'Ordinary cookie' })).toBeVisible();
  const names = await popup.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName));
  expect(names.filter((n) => n.endsWith('-spin'))).toHaveLength(1); // svelte scopes the keyframes name
});
