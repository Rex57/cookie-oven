import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeRules } from '@duckduckgo/autoconsent';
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
