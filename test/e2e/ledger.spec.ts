import type { Page, Worker } from '@playwright/test';
import { test, expect } from './fixtures.ts';

const totals = (worker: Worker) => worker.evaluate(async () => (await chrome.storage.local.get(['totals'])).totals as Record<string, number> | undefined);
// Each row of the popup's Ingredients table: its name, this site, all time.
const rows = (popup: Page) =>
  popup.locator('table tbody tr').evaluateAll((trs) => trs.map((tr) => [tr.querySelector('th')!.textContent!.trim(), ...[...tr.querySelectorAll('td')].slice(1).map((td) => td.textContent!.trim())]));

test('with Ordinary, a deleted _fbp shows Chocochips 1 for this site and all time, 0 in the other rows; storage.local holds no site', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  await page.evaluate(() => (document.cookie = '_fbp=1; path=/'));
  await expect.poll(async () => (await totals(worker))?.chocochips).toBe(1);
  expect(await worker.evaluate(() => chrome.cookies.getAll({ name: '_fbp' }))).toEqual([]);
  const popup = await openPopup();
  await expect.poll(() => rows(popup)).toEqual([
    ['Flour', '0', '0'],
    ['Sugar', '0', '0'],
    ['Chocochips', '1', '1'],
    ['Butter', '0', '0'],
    ['Eggs', '0', '0'],
    ['Salt', '0', '0'],
  ]);
  expect(JSON.stringify(await worker.evaluate(() => chrome.storage.local.get(null)))).not.toContain('127.0.0.1');
});
