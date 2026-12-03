import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCounts, record } from '../src/ledger.ts';
import { fakes } from './fakes.ts';

const zero = { flour: 0, sugar: 0, chocochips: 0, butter: 0, eggs: 0, salt: 0 };

test('a marketing delete gives chocochips 1, an analytics delete butter 1, for the site and for all; another site reads zeros and the same totals', async () => {
  const { storage } = fakes().deps;
  await record(storage, { type: 'deleted', name: '_fbp', site: 'shop.example', kind: 'marketing' });
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 1 }, all: { ...zero, chocochips: 1 } });
  await record(storage, { type: 'deleted', name: '_ga', site: 'shop.example', kind: 'analytics' });
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 1, butter: 1 }, all: { ...zero, chocochips: 1, butter: 1 } });
  assert.deepEqual(await readCounts(storage, 'other.example'), { site: zero, all: { ...zero, chocochips: 1, butter: 1 } });
});

test('with nothing recorded, readCounts gives zeros for the site and for all', async () => {
  assert.deepEqual(await readCounts(fakes().deps.storage, 'shop.example'), { site: zero, all: zero });
});
