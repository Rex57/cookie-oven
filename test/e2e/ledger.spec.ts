import { chromium, type Page, type Worker } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dist, test, expect } from './fixtures.ts';

const totals = (worker: Worker) => worker.evaluate(async () => (await chrome.storage.local.get(['totals'])).totals as Record<string, number> | undefined);
// Each row of the popup's Ingredients table: its name, this site, all time.
const rows = (popup: Page) =>
  popup.locator('table tbody tr').evaluateAll((trs) => trs.map((tr) => [tr.querySelector('th')!.textContent!.trim(), ...Array.from(tr.querySelectorAll('td')).slice(1).map((td) => td.textContent!.trim())]));

test('with Ordinary, a deleted _fbp shows Chocochips 1 for this site and all time, Flour 1 for the open page (D2, T-3), 0 in the other rows; storage.local holds no site', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  await page.evaluate(() => (document.cookie = '_fbp=1; path=/'));
  await expect.poll(async () => (await totals(worker))?.chocochips).toBe(1);
  expect(await worker.evaluate(() => chrome.cookies.getAll({ name: '_fbp' }))).toEqual([]);
  const popup = await openPopup();
  await expect.poll(() => rows(popup)).toEqual([
    ['Flour', '1', '1'], // the delete was work on the open page's site (D2)
    ['Sugar', '0', '0'],
    ['Chocochips', '1', '1'],
    ['Butter', '0', '0'],
    ['Eggs', '0', '0'],
    ['Salt', '0', '0'],
  ]);
  expect(JSON.stringify(await worker.evaluate(() => chrome.storage.local.get(null)))).not.toContain('127.0.0.1');
});

// A browser on a profile directory that outlives it, as the fixtures' context does with a temp profile.
async function launch(dir: string) {
  const context = await chromium.launchPersistentContext(dir, { channel: 'chromium', args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await worker.evaluate(() => chrome.cookies.onChanged.hasListeners());
  const openPopup = async () => {
    const [popup] = await Promise.all([context.waitForEvent('page'), worker.evaluate((url) => chrome.tabs.create({ url, active: false }), `chrome-extension://${new URL(worker.url()).host}/popup.html`)]);
    await popup.waitForLoadState();
    return popup;
  };
  return { context, worker, openPopup };
}

test('_fbp set and deleted twice counts Chocochips 1; after a browser restart this site shows 0 and all time 1', async ({ server }) => {
  const dir = mkdtempSync(join(tmpdir(), 'cookie-oven-profile-'));
  const first = await launch(dir);
  const page = await first.context.newPage();
  await page.goto(`${server}/blank.html`);
  const t0 = Date.now();
  await page.evaluate(() => (document.cookie = '_fbp=1; path=/'));
  await expect.poll(async () => (await totals(first.worker))?.chocochips, { intervals: [25] }).toBe(1);
  const recordMs = Date.now() - t0;
  test.info().annotations.push({ type: 'record ms', description: String(recordMs) });
  await page.evaluate(() => (document.cookie = '_fbp=2; path=/'));
  await expect.poll(() => first.worker.evaluate(() => chrome.cookies.getAll({ name: '_fbp' })), { intervals: [25] }).toEqual([]);
  await page.waitForTimeout(Math.max(2 * recordMs, 1_000)); // a "no count" wait: 2 times the slowest record this test saw (rubric C)
  const counts = (rs: string[][]) => rs.find(([name]) => name === 'Chocochips')!.slice(1);
  expect(counts(await rows(await first.openPopup()))).toEqual(['1', '1']);
  await first.context.close();

  const second = await launch(dir);
  await (await second.context.newPage()).goto(`${server}/blank.html`);
  const popup = await second.openPopup();
  await expect.poll(async () => counts(await rows(popup))).toEqual(['0', '1']);
  await second.context.close();
});

const thisSite = (rs: string[][], ...names: string[]) => names.map((n) => rs.find(([name]) => name === n)![1]);

test('with Ordinary, the Complianz copy gets deny and the popup shows Sugar 1 and Flour 1; after a reload and a second deny, 2 and 2', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['deny']);
  await expect.poll(async () => (await totals(worker))?.sugar).toBe(1);
  expect(thisSite(await rows(await openPopup()), 'Sugar', 'Flour', 'Eggs')).toEqual(['1', '1', '0']);
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['deny']);
  await expect.poll(async () => (await totals(worker))?.sugar).toBe(2);
  expect(thisSite(await rows(await openPopup()), 'Sugar', 'Flour', 'Eggs')).toEqual(['2', '2', '0']);
});

