import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteOf } from '../src/site.ts';

for (const [input, site] of [
  ['https://a.b.example.co.uk/x', 'example.co.uk'],
  ['.example.com', 'example.com'],
  ['http://127.0.0.1:8080/', '127.0.0.1'],
  ['http://localhost:3000/', 'localhost'],
  ['https://www.example.com/', 'example.com'],
]) {
  test(`siteOf(${input}) is ${site}`, () => assert.equal(siteOf(input), site));
}
