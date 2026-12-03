import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCleanup } from '../src/cleanup.ts';
import { readCounts } from '../src/ledger.ts';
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

const jar = (store: string, cookies: Partial<chrome.cookies.Cookie>[]) => cookies.map((c) => cookie({ storeId: store, ...c }));
// The job flags in storage.session; the ledger's keys there are another module's (run 3).
const flags = (session: Record<string, unknown>) => Object.fromEntries(Object.entries(session).filter(([k]) => k.endsWith('Unfinished')));
const removed = (removals: unknown[]) => removals.map((r: any) => `${r.name}@${new URL(r.url).hostname}/${r.storeId}${r.partitionKey ? '/partitioned' : ''}`);

test('sweep removes each refused known cookie in two stores and a partitioned one, and no needed, unknown, consent-tool or login-site cookie', async () => {
  const { removals, deps } = fakes(undefined, {}, {
    jar: {
      '0': jar('0', [
        { name: '_fbp', domain: '.shop.example' },
        { name: '_fbp', domain: 'ads.example', partitionKey: { topLevelSite: 'https://news.example' } },
        { name: '_ga', domain: '.shop.example' }, // Ordinary allows analytics
        { name: 'theme', domain: 'shop.example' },
        { name: 'PHPSESSID', domain: 'shop.example' },
        { name: 'OptanonConsent', domain: '.shop.example' },
        { name: '_fbp', domain: '.facebook.com' },
        { name: 'c_user', domain: '.facebook.com' },
      ]),
      '1': jar('1', [{ name: '_fbp', domain: '.private.example' }]),
    },
  });
  await createCleanup(deps).sweep();
  assert.deepEqual(removed(removals), ['_fbp@shop.example/0', '_fbp@ads.example/0/partitioned', '_fbp@private.example/1']);
});

test('sweep skips the cookies of a paused site (D5)', async () => {
  const { removals, deps } = fakes(undefined, { paused: ['shop.example'] }, { jar: { '0': jar('0', [{ name: '_fbp', domain: '.shop.example' }, { name: '_fbp', domain: '.other.example' }]) } });
  await createCleanup(deps).sweep();
  assert.deepEqual(removed(removals), ['_fbp@other.example/0']);
});

test('resetConsentCookies removes OptanonConsent and cmplz_banner-status in every store, and not usprivacy, a login-site or an unknown cookie', async () => {
  const { removals, deps } = fakes(undefined, {}, {
    jar: {
      '0': jar('0', [
        { name: 'OptanonConsent', domain: '.shop.example' },
        { name: 'usprivacy', domain: '.shop.example' },
        { name: 'OptanonConsent', domain: '.google.com' },
        { name: 'theme', domain: 'shop.example' },
        { name: '_fbp', domain: '.shop.example' },
      ]),
      '1': jar('1', [{ name: 'cmplz_banner-status', domain: 'blog.example', partitionKey: { topLevelSite: 'https://blog.example' } }]),
    },
  });
  await createCleanup(deps).resetConsentCookies();
  assert.deepEqual(removed(removals), ['OptanonConsent@shop.example/0', 'cmplz_banner-status@blog.example/1/partitioned']);
});

test('resetConsentCookies skips a paused site (D5)', async () => {
  const { removals, deps } = fakes(undefined, { paused: ['shop.example'] }, { jar: { '0': jar('0', [{ name: 'OptanonConsent', domain: '.shop.example' }]) } });
  await createCleanup(deps).resetConsentCookies();
  assert.deepEqual(removals, []);
});

for (const job of ['sweep', 'resetConsentCookies'] as const) {
  test(`interrupt: a ${job} that stops after its first remove keeps its flag; the next start finishes it and clears the flag`, async () => {
    const name = job === 'sweep' ? '_fbp' : 'OptanonConsent';
    const stores = { '0': jar('0', [{ name, domain: '.a.example' }]), '1': jar('1', [{ name, domain: '.b.example' }]) };
    const first = fakes(undefined, {}, { jar: stores, interruptAfter: 1 });
    await assert.rejects(createCleanup(first.deps)[job](), /interrupted/);
    assert.equal(first.removals.length, 1);
    assert.notDeepEqual(flags(first.session), {});

    const next = fakes(undefined, {}, { jar: stores, session: first.session });
    await createCleanup(next.deps).resume();
    assert.deepEqual(removed(next.removals), [`${name}@a.example/0`, `${name}@b.example/1`]);
    assert.deepEqual(flags(next.session), {});
  });
}

