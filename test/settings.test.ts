import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishSetup, readSettings, setPaused, setPreset } from '../src/settings.ts';
import { fakes } from './fakes.ts';

test('empty storage: Ordinary and no paused site (D4)', async () => {
  const { deps } = fakes();
  const s = await readSettings(deps.storage);
  assert.equal(s.preset.kind, 'ordinary');
  assert.deepEqual(s.paused, []);
});

test('empty storage: setupDone is false (run 4, D2)', async () => {
  const { deps } = fakes();
  assert.equal((await readSettings(deps.storage)).setupDone, false);
});

test('the bake seed: none stored gives undefined (the fixed first cookie); a stored bake gives its seed', async () => {
  assert.equal((await readSettings(fakes().deps.storage)).seed, undefined);
  assert.equal((await readSettings(fakes(undefined, { bake: { seed: 12345 } }).deps.storage)).seed, 12345);
});

test('Start baking saves the preset and setupDone true in one storage.local.set call', async () => {
  const { deps, calls } = fakes();
  await finishSetup(deps.storage, { kind: 'plain', analytics: true, marketing: false });
  assert.deepEqual(calls.filter((c) => c === 'set'), ['set']);
  const s = await readSettings(deps.storage);
  assert.deepEqual(s.preset, { kind: 'plain', analytics: true, marketing: false });
  assert.equal(s.setupDone, true);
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

test('pausing a site twice keeps one entry', async () => {
  const { deps } = fakes();
  await setPaused(deps.storage, 'example.com', true);
  await setPaused(deps.storage, 'example.com', true);
  assert.deepEqual((await readSettings(deps.storage)).paused, ['example.com']);
});

test('turning the pause off removes that site and keeps the others', async () => {
  const { deps } = fakes(undefined, { paused: ['a.example', 'example.com', 'b.example'] });
  await setPaused(deps.storage, 'example.com', false);
  assert.deepEqual((await readSettings(deps.storage)).paused, ['a.example', 'b.example']);
});

test('a failed pause write rejects and keeps the paused sites from before', async () => {
  const { deps } = fakes(undefined, { paused: ['a.example'] }, { failWrites: true });
  await assert.rejects(setPaused(deps.storage, 'example.com', true), /QUOTA_BYTES/);
  await assert.rejects(setPaused(deps.storage, 'a.example', false), /QUOTA_BYTES/);
  assert.deepEqual((await readSettings(deps.storage)).paused, ['a.example']);
});
