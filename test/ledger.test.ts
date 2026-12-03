import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCounts, record } from '../src/ledger.ts';
import { fakes } from './fakes.ts';

const del = (name: string, site: string, priv = false) => ({ type: 'deleted', name, site, kind: 'marketing', private: priv }) as const;

const zero = { flour: 0, sugar: 0, chocochips: 0, butter: 0, eggs: 0, salt: 0 };

test('a marketing delete gives chocochips 1, an analytics delete butter 1, for the site and for all; another site reads zeros and the same totals', async () => {
  const { storage } = fakes().deps;
  await record(storage, { type: 'deleted', name: '_fbp', site: 'shop.example', kind: 'marketing', private: false });
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 1 }, all: { ...zero, chocochips: 1 } });
  await record(storage, { type: 'deleted', name: '_ga', site: 'shop.example', kind: 'analytics', private: false });
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 1, butter: 1 }, all: { ...zero, chocochips: 1, butter: 1 } });
  assert.deepEqual(await readCounts(storage, 'other.example'), { site: zero, all: { ...zero, chocochips: 1, butter: 1 } });
});

test('with nothing recorded, readCounts gives zeros for the site and for all', async () => {
  assert.deepEqual(await readCounts(fakes().deps.storage, 'shop.example'), { site: zero, all: zero });
});

test('_fbp deleted twice on shop.example counts once; then on news.example it counts 1 there and 2 for all', async () => {
  const { storage } = fakes().deps;
  await record(storage, del('_fbp', 'shop.example'));
  await record(storage, del('_fbp', 'shop.example'));
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 1 }, all: { ...zero, chocochips: 1 } });
  await record(storage, del('_fbp', 'news.example'));
  assert.deepEqual(await readCounts(storage, 'news.example'), { site: { ...zero, chocochips: 1 }, all: { ...zero, chocochips: 2 } });
});

test('a private event changes nothing in storage.session or storage.local', async () => {
  const { calls, session, deps } = fakes();
  await record(deps.storage, del('_fbp', 'shop.example', true));
  assert.deepEqual(session, {});
  assert.deepEqual(calls.filter((c) => c.endsWith('set')), []);
  assert.deepEqual(await readCounts(deps.storage, 'shop.example'), { site: zero, all: zero });
});

test('20 deletes of different names started at once give chocochips 20 for the site and for all', async () => {
  const { storage } = fakes().deps;
  await Promise.all(Array.from({ length: 20 }, (_, i) => record(storage, del(`tracker${i}`, 'shop.example'))));
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 20 }, all: { ...zero, chocochips: 20 } });
});

test('a record whose write rejects rejects, and the next record still counts', async () => {
  const failing = fakes(undefined, {}, { failWrites: true }).deps.storage;
  const { storage } = fakes().deps;
  await assert.rejects(record(failing, del('_fbp', 'shop.example')), /QUOTA/);
  await record(storage, del('_fbp', 'shop.example'));
  assert.equal((await readCounts(storage, 'shop.example')).all.chocochips, 1);
});

test('a tracker delete on the site of an open page gives flour 1 once; a delete on another site adds no flour to that page', async () => {
  const { storage } = fakes().deps;
  await record(storage, { type: 'page', tabId: 7, site: 'shop.example', private: false });
  await record(storage, del('_fbp', 'other.example'));
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: zero, all: { ...zero, chocochips: 1 } });
  await record(storage, del('_fbp', 'shop.example'));
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 1, flour: 1 }, all: { ...zero, chocochips: 2, flour: 1 } });
  await record(storage, del('_gcl_au', 'shop.example'));
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 2, flour: 1 }, all: { ...zero, chocochips: 3, flour: 1 } });
  assert.deepEqual((await readCounts(storage, 'other.example')).site, { ...zero, chocochips: 1 });
});

test('a closed tab\'s page gets no flour from a later tracker delete on its site', async () => {
  const { storage } = fakes().deps;
  await record(storage, { type: 'page', tabId: 7, site: 'shop.example', private: false });
  await record(storage, { type: 'closed', tabId: 7, private: false });
  await record(storage, del('_fbp', 'shop.example'));
  assert.deepEqual(await readCounts(storage, 'shop.example'), { site: { ...zero, chocochips: 1 }, all: { ...zero, chocochips: 1 } });
});
