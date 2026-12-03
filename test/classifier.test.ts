import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import list from '../vendor/open-cookie-database.json' with { type: 'json' };
import sorted from '../vendor/sorted-names.json' with { type: 'json' };
import { buildCookieTable, classify, riskyNames } from '../src/classifier.ts';

const table = buildCookieTable(list);
const entries = Object.values(list).flat();

// N1: the counts hold only at the commit they were counted; after a bump they are skipped (the class tests and the bump
// check below run at every commit).
const COUNTED = '7786335566460016f07a50705a92fc781c976f6f';
const counted = readFileSync(new URL('../NOTICE', import.meta.url), 'utf8').includes(`at commit ${COUNTED} `);
// The controller's count at 7786335 (decisions.md), less D12's 20 plain words (17 exact, 3 prefixes; 17 move to the host rules,
// lantern, CAID and visitor_id have no host); progress.md names each difference.
test('the cookie table built from the vendored list holds the counted rules', { skip: counted ? false : `the counts were taken at the list's commit ${COUNTED}; NOTICE names another commit` }, () => {
  assert.equal(Object.keys(table.exact).filter((n) => n !== '_ga').length, 941); // less D13's 11 opt-out names
  assert.equal(table.exact._ga, 'analytics');
  assert.equal(table.prefixes.length, 115);
  assert.equal(table.onHost.length, 138);
  assert.equal(new Set([...table.consent, ...table.consentPrefixes]).size, 97);
});

const login: [string, string[]][] = [
  ['google.com', ['HSID', 'SSID', 'APISID', 'SAPISID', 'LSID', 'SIDCC', '__Secure-1PSID', '__Secure-3PSID', '__Secure-1PAPISID', '__Secure-3PAPISID', '__Secure-1PSIDCC', '__Secure-3PSIDCC', '__Secure-1PSIDTS', '__Secure-3PSIDTS']],
  ['.facebook.com', ['c_user', 'datr', 'fr']],
  ['twitter.com', ['auth_token', 'twid', '_twitter_sess']],
  ['.x.com', ['auth_token', 'twid', '_twitter_sess']],
  ['www.linkedin.com', ['bcookie', 'bscookie', 'lidc']],
  ['.instagram.com', ['sessionid', 'ds_user_id', 'ig_did']],
  ['google.de', ['SAPISID']],
  ['m.facebook.com', ['c_user']],
  ['.google.co.uk', ['HSID']], // F6: two-part country suffixes
  ['.google.com.au', ['SAPISID']],
  ['.facebook.co.uk', ['c_user']],
  ['.messenger.com', ['c_user', 'datr']], // D11
  ['.threads.net', ['sessionid', 'ds_user_id']],
  ['.whatsapp.com', ['datr']],
  ['.snapchat.com', ['sc_at']],
  ['app.hubspot.com', ['hubspotapi']],
];
for (const [domain, names] of login) {
  test(`the login cookies on ${domain} give needed (LB1)`, () => {
    for (const name of names) assert.equal(classify(name, domain), 'needed', name);
  });
}

const cases: [string, string, string][] = [
  ['_fbp', 'shop.example', 'marketing'],
  ['hubspotutk', 'shop.example', 'marketing'],
  ['_fbp', 'rex.github.io', 'marketing'], // F5: a github.io site is its own site, not GitHub
  ['_ga', '.foo.github.io', 'analytics'],
  ['_fbp', '.github.com', 'needed'],
  ['_ga', 'shop.example', 'analytics'],
  ['_ga_ABC123', '.shop.example', 'analytics'],
  ['_gid', 'shop.example', 'analytics'],
  ['IDE', '.doubleclick.net', 'marketing'],
  ['IDE', 'ad.doubleclick.net', 'marketing'],
  ['IDE', 'shop.example', 'unknown'],
  ['IDE', 'notdoubleclick.net', 'unknown'],
  ['ide', '.doubleclick.net', 'unknown'],
  ['PHPSESSID', 'shop.example', 'needed'],
  ['sticky_session', 'shop.example', 'needed'],
  ['gcl', 'shop.example', 'unknown'],
  ['OptanonConsent', 'shop.example', 'consent-tool'],
  ['euconsent-v2', 'shop.example', 'consent-tool'],
  ['cookieyes-consent', 'shop.example', 'consent-tool'],
  ['cmplz_banner-status', 'shop.example', 'consent-tool'],
  ['usprivacy', 'shop.example', 'unknown'],
  ['mtm_consent_removed', 'shop.example', 'unknown'],
  ['dtm_gdpr_delete', '.dotomi.com', 'unknown'],
  ['_global_lucky_opt_out', 'shop.example', 'needed'], // D13: an opt-out record
];
for (const [name, domain, want] of cases) {
  test(`classify ${name} on ${domain} gives ${want}`, () => assert.equal(classify(name, domain), want));
}

