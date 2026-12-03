import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRESETS, isStricter, policyFor } from '../src/presets.ts';

const messages = JSON.parse(readFileSync(new URL('../_locales/en/messages.json', import.meta.url), 'utf8'));

test('the four presets, in order, with the names and labels of decision "Presets"', () => {
  assert.deepEqual(
    PRESETS.map((p) => [messages[p.name].message, messages[p.label].message]),
    [
      ['Extra Chocochip', 'Accept all cookies'],
      ['Ordinary', 'Say no, remove ad trackers'],
      ['Plain', 'Say no, remove all trackers'],
      ['Custom', 'Make your own mix'],
    ],
  );
});

const cases: [string, Parameters<typeof policyFor>[0], 'accept' | 'reject', string[]][] = [
  ['Extra Chocochip', { kind: 'extra', analytics: true, marketing: false }, 'accept', []],
  ['Ordinary', { kind: 'ordinary', analytics: true, marketing: false }, 'reject', ['marketing']],
  ['Plain', { kind: 'plain', analytics: true, marketing: false }, 'reject', ['analytics', 'marketing']],
  ['Custom, both on', { kind: 'custom', analytics: true, marketing: true }, 'reject', []],
  ['Custom, analytics on', { kind: 'custom', analytics: true, marketing: false }, 'reject', ['marketing']],
  ['Custom, marketing on', { kind: 'custom', analytics: false, marketing: true }, 'reject', ['analytics']],
  ['Custom, both off', { kind: 'custom', analytics: false, marketing: false }, 'reject', ['analytics', 'marketing']],
];
for (const [name, preset, answer, refused] of cases) {
  test(`policy of ${name}: ${answer}, refuses [${refused}]`, () => {
    const policy = policyFor(preset);
    assert.equal(policy.answer, answer);
    assert.deepEqual([...policy.refused].sort(), refused);
  });
}

const P = {
  extra: { kind: 'extra', analytics: true, marketing: false },
  ordinary: { kind: 'ordinary', analytics: true, marketing: false },
  plain: { kind: 'plain', analytics: true, marketing: false },
  customAnalyticsOff: { kind: 'custom', analytics: false, marketing: true },
  customBothOff: { kind: 'custom', analytics: false, marketing: false },
  customBothOn: { kind: 'custom', analytics: true, marketing: true },
} as const;
const stricter: [string, keyof typeof P, keyof typeof P, boolean][] = [
  ['Extra Chocochip to Ordinary', 'extra', 'ordinary', true],
  ['Ordinary to Plain', 'ordinary', 'plain', true],
  ['Custom refusing analytics only to Ordinary', 'customAnalyticsOff', 'ordinary', true],
  ['Ordinary to Custom refusing both', 'ordinary', 'customBothOff', true],
  ['Extra Chocochip to Custom refusing nothing (accept to reject)', 'extra', 'customBothOn', true],
  ['Plain to Ordinary', 'plain', 'ordinary', false],
  ['Ordinary to Extra Chocochip', 'ordinary', 'extra', false],
  ['Ordinary to Ordinary', 'ordinary', 'ordinary', false],
  ['Custom to Custom with the same switches', 'customAnalyticsOff', 'customAnalyticsOff', false],
  ['Custom refusing nothing to Extra Chocochip', 'customBothOn', 'extra', false],
];
for (const [name, from, to, want] of stricter) {
  test(`isStricter: ${name} gives ${want} (D4)`, () => assert.equal(isStricter(P[from], P[to]), want));
}