test('two sweeps started at once run one after the other; when the second stops after a remove, the flag stays set and the next start finishes it', async () => {
  const stores = { '0': jar('0', [{ name: '_fbp', domain: '.a.example' }]), '1': jar('1', [{ name: '_fbp', domain: '.b.example' }]) };
  const f = fakes(undefined, {}, { jar: stores, interruptAfter: 3 }); // the first sweep's 2 removes, then 1 of the second
  const cleanup = createCleanup(f.deps);
  const [first, second] = await Promise.allSettled([cleanup.sweep(), cleanup.sweep()]);
  assert.deepEqual([first.status, second.status], ['fulfilled', 'rejected']);
  assert.equal(f.removals.length, 3);
  assert.deepEqual(flags(f.session), { sweepUnfinished: true });

  const next = fakes(undefined, {}, { jar: stores, session: f.session });
  await createCleanup(next.deps).resume();
  assert.deepEqual(removed(next.removals), ['_fbp@a.example/0', '_fbp@b.example/1']);
  assert.deepEqual(flags(next.session), {});
});

test('a start with no flag runs nothing', async () => {
  const { calls, deps } = fakes(undefined, {}, { jar: { '0': jar('0', [{ name: '_fbp', domain: '.a.example' }]) } });
  await createCleanup(deps).resume();
  assert.deepEqual(calls, ['session.get']);
});

test('in a development build, a delete logs one line with the name and domain, never the value', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  globalThis.__DEV__ = true;
  t.after(() => { globalThis.__DEV__ = undefined; });
  const { deps } = fakes();
  await createCleanup(deps).onCookieChanged(change({ name: '_fbp', value: 'secret-value', domain: '.shop.example' }));
  assert.deepEqual(log.mock.calls.map((c) => c.arguments.join(' ')), ['Cookie Oven: deleted _fbp on .shop.example']);
});

// The ledger records (run 3, T-1): a confirmed delete of a marketing or analytics cookie counts for its site (D3, D4).
const zero = { flour: 0, sugar: 0, chocochips: 0, butter: 0, eggs: 0, salt: 0 };
const PLAIN = { preset: { kind: 'plain', analytics: true, marketing: false } };

test('a confirmed delete of _fbp on .shop.example records chocochips for shop.example', async () => {
  const { deps } = fakes();
  await createCleanup(deps).onCookieChanged(change({ name: '_fbp', domain: '.shop.example' }));
  assert.deepEqual(await readCounts(deps.storage, 'shop.example'), { site: { ...zero, chocochips: 1 }, all: { ...zero, chocochips: 1 } });
});

test("a partitioned _ga records butter for its partition's top site", async () => {
  const { deps } = fakes(undefined, PLAIN);
  await createCleanup(deps).onCookieChanged(change({ name: '_ga', domain: 'stats.example', partitionKey: { topLevelSite: 'https://news.example' } }));
  assert.deepEqual(await readCounts(deps.storage, 'news.example'), { site: { ...zero, butter: 1 }, all: { ...zero, butter: 1 } });
  assert.deepEqual((await readCounts(deps.storage, 'stats.example')).site, zero);
});

test('a sweep that deletes _fbp records it', async () => {
  const { deps } = fakes(undefined, {}, { jar: { '0': jar('0', [{ name: '_fbp', domain: '.shop.example' }]) } });
  await createCleanup(deps).sweep();
  assert.deepEqual(await readCounts(deps.storage, 'shop.example'), { site: { ...zero, chocochips: 1 }, all: { ...zero, chocochips: 1 } });
});

test('resetConsentCookies that deletes OptanonConsent records nothing', async () => {
  const { removals, deps } = fakes(undefined, {}, { jar: { '0': jar('0', [{ name: 'OptanonConsent', domain: '.shop.example' }]) } });
  await createCleanup(deps).resetConsentCookies();
  assert.equal(removals.length, 1);
  assert.deepEqual(await readCounts(deps.storage, 'shop.example'), { site: zero, all: zero });
});