test('buildCookieTable keeps no rule under or over a needed prefix', () => {
  const t = buildCookieTable({
    Example: [
      { cookie: 'sess_', category: 'Necessary', domain: '', wildcardMatch: '1' },
      { cookie: 'sess_track', category: 'Marketing', domain: '', wildcardMatch: '0' },
      { cookie: 'sess', category: 'Analytics', domain: '', wildcardMatch: '1' },
      { cookie: 'trackme', category: 'Marketing', domain: '', wildcardMatch: '0' },
    ],
  });
  assert.deepEqual(t.exact, { trackme: 'marketing' });
  assert.deepEqual(t.prefixes, []);
});

// D10: a session name is never deleted, whatever the list says.
const sessions: [string, string][] = [
  ['sessionid', 'www.djangoproject.com'],
  ['auth_token', 'shop.example'],
  ['intercom-session-abc', 'app.example'],
  ['QSI_HistorySession', 'shop.example'],
  ['csrftoken', 'shop.example'],
  ['XSRF-TOKEN', 'shop.example'],
  ['my_JWT', 'shop.example'],
  ['userLogin', 'shop.example'],
];
for (const [name, domain] of sessions) {
  test(`the session name ${name} on ${domain} gives needed (D10)`, () => assert.equal(classify(name, domain), 'needed'));
}

test('a list prefix over a common word gives that word no delete class (D8)', () => {
  const t = buildCookieTable({ Example: [{ cookie: 'loca', category: 'Marketing', domain: '', wildcardMatch: '1' }] });
  assert.equal(classify('localTracker', 'shop.example', t), 'marketing');
  for (const name of ['locale', 'LOCALE', 'Locale']) assert.equal(classify(name, 'shop.example', t), 'unknown', name);
});

// F7: a consent-tool name stays consent-tool even with a session word; a login site still wins.
const consentFirst: [string, string, string][] = [
  ['didomi_token', 'www.lemonde.fr', 'consent-tool'],
  ['sessionid', 'www.djangoproject.com', 'needed'],
  ['didomi_token', 'google.com', 'needed'],
];
for (const [name, domain, want] of consentFirst) {
  test(`classify ${name} on ${domain} gives ${want} (F7)`, () => assert.equal(classify(name, domain), want));
}

test('every consent-tool name of the table gives consent-tool on shop.example', () => {
  for (const n of [...table.consent, ...table.consentPrefixes.map((p) => p + 'x9')]) assert.equal(classify(n, 'shop.example'), 'consent-tool', n);
});

// D12: plain-word list names match only on their list host or a subdomain.
const plainWords: [string, string, string][] = [
  ['data-theme', 'shop.example', 'unknown'],
  ['version', 'shop.example', 'unknown'],
  ['hash', 'shop.example', 'unknown'],
  ['sync', 'shop.example', 'unknown'],
  ['guest_id', 'shop.example', 'unknown'],
  ['visitor', 'shop.example', 'unknown'],
  ['visitor_id123', 'shop.example', 'unknown'],
  ['uuid', '.mathtag.com', 'marketing'],
  ['uuid', 'shop.example', 'unknown'],
  ['data-x', 'contextual.media.net', 'marketing'],
  ['lantern', 'shop.example', 'unknown'],
  ['lantern', '.mathtag.com', 'unknown'],
  ['CAID', 'shop.example', 'unknown'],
  ['CAID', 'ads.example.net', 'unknown'],
  ['_fbp', 'shop.example', 'marketing'],
  ['_ga', 'shop.example', 'analytics'],
  ['_gid', 'shop.example', 'analytics'],
];
for (const [name, domain, want] of plainWords) {
  test(`classify ${name} on ${domain} gives ${want} (D12)`, () => assert.equal(classify(name, domain), want));
}

// D13: an opt-out record is never deleted, by the cleanup or the consent reset.
const OPT_OUT_WORD = /optout|opt_out|opt-out|opout/i;
for (const name of ['__gpi_optout', 'optimizelyOptOut', '_cs_optout', 'stg_global_opt_out', 'opout', 'dtm_gpc_optout']) {
  test(`the opt-out record ${name} on shop.example gives needed (D13)`, () => assert.equal(classify(name, 'shop.example'), 'needed'));
}

