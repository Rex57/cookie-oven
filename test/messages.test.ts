import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRESETS } from '../src/presets.ts';

// T-1 (D9): every text a user sees is a key of _locales/en/messages.json, read with chrome.i18n.getMessage.
const root = join(import.meta.dirname, '..');
const messages = JSON.parse(readFileSync(join(root, '_locales/en/messages.json'), 'utf8'));
const src = readdirSync(join(root, 'src'), { recursive: true })
  .map(String)
  .filter((f) => /\.(ts|svelte|json|html)$/.test(f))
  .map((f) => readFileSync(join(root, 'src', f), 'utf8'))
  .join('\n');
// the keys the code names: getMessage('key') literals in any quote, the manifest's __MSG_key__, and the preset table's keys
const used = new Set([...src.matchAll(/getMessage\((['"`])(\w+)\1/g)].map((m) => m[2]).concat([...src.matchAll(/__MSG_(\w+)__/g)].map((m) => m[1])).concat(PRESETS.flatMap((p) => [p.name, p.label])));

test('each message key that the code or the manifest uses is in messages.json', () => {
  assert.ok(used.size > 50, `only ${used.size} keys found: the scan is broken`);
  assert.deepEqual([...used].filter((k) => !(k in messages)), []);
});

test('each key in messages.json is used', () => {
  assert.deepEqual(Object.keys(messages).filter((k) => !used.has(k)), []);
});
