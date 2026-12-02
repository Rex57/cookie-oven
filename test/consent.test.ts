import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeRules, evalSnippets } from '@duckduckgo/autoconsent';
import { handleConsentMessage } from '../src/consent.ts';
import { fakes } from './fakes.ts';

const EXT_ID = 'cookie-oven-id';

function fromContentScript(url: string, frameId = 0) {
  return { id: EXT_ID, url, frameId, tab: { id: 7, url } as chrome.tabs.Tab };
}

async function initRuleNames(url: string) {
  const { deps } = fakes(EXT_ID);
  const reply = await handleConsentMessage({ type: 'init' }, fromContentScript(url), deps) as any;
  return { reply, names: decodeRules(reply.rules.compact).map((r) => r.name) };
}

test('init answers with compact rules for the sender URL, optOut and cosmetic rules on', async () => {
  // '123landbruk.no' has a urlPattern for that site only; 'Complianz banner' has no URL limit (rules.json 18.16.0).
  const own = await initRuleNames('https://www.123landbruk.no/');
  assert.equal(own.reply.type, 'initResp');
  assert.deepEqual(own.reply.rules.autoconsent, []);
  assert.equal(own.reply.config.autoAction, 'optOut');
  assert.equal(own.reply.config.enableCosmeticRules, true);
  assert.ok(own.names.includes('123landbruk.no'));
  assert.ok(own.names.includes('Complianz banner'));

  const other = await initRuleNames('http://127.0.0.1:8080/');
  assert.ok(!other.names.includes('123landbruk.no'));
  assert.ok(other.names.includes('Complianz banner'));
});

test('with Extra Chocochip saved, init gets the full rules (1,712 in 18.16.0) and optIn', async () => {
  const { deps } = fakes(EXT_ID, { preset: { kind: 'extra', analytics: true, marketing: false } });
  const reply = (await handleConsentMessage({ type: 'init' }, fromContentScript('https://a.example/'), deps)) as any;
  assert.equal(reply.config.autoAction, 'optIn');
  assert.equal(reply.config.enableCosmeticRules, true);
  assert.equal(reply.rules.autoconsent.length, 1712);
  assert.equal(reply.rules.compact, undefined);
});

for (const preset of [
  { kind: 'ordinary', analytics: true, marketing: false },
  { kind: 'plain', analytics: true, marketing: false },
  { kind: 'custom', analytics: true, marketing: true },
  { kind: 'custom', analytics: false, marketing: false },
]) {
  test(`with ${JSON.stringify(preset)} saved, init gets the compact rules for the sender URL and optOut`, async () => {
    const { deps } = fakes(EXT_ID, { preset });
    const reply = (await handleConsentMessage({ type: 'init' }, fromContentScript('https://www.123landbruk.no/'), deps)) as any;
    assert.equal(reply.config.autoAction, 'optOut');
    assert.deepEqual(reply.rules.autoconsent, []);
    assert.ok(decodeRules(reply.rules.compact).some((r) => r.name === '123landbruk.no'));
  });
}

const pausedFrames: [string, string, string][] = [
  ['the top frame of a paused site', 'https://example.com/', 'https://example.com/'],
  ['a subdomain of a paused site', 'https://shop.example.com/a', 'https://shop.example.com/a'],
  ['a frame of another domain inside a paused site', 'https://www.example.com/', 'https://consent.cmp-vendor.net/frame'],
];
for (const [kind, tabUrl, frameUrl] of pausedFrames) {
  test(`init from ${kind} gets enabled false`, async () => {
    const { deps } = fakes(EXT_ID, { paused: ['example.com'] });
    const sender = { id: EXT_ID, url: frameUrl, frameId: frameUrl === tabUrl ? 0 : 3, tab: { id: 7, url: tabUrl } as chrome.tabs.Tab };
    const reply = (await handleConsentMessage({ type: 'init' }, sender, deps)) as any;
    assert.equal(reply.config.enabled, false);
  });
}

