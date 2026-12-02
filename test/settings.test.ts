import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSettings, setPreset } from '../src/settings.ts';
import { fakes } from './fakes.ts';

test('empty storage: Ordinary and no paused site (D4)', async () => {
  const { deps } = fakes();
  const s = await readSettings(deps.storage);
  assert.equal(s.preset.kind, 'ordinary');
  assert.deepEqual(s.paused, []);
});

test('Custom with no switches saved starts with analytics on and marketing off (D5)', async () => {
  const { deps } = fakes(undefined, { preset: { kind: 'custom' } });
  assert.deepEqual((await readSettings(deps.storage)).preset, { kind: 'custom', analytics: true, marketing: false });
});

test('a preset that was set is read back', async () => {
  const { deps } = fakes();
  await setPreset(deps.storage, { kind: 'plain', analytics: false, marketing: true });
  assert.deepEqual((await readSettings(deps.storage)).preset, { kind: 'plain', analytics: false, marketing: true });
});

test('a failed write rejects with its error and keeps the preset from before', async () => {
  const { deps } = fakes(undefined, { preset: { kind: 'extra', analytics: true, marketing: false } }, { failWrites: true });
  await assert.rejects(setPreset(deps.storage, { kind: 'plain', analytics: true, marketing: false }), /QUOTA_BYTES/);
  assert.equal((await readSettings(deps.storage)).preset.kind, 'extra');
});
