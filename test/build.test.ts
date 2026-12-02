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
  assert.deepEqual(m.permissions, ['scripting', 'storage']);
  assert.deepEqual(m.content_scripts, [{ matches: ['*://*/*'], js: ['content.js'], all_frames: true, run_at: 'document_start' }]);
  assert.equal(m.web_accessible_resources, undefined);
  assert.equal(m.externally_connectable, undefined);
  assert.equal(m.content_security_policy, undefined);
  for (const f of ['background.js', 'content.js']) assert.ok(readFileSync(join(root, 'dist/chromium', f)).length > 0);
});

for (const args of [['--target', 'safari'], [], ['--target', 'firefox']]) {
  test(`build ${args.join(' ') || 'with no target'} ends with exit code 1 and names the targets`, () => {
    const run = build(...args);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /chromium/);
  });
}