test('over all list entries: a name with an opt-out word gives no delete class and is not consent-tool (D13)', () => {
  const names = entries.filter((e) => OPT_OUT_WORD.test(e.cookie)).map((e) => (e.wildcardMatch === '1' ? e.cookie + 'x9' : e.cookie));
  assert.ok(names.length >= 13, String(names.length));
  for (const n of names) assert.ok(!['analytics', 'marketing', 'consent-tool'].includes(classify(n, 'shop.example')), n);
});

const COMMON = ['cart', 'lang', 'token', 'login', 'locale', 'session', 'user', 'auth', 'test', 'state'];
const CONSENT_WORD = /consent|cmp|gdpr|optanon|cookielaw|usprivacy|didomi|^cky-/i;
const needed = entries.filter((e) => !['Analytics', 'Marketing'].includes(e.category));
const underNeeded = (name: string) => needed.some((e) => e.cookie === name || (e.wildcardMatch === '1' && name.startsWith(e.cookie)));

test('no rule of the table is a common word, has a consent-tool word, or is a needed name', () => {
  const rules = [...Object.keys(table.exact), ...table.prefixes.map(([p]) => p), ...table.onHost.map(([n]) => n)];
  for (const n of rules) {
    assert.ok(!COMMON.includes(n.toLowerCase()), n);
    assert.ok(!CONSENT_WORD.test(n), n);
    assert.ok(!underNeeded(n), n);
  }
  // A prefix rule must not cover a needed name either.
  for (const [p] of table.prefixes) assert.ok(!needed.some((e) => e.cookie.startsWith(p)), p);
});

test('over all list entries: a common word, a consent-tool word or a needed name never gives a delete class', () => {
  const probes = [
    ...COMMON.flatMap((w) => [w, w.toUpperCase()]),
    ...entries.filter((e) => CONSENT_WORD.test(e.cookie)).map((e) => e.cookie),
    ...needed.map((e) => (e.wildcardMatch === '1' ? e.cookie + 'x1' : e.cookie)),
  ];
  const domains = ['shop.example', ...new Set(entries.map((e) => /^\s*\.?([a-z0-9-]+(?:\.[a-z0-9-]+)+)/.exec(e.domain.toLowerCase())?.[1]).filter((h) => h !== undefined))];
  for (const n of probes) for (const d of domains) assert.ok(!['analytics', 'marketing'].includes(classify(n, d)), `${n} on ${d}`);
});

// T-4 (D3): the bump check. A Marketing or Analytics list name with letters only, or with a session, opt-out or consent
// word, is risky; each risky name must be in vendor/sorted-names.json (a person has sorted it).
const unsorted = (l: typeof list, names: string[]) => riskyNames(l).filter((n) => !names.includes(n));
// The bump check over a list: it fails while a risky name is not sorted, and its message names each one.
const bumpCheck = (l: typeof list, names: string[]) => {
  const missing = unsorted(l, names);
  assert.deepEqual(missing, [], `risky names not in vendor/sorted-names.json: ${missing.join(', ')}`);
};

test('riskyNames gives each Marketing or Analytics name of letters only or with a session, opt-out or consent word; the vendored list passes the bump check', () => {
  const risky = riskyNames(list);
  for (const n of ['td', 'AdID', 'DSID', 'gcl', 'SID', 'HSID', 'AMP_TOKEN', '__gpi_optout', 'ToptOut', '_twitter_sess', 'auth_token', 'BizographicsOptOut', 'obsessionid-']) assert.ok(risky.includes(n), n);
  for (const n of ['_ga', '_fbp', '_gid', 'cookiePreferences']) assert.ok(!risky.includes(n), n); // a sign or a digit and no word; a Functional name
  bumpCheck(list, sorted);
});

const withNames = (...names: [string, string][]) => ({ ...list, Test: names.map(([category, cookie], i) => ({ id: `x${i}`, category, cookie, domain: '', description: '', retentionPeriod: '', dataController: '', privacyLink: '', wildcardMatch: '0' })) });

test('a new Marketing name "theme" fails the bump check, which names it; with "theme" sorted it passes', () => {
  const copy = withNames(['Marketing', 'theme']);
  assert.throws(() => bumpCheck(copy, sorted), /not in vendor\/sorted-names\.json: theme\n/);
  bumpCheck(copy, [...sorted, 'theme']);
});

test('a new Marketing name "theme" and a new Analytics name "sid_token" fail the check, which names both; sorted, they pass', () => {
  const copy = withNames(['Marketing', 'theme'], ['Analytics', 'sid_token']);
  assert.throws(() => bumpCheck(copy, sorted), /sorted-names\.json: sid_token, theme\n/);
  bumpCheck(copy, [...sorted, 'theme', 'sid_token']);
});
