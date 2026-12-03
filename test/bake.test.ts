import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bake, chipsFor, makeCrack, rng } from '../src/bake.ts';
import type { Preset } from '../src/presets.ts';

const ordinary: Preset = { kind: 'ordinary', analytics: true, marketing: false };

test('the same seed gives the same cookie: shape, colour and chip places', () => {
  assert.deepEqual(bake(42, ordinary), bake(42, ordinary));
});

test('two different seeds give different cookies', () => {
  const [a, b] = [bake(1, ordinary), bake(2, ordinary)];
  assert.notEqual(a.d, b.d);
  assert.notDeepEqual(a.chips, b.chips);
});

test('more chips add places and never move the old ones', () => {
  const extra = bake(7, { ...ordinary, kind: 'extra' });
  assert.deepEqual(bake(7, ordinary).chips, extra.chips.slice(0, 5));
});

test('every one of 2,000 seeds has room for 14 chips', () => {
  for (let seed = 1; seed <= 2000; seed++) assert.equal(bake(seed, { ...ordinary, kind: 'extra' }).chips.length, 14, `seed ${seed}`);
});

test('no seed gives the fixed first cookie', () => {
  assert.deepEqual(bake(undefined, ordinary), bake(undefined, ordinary));
  assert.deepEqual(bake(undefined, ordinary), bake(3, ordinary));
});

test('the chip count by preset: Extra Chocochip 14, Ordinary 5, Plain 0 (prototype data.js)', () => {
  assert.equal(chipsFor({ ...ordinary, kind: 'extra' }), 14);
  assert.equal(chipsFor(ordinary), 5);
  assert.equal(chipsFor({ ...ordinary, kind: 'plain' }), 0);
  assert.equal(bake(9, { ...ordinary, kind: 'extra' }).chips.length, 14);
  assert.equal(bake(9, { ...ordinary, kind: 'plain' }).chips.length, 0);
});

test('Custom: 5 for Analytics, 9 for Marketing, 14 for both, 0 for none', () => {
  const custom = (analytics: boolean, marketing: boolean): Preset => ({ kind: 'custom', analytics, marketing });
  assert.equal(chipsFor(custom(true, false)), 5);
  assert.equal(chipsFor(custom(false, true)), 9);
  assert.equal(chipsFor(custom(true, true)), 14);
  assert.equal(chipsFor(custom(false, false)), 0);
});

test('the presets of other kinds ignore the Custom switches', () => {
  assert.equal(chipsFor({ kind: 'ordinary', analytics: false, marketing: true }), 5);
  assert.equal(chipsFor({ kind: 'plain', analytics: true, marketing: true }), 0);
});

test('a crack: two pieces that move apart, a chunk, and 7 to 9 crumbs (spec, pause)', () => {
  const counts = new Set<number>();
  for (let seed = 1; seed <= 300; seed++) {
    const crack = makeCrack(rng(seed));
    assert.equal(crack.halves.length, 2);
    assert.ok(crack.crumbs.length >= 7 && crack.crumbs.length <= 9, `seed ${seed}: ${crack.crumbs.length} crumbs`);
    assert.ok(crack.notch.length > 0);
    for (const h of crack.halves) assert.ok(Math.hypot(h.dx, h.dy) > 0, 'each piece moves away');
    const [a, b] = crack.halves; // the two pieces move to opposite sides
    assert.ok(a.dx * b.dx + a.dy * b.dy < 0);
    counts.add(crack.crumbs.length);
  }
  assert.deepEqual([...counts].sort(), [7, 8, 9]);
});

test('each pause gives a new crack: two random sources give two lines', () => {
  assert.notEqual(makeCrack(rng(1)).main, makeCrack(rng(2)).main);
});
