import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, policyFor } from '../src/presets.ts';

test('the four presets, in order, with the names and labels of decision "Presets"', () => {
  assert.deepEqual(
    PRESETS.map((p) => [p.name, p.label]),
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
