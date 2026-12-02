import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const build = (...args: string[]) => spawnSync(process.execPath, ['scripts/build.ts', ...args], { cwd: root, encoding: 'utf8' });

test('the chromium target writes a manifest with the four design limits', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const m = JSON.parse(readFileSync(join(root, 'dist/chromium/manifest.json'), 'utf8'));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.host_permissions, ['*://*/*']);
  assert.deepEqual(m.permissions, ['scripting', 'storage', 'cookies']);
  assert.deepEqual(m.content_scripts, [{ matches: ['*://*/*'], js: ['content.js'], all_frames: true, run_at: 'document_start' }]);
  assert.equal(m.web_accessible_resources, undefined);
  assert.equal(m.externally_connectable, undefined);
  assert.equal(m.content_security_policy, undefined);
  for (const f of ['background.js', 'content.js']) assert.ok(readFileSync(join(root, 'dist/chromium', f)).length > 0);
});

// Cookie Oven's own code in the unminified bundle: the sections esbuild marks with "// src/...".
const ownCode = (js: string) => js.split(/^ {2}\/\/ /m).filter((s) => s.startsWith('src/')).join('\n');

test('the --dev build logs answers, hidden pop-ups and refused evals, and turns on autoconsent logs', () => {
  const run = build('--target', 'chromium', '--dev');
  assert.equal(run.status, 0, run.stderr);
  const own = ownCode(readFileSync(join(root, 'dist/chromium/background.js'), 'utf8'));
  assert.ok(own.includes('src/consent.ts'));
  assert.match(own, /console\.log\(`Cookie Oven: \$\{msg\.cmp\} /);
  assert.match(own, /console\.log\(`Cookie Oven: hid /);
  assert.match(own, /console\.log\(`Cookie Oven: error on \$\{sender\.url\}`, msg\.details\)/);
  assert.match(own, /console\.log\(`Cookie Oven: refused eval /);
  assert.match(own, /console\.log\(`Cookie Oven: eval \$\{id\} failed on /);
  assert.match(own, /logs: \{ lifecycle: /);
  assert.match(own, /console\.log\(`Cookie Oven: \$\{deleted \? "deleted" : "failed to delete"\} \$\{cookie\.name\} on \$\{cookie\.domain\}`\)/);
});

test('the release build holds no console call of Cookie Oven\'s own code', () => {
  const run = build('--target', 'chromium');
  assert.equal(run.status, 0, run.stderr);
  const own = ownCode(readFileSync(join(root, 'dist/chromium/background.js'), 'utf8'));
  assert.ok(own.includes('src/consent.ts') && own.includes('src/cleanup.ts') && own.includes('src/classifier.ts'));
  assert.doesNotMatch(own, /console\./);
  assert.doesNotMatch(own, /__DEV__/);
  // D9: the bundle holds the built cookie table, not the raw list.
  const all = readFileSync(join(root, 'dist/chromium/background.js'), 'utf8');
  assert.match(all, /_fbp: "marketing"/);
  assert.doesNotMatch(all, /dataController|retentionPeriod/);
});

for (const args of [['--target', 'safari'], [], ['--target', 'firefox']]) {
  test(`build ${args.join(' ') || 'with no target'} ends with exit code 1 and names the targets`, () => {
    const run = build(...args);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /chromium/);
  });
}
