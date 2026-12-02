import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCleanup } from '../src/cleanup.ts';
import { fakes } from './fakes.ts';

const cookie = (c: Partial<chrome.cookies.Cookie>) =>
  ({ name: '_fbp', value: 'v', domain: '.shop.example', path: '/', secure: false, storeId: '0', hostOnly: false, httpOnly: false, session: false, sameSite: 'lax', ...c }) as chrome.cookies.Cookie;
const change = (c: Partial<chrome.cookies.Cookie>, removed = false, cause = 'explicit') =>
  ({ removed, cause, cookie: cookie(c) }) as chrome.cookies.CookieChangeInfo;

for (const cause of ['explicit', 'overwrite', 'expired', 'evicted', 'expired_overwrite']) {
  test(`a change with removed true (cause ${cause}) makes no call`, async () => {
    const { calls, deps } = fakes();
    await createCleanup(deps).onCookieChanged(change({ name: '_fbp' }, true, cause));
    assert.deepEqual(calls, []);
  });
}

test('a refused secure cookie is removed with its storeId and an https URL of its domain without the dot and its path', async () => {
  const { removals, deps } = fakes();
  await createCleanup(deps).onCookieChanged(change({ name: '_fbp', domain: '.shop.example', path: '/a/b', secure: true, storeId: '0' }));
  assert.deepEqual(removals, [{ url: 'https://shop.example/a/b', name: '_fbp', storeId: '0' }]);
});

test('a refused partitioned cookie is removed with its exact partitionKey, and http when it is not secure', async () => {
  const { removals, deps } = fakes();
  const partitionKey = { topLevelSite: 'https://news.example', hasCrossSiteAncestor: true };
  await createCleanup(deps).onCookieChanged(change({ name: '_fbp', domain: 'ads.example', path: '/', storeId: '1', partitionKey }));
  assert.deepEqual(removals, [{ url: 'http://ads.example/', name: '_fbp', storeId: '1', partitionKey }]);
});

const kept: [string, string, string][] = [
  ['_ga with Ordinary (analytics allowed)', '_ga', 'shop.example'],
  ['an unknown cookie', 'theme', 'shop.example'],
  ['c_user on a login site', 'c_user', '.facebook.com'],
  ['a consent-tool cookie', 'OptanonConsent', 'shop.example'],
];
for (const [kind, name, domain] of kept) {
  test(`${kind} is not removed`, async () => {
    const { calls, deps } = fakes();
    await createCleanup(deps).onCookieChanged(change({ name, domain }));
    assert.ok(!calls.includes('remove'));
  });
}

const presets: [string, object, string[]][] = [
  ['Plain', { kind: 'plain', analytics: true, marketing: false }, ['_fbp', '_ga', '_gid']],
  ['Extra Chocochip', { kind: 'extra', analytics: true, marketing: false }, []],
  ['Custom with analytics off, marketing on', { kind: 'custom', analytics: false, marketing: true }, ['_ga', '_gid']],
];
for (const [kind, preset, gone] of presets) {
  test(`with ${kind}, the removed cookies are ${gone.join(', ') || 'none'}`, async () => {
    const { removals, deps } = fakes(undefined, { preset });
    const cleanup = createCleanup(deps);
    for (const name of ['_fbp', '_ga', '_gid', 'theme']) await cleanup.onCookieChanged(change({ name }));
    assert.deepEqual(removals.map((r: any) => r.name), gone);
  });
}

const pauseCases: [string, string[], Partial<chrome.cookies.Cookie>, boolean][] = [
  ['a refused cookie of a paused site', ['shop.example'], { domain: '.www.shop.example' }, false],
  ["a refused cookie whose partition's top site is paused", ['news.example'], { domain: 'ads.example', partitionKey: { topLevelSite: 'https://news.example' } }, false],
  ['a refused cookie of another site, set while a paused site is open', ['news.example'], { domain: '.ads.example' }, true],
  ['a refused cookie when another site is paused', ['other.example'], { domain: '.shop.example' }, true],
];
for (const [kind, paused, c, removed] of pauseCases) {
  test(`${kind} is ${removed ? '' : 'not '}removed (D5)`, async () => {
    const { removals, deps } = fakes(undefined, { paused });
    await createCleanup(deps).onCookieChanged(change({ name: '_fbp', ...c }));
    assert.equal(removals.length, removed ? 1 : 0);
  });
}

test('a refused cookie in the private store (storeId "1") is removed with that storeId', async () => {
  const { removals, deps } = fakes();
  await createCleanup(deps).onCookieChanged(change({ name: '_fbp', domain: '.shop.example', storeId: '1' }));
  assert.deepEqual(removals, [{ url: 'http://shop.example/', name: '_fbp', storeId: '1' }]);
});

for (const [kind, opts] of [['resolves null', { removeResult: 'null' }], ['rejects', { removeResult: 'reject' }], ['is followed by a read that still finds the cookie', { stillThere: true }]] as const) {
  test(`a remove that ${kind} ends as a failed delete and onCookieChanged does not reject`, async (t) => {
    const log = t.mock.method(console, 'log', () => {});
    globalThis.__DEV__ = true;
    t.after(() => { globalThis.__DEV__ = undefined; });
    const { deps } = fakes(undefined, {}, opts);
    await createCleanup(deps).onCookieChanged(change({ name: '_fbp', domain: '.shop.example' }));
    assert.deepEqual(log.mock.calls.map((c) => c.arguments.join(' ')), ['Cookie Oven: failed to delete _fbp on .shop.example']);
  });
}

test('in a development build, a delete logs one line with the name and domain, never the value', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  globalThis.__DEV__ = true;
  t.after(() => { globalThis.__DEV__ = undefined; });
  const { deps } = fakes();
  await createCleanup(deps).onCookieChanged(change({ name: '_fbp', value: 'secret-value', domain: '.shop.example' }));
  assert.deepEqual(log.mock.calls.map((c) => c.arguments.join(' ')), ['Cookie Oven: deleted _fbp on .shop.example']);
});
