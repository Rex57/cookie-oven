import type { Page, Worker } from '@playwright/test';
import { test, expect } from './fixtures.ts';

const PRESETS = {
  ordinary: { kind: 'ordinary', analytics: true, marketing: false },
  plain: { kind: 'plain', analytics: true, marketing: false },
  extra: { kind: 'extra', analytics: true, marketing: false },
  customAnalyticsOff: { kind: 'custom', analytics: false, marketing: true },
};

const cookieNames = async (worker: Worker, domain: string) =>
  (await worker.evaluate(() => chrome.cookies.getAll({}))).filter((c) => c.domain.replace(/^\./, '').endsWith(domain)).map((c) => c.name).sort();
const setPreset = (worker: Worker, preset: object) => worker.evaluate((p) => chrome.storage.local.set({ preset: p }), preset);
const setCookies = (page: Page, cookies: string[]) => page.evaluate((cs) => cs.forEach((c) => (document.cookie = c)), cookies);

// Sets the named cookies on the page's host, waits until each of `gone` is deleted, and returns the time that took.
async function timeDeletes(page: Page, worker: Worker, set: string[], gone: string[]) {
  const t0 = Date.now();
  await setCookies(page, set.map((n) => `${n}=1; path=/`));
  await expect.poll(async () => (await cookieNames(worker, '127.0.0.1')).filter((n) => gone.includes(n)), { timeout: 5_000, intervals: [25] }).toEqual([]);
  const ms = Date.now() - t0;
  test.info().annotations.push({ type: 'delete ms', description: String(ms) });
  return ms;
}
// A "no delete" check waits at least 2 times the slowest delete the same test measured (rubric C).
const waitPast = (page: Page, deleteMs: number) => page.waitForTimeout(Math.max(2 * deleteMs, 1_000));

test('with Ordinary, _fbp set by a page is gone within 2 s, while _ga and an unknown cookie stay', async ({ context, worker, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  const ms = await timeDeletes(page, worker, ['_fbp', '_ga', 'theme', 'data-theme'], ['_fbp']);
  expect(ms).toBeLessThan(2_000);
  await waitPast(page, ms);
  expect(await cookieNames(worker, '127.0.0.1')).toEqual(['_ga', 'data-theme', 'theme']); // data-theme: D12
});

test('with Plain, _fbp, _ga and _gid are gone and an unknown cookie stays', async ({ context, worker, server }) => {
  await setPreset(worker, PRESETS.plain);
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  const ms = await timeDeletes(page, worker, ['_fbp', '_ga', '_gid', 'theme'], ['_fbp', '_ga', '_gid']);
  expect(ms).toBeLessThan(2_000);
  await waitPast(page, ms);
  expect(await cookieNames(worker, '127.0.0.1')).toEqual(['theme']);
});

test('with Extra Chocochip, no cookie is deleted', async ({ context, worker, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  const ms = await timeDeletes(page, worker, ['_fbp'], ['_fbp']); // with Ordinary, for the time to wait
  await setPreset(worker, PRESETS.extra);
  await setCookies(page, ['_fbp=2; path=/', '_ga=2; path=/', '_gid=2; path=/']);
  await waitPast(page, ms);
  expect(await cookieNames(worker, '127.0.0.1')).toEqual(['_fbp', '_ga', '_gid']);
});

test('with Custom with analytics off and marketing on, _ga is gone and _fbp stays', async ({ context, worker, server }) => {
  await setPreset(worker, PRESETS.customAnalyticsOff);
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  const ms = await timeDeletes(page, worker, ['_ga', '_fbp'], ['_ga']);
  expect(ms).toBeLessThan(2_000);
  await waitPast(page, ms);
  expect(await cookieNames(worker, '127.0.0.1')).toEqual(['_fbp']);
});

test('with 127.0.0.1 paused, _fbp set by the page stays (D5)', async ({ context, worker, server }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  const ms = await timeDeletes(page, worker, ['_fbp'], ['_fbp']); // without the pause, for the time to wait
  await worker.evaluate(() => chrome.storage.local.set({ paused: ['127.0.0.1'] }));
  await setCookies(page, ['_fbp=2; path=/']);
  await waitPast(page, ms);
  expect(await cookieNames(worker, '127.0.0.1')).toEqual(['_fbp']);
});

test('on a page served as facebook.com, c_user and datr set by the page stay (LB1)', async ({ context, worker, server, facebook }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  const ms = await timeDeletes(page, worker, ['_fbp'], ['_fbp']);
  await page.goto(`${facebook}/blank.html`);
  await setCookies(page, ['c_user=1; domain=facebook.com; path=/; secure', 'datr=1; domain=facebook.com; path=/; secure']);
  await waitPast(page, ms);
  expect(await cookieNames(worker, 'facebook.com')).toEqual(['c_user', 'datr']);
});