for (const [kind, opts] of [['resolves null', { removeResult: 'null' }], ['rejects', { removeResult: 'reject' }], ['is still there', { stillThere: true }]] as const) {
  test(`a delete that ${kind} records nothing`, async () => {
    const { deps } = fakes(undefined, {}, opts);
    await createCleanup(deps).onCookieChanged(change({ name: '_fbp', domain: '.shop.example' }));
    assert.deepEqual(await readCounts(deps.storage, 'shop.example'), { site: zero, all: zero });
  });
}

test('a confirmed delete in store "1" records nothing', async () => {
  const { removals, deps } = fakes();
  await createCleanup(deps).onCookieChanged(change({ name: '_fbp', domain: '.shop.example', storeId: '1' }));
  assert.equal(removals.length, 1);
  assert.deepEqual(await readCounts(deps.storage, 'shop.example'), { site: zero, all: zero });
});

test('when the storage write of a record rejects, onCookieChanged does not reject and a sweep goes on to the next refused cookie', async () => {
  const one = fakes(undefined, {}, { failWrites: true });
  await createCleanup(one.deps).onCookieChanged(change({ name: '_fbp', domain: '.shop.example' }));
  assert.equal(one.removals.length, 1);
  const many = fakes(undefined, {}, { failWrites: true, jar: { '0': jar('0', [{ name: '_fbp', domain: '.a.example' }, { name: '_fbp', domain: '.b.example' }]) } });
  await createCleanup(many.deps).sweep();
  assert.deepEqual(removed(many.removals), ['_fbp@a.example/0', '_fbp@b.example/0']);
});

// Salt (run 3, T-4): an unknown cookie the change listener sees, once per site and name per browser session (D5).
test('theme set on shop.example gives salt 1, and set again still 1', async () => {
  const { deps } = fakes();
  const cleanup = createCleanup(deps);
  await cleanup.onCookieChanged(change({ name: 'theme', domain: 'shop.example' }));
  await cleanup.onCookieChanged(change({ name: 'theme', domain: 'shop.example' }));
  assert.deepEqual(await readCounts(deps.storage, 'shop.example'), { site: { ...zero, salt: 1 }, all: { ...zero, salt: 1 } });
});

for (const [kind, c, saved] of [
  ['PHPSESSID (needed)', { name: 'PHPSESSID', domain: 'shop.example' }, {}],
  ['OptanonConsent (consent-tool) with Ordinary', { name: 'OptanonConsent', domain: '.shop.example' }, {}],
  ['theme on a paused site', { name: 'theme', domain: 'shop.example' }, { paused: ['shop.example'] }],
  ["theme whose partition's top site is paused", { name: 'theme', domain: 'cdn.example', partitionKey: { topLevelSite: 'https://shop.example' } }, { paused: ['shop.example'] }],
  ['theme in the private store "1"', { name: 'theme', domain: 'shop.example', storeId: '1' }, {}],
] as const) {
  test(`${kind} gives no salt`, async () => {
    const { deps } = fakes(undefined, saved);
    await createCleanup(deps).onCookieChanged(change(c as Partial<chrome.cookies.Cookie>));
    assert.deepEqual((await readCounts(deps.storage, 'shop.example')).all, zero);
  });
}

test("a partitioned theme gives salt to its partition's top site (as D3 for deletes)", async () => {
  const { deps } = fakes();
  await createCleanup(deps).onCookieChanged(change({ name: 'theme', domain: 'cdn.example', partitionKey: { topLevelSite: 'https://news.example' } }));
  assert.deepEqual(await readCounts(deps.storage, 'news.example'), { site: { ...zero, salt: 1 }, all: { ...zero, salt: 1 } });
});

test('a sweep over a jar that holds theme gives no salt', async () => {
  const { deps } = fakes(undefined, {}, { jar: { '0': jar('0', [{ name: 'theme', domain: 'shop.example' }, { name: '_fbp', domain: '.shop.example' }]) } });
  await createCleanup(deps).sweep();
  assert.deepEqual((await readCounts(deps.storage, 'shop.example')).all, { ...zero, chocochips: 1 });
});

test('when the storage write of a salt record rejects, onCookieChanged does not reject', async () => {
  const { deps } = fakes(undefined, {}, { failWrites: true, failSessionWrites: true });
  await createCleanup(deps).onCookieChanged(change({ name: 'theme', domain: 'shop.example' }));
});
