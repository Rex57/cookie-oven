import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bump } from '../scripts/bump.ts';

// T-4 (D4): scripts/bump.ts on a copy of the repo's package.json, NOTICE and vendor/, with a fake fetch.
const root = join(import.meta.dirname, '..');
const copy = () => {
  const dir = mkdtempSync(join(tmpdir(), 'cookie-oven-bump-'));
  for (const f of ['package.json', 'NOTICE']) cpSync(join(root, f), join(dir, f));
  mkdirSync(join(dir, 'vendor'));
  cpSync(join(root, 'vendor'), join(dir, 'vendor'), { recursive: true });
  return dir;
};
const read = (dir: string) => ['package.json', 'NOTICE', 'vendor/open-cookie-database.json', 'vendor/sorted-names.json'].map((f) => readFileSync(join(dir, f), 'utf8'));
const SHA = 'abcdef0123456789abcdef0123456789abcdef01';
const newList = { Test: [{ id: 'x', category: 'Marketing', cookie: 'theme', domain: '', description: '', retentionPeriod: '', dataController: '', privacyLink: '', wildcardMatch: '0' }] };
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const fake = (fail?: string) => async (url: string | URL | Request) => {
  const u = String(url);
  if (fail && u.includes(fail)) return new Response('nope', { status: 500 });
  if (u === 'https://registry.npmjs.org/@duckduckgo/autoconsent/latest') return json({ version: '19.0.1' });
  if (u === 'https://api.github.com/repos/jkwakman/Open-Cookie-Database/commits/HEAD') return json({ sha: SHA, commit: { committer: { date: '2026-12-01T10:20:30Z' } } });
  if (u === `https://raw.githubusercontent.com/jkwakman/Open-Cookie-Database/${SHA}/open-cookie-database.json`) return json(newList);
  throw new Error(`unexpected fetch ${u}`);
};

test('bump writes the latest autoconsent (exact), the list at the latest main commit, and that commit and date into NOTICE', async () => {
  const dir = copy();
  const out = await bump(fake() as typeof fetch, dir);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies['@duckduckgo/autoconsent'], '19.0.1');
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'vendor/open-cookie-database.json'), 'utf8')), newList);
  const notice = readFileSync(join(dir, 'NOTICE'), 'utf8');
  assert.match(notice, new RegExp(`at commit ${SHA} \\(2026-12-01\\)`));
  assert.doesNotMatch(notice, /7786335566460016f07a50705a92fc781c976f6f/);
  assert.deepEqual(out.newRisky, ['theme']);
});

for (const fail of ['registry.npmjs.org', 'api.github.com', 'raw.githubusercontent.com']) {
  test(`a failed fetch from ${fail} changes no file`, async () => {
    const dir = copy();
    const before = read(dir);
    await assert.rejects(bump(fake(fail) as typeof fetch, dir), new RegExp(fail.replace(/\./g, '\\.')));
    assert.deepEqual(read(dir), before);
  });
}

for (const body of ['<html>rate limited</html>', '[]', '"text"', 'null']) {
  test(`a list download that is not a JSON object (${body}) changes no file`, async () => {
    const dir = copy();
    const before = read(dir);
    const bad = async (url: string | URL | Request) => (String(url).includes('raw.githubusercontent') ? new Response(body, { status: 200 }) : fake()(url));
    await assert.rejects(bump(bad as typeof fetch, dir));
    assert.deepEqual(read(dir), before);
  });
}

for (const [what, answer] of [['version 19', { version: '19' }], ['version v19.0.0', { version: 'v19.0.0' }], ['an empty version', { version: '' }], ['sha HEAD', { sha: 'HEAD' }], ['date yesterday', { date: 'yesterday' }]] as const) {
  test(`an unexpected answer (${what}) changes no file`, async () => {
    const dir = copy();
    const before = read(dir);
    const bad = async (url: string | URL | Request) => {
      const u = String(url);
      if ('version' in answer && u.includes('registry.npmjs.org')) return json(answer);
      if ('sha' in answer && u.includes('api.github.com')) return json({ sha: answer.sha, commit: { committer: { date: '2026-12-01T10:20:30Z' } } });
      if ('date' in answer && u.includes('api.github.com')) return json({ sha: SHA, commit: { committer: { date: answer.date } } });
      return fake()(url);
    };
    await assert.rejects(bump(bad as typeof fetch, dir), /unexpected answer/);
    assert.deepEqual(read(dir), before);
  });
}

test('the script exits non-zero and changes no file when its fetch fails', () => {
  const dir = copy();
  const before = read(dir);
  const offline = 'data:text/javascript,globalThis.fetch=()=>Promise.reject(new Error("offline"))';
  const run = spawnSync(process.execPath, ['--import', offline, join(root, 'scripts/bump.ts'), dir], { encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /offline/);
  assert.deepEqual(read(dir), before);
});

// F3: a list that parses but is not the list's shape fails before the first write, in bump and in the script.
const nullList = async (url: string | URL | Request) => (String(url).includes('raw.githubusercontent') ? new Response('{"T":[null]}', { status: 200 }) : fake()(url));

test('a list {"T":[null]} changes no file', async () => {
  const dir = copy();
  const before = read(dir);
  await assert.rejects(bump(nullList as typeof fetch, dir));
  assert.deepEqual(read(dir), before);
});

test('the script with a list {"T":[null]} exits non-zero and changes no file', () => {
  const dir = copy();
  const before = read(dir);
  // a preload that answers each URL as the fake fetch does, with the bad list
  const preload = `data:text/javascript,const SHA = '${SHA}'; const j = (b) => new Response(JSON.stringify(b)); globalThis.fetch = async (u) => (u = String(u), u.includes('registry.npmjs.org') ? j({ version: '19.0.1' }) : u.includes('api.github.com') ? j({ sha: SHA, commit: { committer: { date: '2026-12-01T10:20:30Z' } } }) : new Response('{"T":[null]}'));`;
  const run = spawnSync(process.execPath, ['--import', preload, join(root, 'scripts/bump.ts'), dir], { encoding: 'utf8' });
  assert.notEqual(run.status, 0, run.stdout);
  assert.match(run.stderr, /bump failed, no file changed/);
  assert.deepEqual(read(dir), before);
});
