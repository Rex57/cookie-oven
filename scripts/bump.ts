// D4: the weekly bump. node scripts/bump.ts [root]: sets @duckduckgo/autoconsent to its latest version (exact) and
// downloads the Open Cookie Database at the latest commit of its main branch (its default branch, master: commits/HEAD) into vendor/, with that commit and its date
// in NOTICE. Every download is checked before the first write, so a failed one changes no file. Prints the new risky
// names (D3) as Markdown, for the pull request.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { riskyNames } from '../src/classifier.ts';

const REPO = 'jkwakman/Open-Cookie-Database';

export async function bump(fetch: typeof globalThis.fetch, root: string) {
  const text = async (url: string, headers: Record<string, string> = {}) => {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res.text();
  };
  const get = async (url: string, headers?: Record<string, string>) => JSON.parse(await text(url, headers));
  const token = process.env.GITHUB_TOKEN;
  const { version } = await get('https://registry.npmjs.org/@duckduckgo/autoconsent/latest');
  const head = await get(`https://api.github.com/repos/${REPO}/commits/HEAD`, token ? { authorization: `Bearer ${token}` } : {});
  const sha: string = head.sha, date: string = head.commit.committer.date.slice(0, 10);
  if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[0-9a-f]{40}$/.test(sha) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`unexpected answer: ${version} ${sha} ${date}`);
  const raw = await text(`https://raw.githubusercontent.com/${REPO}/${sha}/open-cookie-database.json`); // kept byte for byte
  const list = JSON.parse(raw);
  if (typeof list !== 'object' || list === null || Array.isArray(list)) throw new Error('the list is not a JSON object');
  // F3: read the list (the new risky names) before the first write, so a list of the wrong shape changes no file
  const sorted: string[] = JSON.parse(readFileSync(join(root, 'vendor/sorted-names.json'), 'utf8'));
  const newRisky = riskyNames(list).filter((n) => !sorted.includes(n));

  const pkgFile = join(root, 'package.json'), noticeFile = join(root, 'NOTICE');
  const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
  pkg.dependencies['@duckduckgo/autoconsent'] = version;
  const notice = readFileSync(noticeFile, 'utf8').replace(/at commit [0-9a-f]{40} \(\d{4}-\d{2}-\d{2}\)/, `at commit ${sha} (${date})`);
  writeFileSync(join(root, 'vendor/open-cookie-database.json'), raw);
  writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
  writeFileSync(noticeFile, notice);
  return { autoconsent: version, commit: sha, date, newRisky };
}

if (import.meta.main) {
  try {
    const r = await bump(fetch, process.argv[2] ?? join(import.meta.dirname, '..'));
    console.log(`autoconsent ${r.autoconsent}; Open Cookie Database ${r.commit} (${r.date}).\n`);
    console.log(r.newRisky.length
      ? `New risky names (${r.newRisky.length}), not yet sorted:\n\n${r.newRisky.map((n) => `- \`${n}\``).join('\n')}\n\nTo sort one: check what the name does; add it to vendor/sorted-names.json, and add a classifier rule in src/classifier.ts when it must never be deleted (a login, session, opt-out or consent cookie, or a plain word).`
      : 'No new risky names.');
  } catch (e) {
    console.error(`bump failed, no file changed: ${(e as Error).message}`);
    process.exit(1);
  }
}
