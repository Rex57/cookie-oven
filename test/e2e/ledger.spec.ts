import { chromium, type Page, type Worker } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dist, test, expect, front } from './fixtures.ts';

const totals = (worker: Worker) => worker.evaluate(async () => (await chrome.storage.local.get(['totals'])).totals as Record<string, number> | undefined);
// The packages' text names on one tab of the Ingredients page: "Chocochips: 1 ad trackers deleted" gives ['Chocochips', '1'].
const named = async (popup: Page, view: 'This site' | 'All time') => {
  await period(popup, view).click();
  const names = await popup.getByRole('button', { name: /^\w+: [\d,]+ / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')!));
  return names.map((n) => n.match(/^(\w+): ([\d,]+) /)!.slice(1));
};
// fix F12: the Period choice is two toggle buttons (aria-pressed) in a group.
const period = (popup: Page, name: 'This site' | 'All time') => popup.getByRole('group', { name: 'Period' }).getByRole('button', { name });
// Each package of the popup's Ingredients page: its name, this site ('' when This site is disabled), all time.
const rows = async (popup: Page) => {
  if (!(await popup.getByRole('group', { name: 'Period' }).count())) await popup.getByRole('button', { name: 'Ingredients' }).click();
  const site = (await period(popup, 'This site').isEnabled()) ? await named(popup, 'This site') : [];
  return (await named(popup, 'All time')).map(([name, all], i) => [name, site[i]?.[1] ?? '', all]);
};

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
  // This site again; keyboard focus on the Chocochips package shows its number in a tooltip
  await period(popup, 'This site').click();
  await expect(period(popup, 'This site')).toHaveAttribute('aria-pressed', 'true');
  await expect(period(popup, 'All time')).toHaveAttribute('aria-pressed', 'false');
  // fix F13: one tracker reads in the singular
  await expect(popup.getByRole('button', { name: 'Chocochips: 1 ad tracker deleted' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Butter: 0 analytics trackers deleted' })).toBeVisible();
  await popup.getByRole('button', { name: /^Sugar:/ }).focus();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('button', { name: /^Chocochips:/ })).toBeFocused();
  await expect(popup.getByRole('tooltip')).toHaveText(/^1 ad tracker deleted\s*on this site$/);
  // fix F14: a top-row tooltip opens below its package, clear of the Period buttons
  const [tip, tabs] = await Promise.all([popup.getByRole('tooltip').boundingBox(), popup.getByRole('group', { name: 'Period' }).boundingBox()]);
  expect(tip!.y).toBeGreaterThanOrEqual(tabs!.y + tabs!.height);
  await popup.getByRole('button', { name: /^Chocochips:/ }).hover();
  await expect(popup.getByRole('tooltip')).toHaveCount(1);
});

test('beside about:blank the Ingredients page starts on All time and This site is disabled', async ({ context, openPopup }) => {
  await (await context.newPage()).goto('about:blank');
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  await expect(period(popup, 'All time')).toHaveAttribute('aria-pressed', 'true');
  await expect(period(popup, 'This site')).toBeDisabled();
  await expect(popup.getByRole('button', { name: /^Salt: 0 / })).toBeVisible();
});

test('keyboard: Ingredients opens the page, the cookie comes back with My cookie; with reduced motion no animation runs', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.emulateMedia({ reducedMotion: 'reduce' });
  await popup.reload();
  const none = () => popup.evaluate(() => document.getAnimations().length);
  await popup.getByRole('button', { name: 'Ingredients' }).focus();
  await popup.keyboard.press('Enter');
  await expect(popup.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
  await expect(popup.getByRole('button', { name: /^Flour: 0 / })).toBeVisible();
  await expect(popup.getByRole('img', { name: /cookie with/ })).toHaveCount(0);
  expect(await none()).toBe(0);
  await expect(popup.getByRole('button', { name: 'My cookie' })).toBeFocused();
  await popup.keyboard.press('Enter');
  await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Ingredients' })).toBeFocused();
  expect(await none()).toBe(0);
});

// A browser on a profile directory that outlives it, as the fixtures' context does with a temp profile.
// install: the extension is new in this profile, so the setup tab opens (run 4, D2); wait for it, so the test's page stays the active tab.
async function launch(dir: string, install = false) {
  const context = await chromium.launchPersistentContext(dir, { channel: 'chromium', args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await worker.evaluate(() => chrome.cookies.onChanged.hasListeners());
  const isSetup = (p: Page) => p.url().endsWith('/setup.html');
  if (install && !context.pages().some(isSetup)) await context.waitForEvent('page', isSetup);
  const openPopup = async () => {
    const [popup] = await Promise.all([context.waitForEvent('page'), worker.evaluate((url) => chrome.tabs.create({ url, active: false }), `chrome-extension://${new URL(worker.url()).host}/popup.html`)]);
    await popup.waitForLoadState();
    return popup;
  };
  return { context, worker, openPopup };
}

test('_fbp set and deleted twice counts Chocochips 1; after a browser restart this site shows 0 and all time 1', async ({ server }) => {
  const dir = mkdtempSync(join(tmpdir(), 'cookie-oven-profile-'));
  const first = await launch(dir, true);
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
  await front(popup);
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

test('the packages fly in, and on My cookie the page leaves with its own motion (fix F4)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  const pkg = popup.getByRole('button', { name: /^Salt: / });
  const moves = () => pkg.evaluate((n) => n.parentElement!.getAnimations().length + n.getAnimations().length);
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  expect(await moves()).toBeGreaterThan(0);
  await expect.poll(moves).toBe(0);
  await popup.getByRole('button', { name: 'My cookie' }).click();
  // still there, moving out
  expect(await pkg.count()).toBe(1);
  expect(await moves()).toBeGreaterThan(0);
  expect(await popup.getByRole('heading', { name: 'Ingredients' }).evaluate((h) => h.getAnimations().length)).toBeGreaterThan(0);
  await expect(pkg).toHaveCount(0);
});
