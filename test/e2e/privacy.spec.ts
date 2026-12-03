import type { BrowserContext, Locator, Page } from '@playwright/test';
import { test, expect } from './fixtures.ts';

// T-3 (D2): "Privacy" opens privacy.html of the package in a new tab, by mouse and by keyboard (Tab and Enter);
// every request in the browser while it opens stays inside the extension.
async function opensPrivacy(context: BrowserContext, page: Page, link: Locator, how: 'mouse' | 'keyboard') {
  const requests: string[] = [];
  context.on('request', (r) => requests.push(r.url()));
  const open = async () => {
    if (how === 'mouse') return link.click();
    for (let i = 0; i < 20 && !(await link.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
  };
  const [tab] = await Promise.all([context.waitForEvent('page'), open()]);
  await tab.waitForLoadState('load');
  expect(tab.url()).toMatch(/^chrome-extension:\/\/[a-p]{32}\/privacy\.html$/);
  await expect(tab.getByRole('heading', { name: 'Cookie Oven: privacy' })).toBeVisible();
  await expect(tab.getByText('Nothing leaves your device')).toBeVisible();
  expect(requests.some((u) => u.endsWith('/privacy.html'))).toBe(true);
  expect(requests.filter((u) => !u.startsWith('chrome-extension://'))).toEqual([]);
  await tab.close();
}

for (const how of ['mouse', 'keyboard'] as const) {
  test(`Privacy on the setup page opens privacy.html in a new tab, by ${how}`, async ({ context, setupPage }) => {
    await expect(setupPage.getByRole('group', { name: /^Ordinary/ })).toBeVisible();
    await opensPrivacy(context, setupPage, setupPage.getByRole('link', { name: 'Privacy' }), how);
  });

  test(`Privacy in Help opens privacy.html in a new tab, by ${how}`, async ({ context, openPopup }) => {
    const popup = await openPopup();
    await popup.getByRole('button', { name: 'Help: what each control does' }).click();
    await expect(popup.getByRole('button', { name: 'Got it' })).toBeFocused();
    await opensPrivacy(context, popup, popup.getByRole('dialog', { name: 'What each control does' }).getByRole('link', { name: 'Privacy' }), how);
  });
}

test('in Help, Privacy comes before Got it in the tab order, as on screen; the first focus stays on Got it (F5)', async ({ openPopup }) => {
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  const dialog = popup.getByRole('dialog', { name: 'What each control does' });
  const [privacy, gotIt] = [dialog.getByRole('link', { name: 'Privacy' }), dialog.getByRole('button', { name: 'Got it' })];
  await expect(gotIt).toBeFocused();
  expect(await dialog.locator('a, button').evaluateAll((els) => els.map((e) => e.textContent!.trim()))).toEqual(['Privacy', 'Got it']);
  await popup.keyboard.press('Shift+Tab');
  await expect(privacy).toBeFocused();
  await popup.keyboard.press('Tab');
  await expect(gotIt).toBeFocused();
});