test('init from a tab on another site gets enabled true', async () => {
  const { deps } = fakes(EXT_ID, { paused: ['example.com'] });
  const reply = (await handleConsentMessage({ type: 'init' }, fromContentScript('https://example.org/'), deps)) as any;
  assert.equal(reply.config.enabled, true);
});

test('eval with a known snippet id runs that snippet once in the sender frame, main world, and replies with its result', async () => {
  const { calls, injections, deps } = fakes(EXT_ID);
  const sender = { id: EXT_ID, url: 'https://a.example/frame', frameId: 4, tab: { id: 9, url: 'https://a.example/' } as chrome.tabs.Tab };
  const reply = await handleConsentMessage({ type: 'eval', id: 'e1', code: 'ignored()', snippetId: 'EVAL_TESTCMP_STEP' }, sender, deps);
  assert.deepEqual(calls, ['executeScript']);
  assert.deepEqual(injections, [{ target: { tabId: 9, frameIds: [4] }, world: 'MAIN', func: evalSnippets.EVAL_TESTCMP_STEP }]);
  assert.deepEqual(reply, { type: 'evalResp', id: 'e1', result: 'fake-result' });
});

test('eval whose executeScript rejects replies evalResp with result false and does not reject', async () => {
  const { deps } = fakes(EXT_ID, {}, { failScripts: true });
  const reply = await handleConsentMessage({ type: 'eval', id: 'e3', snippetId: 'EVAL_TESTCMP_STEP' }, fromContentScript('https://a.example/'), deps);
  assert.deepEqual(reply, { type: 'evalResp', id: 'e3', result: false });
});

for (const snippetId of ['EVAL_DOES_NOT_EXIST', 'constructor', '__proto__', 'toString', undefined, '']) {
  test(`eval with the unknown snippet id ${String(snippetId)} replies false and makes no scripting call`, async () => {
    const { calls, deps } = fakes(EXT_ID);
    const reply = await handleConsentMessage({ type: 'eval', id: 'e2', code: 'alert(1)', snippetId } as any, fromContentScript('https://a.example/'), deps);
    assert.deepEqual(reply, { type: 'evalResp', id: 'e2', result: false });
    assert.deepEqual(calls, []);
  });
}

for (const [kind, hidLines] of [['extra', 0], ['ordinary', 1]] as const) {
  test(`in a development build with ${kind} saved, a cosmetic done message logs ${hidLines} "hid" line`, async (t) => {
    const log = t.mock.method(console, 'log', () => {});
    globalThis.__DEV__ = true;
    t.after(() => { globalThis.__DEV__ = undefined; });
    const { deps } = fakes(EXT_ID, { preset: { kind, analytics: true, marketing: false } });
    const done = { type: 'autoconsentDone', cmp: 'airtrfx', isCosmetic: true };
    assert.equal(await handleConsentMessage(done, fromContentScript('https://a.example/'), deps), undefined);
    const lines = log.mock.calls.map((c) => String(c.arguments[0]));
    assert.equal(lines.filter((l) => l.startsWith('Cookie Oven: hid airtrfx pop-up')).length, hidLines);
  });
}

const badSenders: [string, chrome.runtime.MessageSender][] = [
  ['another extension', { id: 'other-extension', url: 'https://a.example/', frameId: 0, tab: { id: 7 } as chrome.tabs.Tab }],
  ['no sender id', { url: 'https://a.example/', frameId: 0, tab: { id: 7 } as chrome.tabs.Tab }],
  ['no tab (an extension page)', { id: EXT_ID, url: 'chrome-extension://cookie-oven-id/popup.html' }],
  ['neither', {}],
];

for (const [kind, sender] of badSenders) {
  for (const msg of [{ type: 'init', url: 'https://a.example/' }, { type: 'eval', id: '1', code: '', snippetId: 'EVAL_TESTCMP_0' }]) {
    test(`${msg.type} from ${kind} gets no reply and no call`, async () => {
      const { calls, deps } = fakes(EXT_ID);
      assert.equal(await handleConsentMessage(msg, sender, deps), undefined);
      assert.deepEqual(calls, []);
    });
  }
}
