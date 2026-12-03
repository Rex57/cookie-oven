import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// T-6 (D12): store/listing.md against the manifest and the store limits.
const root = join(import.meta.dirname, '..');
const listing = readFileSync(join(root, 'store/listing.md'), 'utf8');
const manifest = JSON.parse(readFileSync(join(root, 'src/manifest.chromium.json'), 'utf8'));
const messages = JSON.parse(readFileSync(join(root, '_locales/en/messages.json'), 'utf8'));
// The text under a "## <name>" heading, up to the next one.
const section = (name: string) => {
  const m = listing.match(new RegExp(`^## ${name}\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
  assert.ok(m, `no "## ${name}" section`);
  return m[1].trim();
};

test('the title is the manifest name and at most 75 characters; the summary is at most 132', () => {
  const title = section('Title');
  assert.equal(title, messages.extName.message);
  assert.ok(title.length <= 75, `title ${title.length} characters`);
  const summary = section('Summary');
  assert.ok(summary.length > 0 && summary.length <= 132, `summary ${summary.length} characters`);
  assert.doesNotMatch(summary, /\n/);
  assert.equal(summary, messages.extDescription.message); // F1: the store summary is the manifest description
});

test('each permission and host permission in the manifest has a reason in the listing', () => {
  const reasons = section('Permissions');
  const missing = [...manifest.permissions, ...manifest.host_permissions].filter((p: string) => !new RegExp(`^- \`${p.replace(/[*/.]/g, '\\$&')}\`[^:]*: \\S.{20,}`, 'm').test(reasons));
  assert.deepEqual(missing, []);
});

test('the listing names the category, the single purpose, the data use, the privacy URL and the support URL', () => {
  for (const s of ['Description', 'Category', 'Single purpose', 'Data use']) assert.ok(section(s).length > 0, s);
  assert.match(section('Privacy policy'), /^https:\/\/rex57\.github\.io\/cookie-oven\/privacy\.html$/);
  assert.match(section('Support'), /^https:\/\/github\.com\/Rex57\/cookie-oven\/issues$/);
});