test('with Ordinary, the hide-only airtrfx pop-up gives Eggs 1 and Flour 1, no Sugar', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/airtrfx.html`);
  await expect(page.locator('.gdpr__cta')).toBeHidden({ timeout: 10_000 });
  await expect.poll(async () => (await totals(worker))?.eggs).toBe(1);
  expect(thisSite(await rows(await openPopup()), 'Sugar', 'Flour', 'Eggs')).toEqual(['0', '1', '1']);
});

test('a page on 127.0.0.1 that sets theme shows Salt 1 for this site', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  await page.evaluate(() => (document.cookie = 'theme=dark; path=/'));
  await expect.poll(async () => (await totals(worker))?.salt).toBe(1);
  expect(thisSite(await rows(await openPopup()), 'Salt')).toEqual(['1']);
});

test('install case: theme set in the profile before the extension gives Salt 0 after the first sweep at Start baking (run 4, D2)', async ({ server }) => {
  const dir = mkdtempSync(join(tmpdir(), 'cookie-oven-profile-'));
  const plain = await chromium.launchPersistentContext(dir, { channel: 'chromium' });
  const before = await plain.newPage();
  await before.goto(`${server}/blank.html`);
  await before.evaluate(() => { document.cookie = 'theme=dark; path=/; max-age=3600'; document.cookie = '_fbp=1; path=/; max-age=3600'; }); // max-age: a session cookie would not outlive the close
  await plain.close();

  const installed = await launch(dir);
  const setup = installed.context.pages().find((p) => p.url().endsWith('/setup.html')) ?? (await installed.context.waitForEvent('page', (p) => p.url().endsWith('/setup.html')));
  const t0 = Date.now();
  await setup.getByRole('button', { name: 'Start baking' }).click();
  await expect.poll(() => installed.worker.evaluate(() => chrome.cookies.getAll({ name: '_fbp' })), { timeout: 10_000, intervals: [25] }).toEqual([]); // the first sweep ran
  const sweepMs = Date.now() - t0;
  test.info().annotations.push({ type: 'install sweep ms', description: String(sweepMs) });
  expect((await installed.worker.evaluate(() => chrome.cookies.getAll({ name: 'theme' }))).length).toBe(1);
  await (await installed.context.newPage()).goto(`${server}/blank.html`);
  await new Promise((r) => setTimeout(r, Math.max(2 * sweepMs, 1_000))); // a "no count" wait: 2 times the sweep this test measured (rubric C)
  const rs = await rows(await installed.openPopup());
  expect([...thisSite(rs, 'Salt'), rs.find(([n]) => n === 'Salt')![2]]).toEqual(['0', '0']);
  expect(thisSite(rs, 'Chocochips')).toEqual(['1']);
  await installed.context.close();
});

test('a tab that leaves 127.0.0.1 for about:blank gets no Flour from a later tracker delete there; a tab still on the page does (D2)', async ({ context, worker, server }) => {
  const siteCounts = () => worker.evaluate(async () => ((await chrome.storage.session.get(['siteCounts'])).siteCounts as any)?.['127.0.0.1'] ?? {});
  const setFbp = (url: string) => worker.evaluate((url) => chrome.cookies.set({ url, name: '_fbp', value: '1' }), url);
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  await page.goto('about:blank');
  const t0 = Date.now();
  await setFbp(server);
  await expect.poll(async () => (await siteCounts()).chocochips, { intervals: [25] }).toBe(1);
  const deleteMs = Date.now() - t0;
  test.info().annotations.push({ type: 'delete ms', description: String(deleteMs) });
  await page.waitForTimeout(Math.max(2 * deleteMs, 1_000)); // a "no count" wait: 2 times the slowest delete this test measured (rubric C)
  expect((await siteCounts()).flour ?? 0).toBe(0);

  await page.goto(`${server}/blank.html`);
  await setFbp(server);
  await expect.poll(async () => (await siteCounts()).flour, { intervals: [25] }).toBe(1);
});
