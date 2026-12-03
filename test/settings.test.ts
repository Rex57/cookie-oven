import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishSetup, placeOrder, readSettings, setPaused } from '../src/settings.ts';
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

test('an order saves the preset and the new bake seed in one storage.local.set call', async () => {
  const { deps, calls } = fakes(undefined, { bake: { seed: 1 } });
  await placeOrder(deps.storage, { kind: 'plain', analytics: true, marketing: false }, 98765);
  assert.deepEqual(calls.filter((c) => c === 'set'), ['set']);
  const s = await readSettings(deps.storage);
  assert.deepEqual([s.preset.kind, s.seed], ['plain', 98765]);
});

test('a failed order rejects and keeps the preset and the seed from before', async () => {
  const { deps } = fakes(undefined, { preset: { kind: 'extra', analytics: true, marketing: false }, bake: { seed: 1 } }, { failWrites: true });
  await assert.rejects(placeOrder(deps.storage, { kind: 'plain', analytics: true, marketing: false }, 2), /QUOTA_BYTES/);
  const s = await readSettings(deps.storage);
  assert.deepEqual([s.preset.kind, s.seed], ['extra', 1]);
});

test('Custom with no switches saved starts with analytics on and marketing off (D5)', async () => {
  const { deps } = fakes(undefined, { preset: { kind: 'custom' } });
  assert.deepEqual((await readSettings(deps.storage)).preset, { kind: 'custom', analytics: true, marketing: false });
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
