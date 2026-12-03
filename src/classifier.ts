import { getDomainWithoutSuffix } from 'tldts';
import loadTable from './cookie-table.ts';
import type { CookieType } from './presets.ts';

export type CookieClass = CookieType | 'consent-tool' | 'needed' | 'unknown';
type ListEntry = { cookie: string; category: string; domain: string; wildcardMatch: string };
export type CookieTable = {
  exact: Record<string, CookieType>; // names of 4+ characters, and _ga
  prefixes: [prefix: string, type: CookieType][]; // 4+ characters
  onHost: [name: string, host: string, type: CookieType, prefix: boolean][]; // on their list host only: short names (LB2), plain words (D12)
  consent: string[];
  consentPrefixes: string[];
};

const COMMON_WORDS = new Set(['cart', 'lang', 'token', 'login', 'locale', 'session', 'user', 'auth', 'test', 'state']); // D8
const CONSENT_WORD = /consent|cmp|gdpr|optanon|cookielaw|usprivacy|didomi|^cky-/i;
const OPT_OUT_RECORDS = new Set(['usprivacy', 'mtm_consent_removed', 'dtm_gdpr_delete']); // LB3: never reset
const OPT_OUT_WORD = /optout|opt_out|opt-out|opout/i; // D13: opt-out records are never deleted
const SESSION_WORD = /sess|auth|token|login|csrf|xsrf|jwt/i; // D10: session names; sess covers session
// D12: plain-word list names, so common on other sites that they match only on their list host.
const PLAIN_WORDS = new Set(['data-', 'partner-', 'visitor', 'visitor_id', 'visitor-id', 'uuid', 'version', 'viewer', 'sync', 'hash', 'audit', 'audience', 'Conversion', 'DISPATCHER', 'lantern', 'pluto', 'guest_id', 'personalization_id', '_routing_id', 'CAID']);
const LOGIN_SITES = new Set(['google', 'youtube', 'facebook', 'instagram', 'x', 'twitter', 'linkedin', 'microsoft', 'live', 'bing', 'yahoo', 'tiktok', 'pinterest', 'reddit', 'amazon', 'apple', 'github', 'messenger', 'threads', 'whatsapp', 'snapchat', 'hubspot']); // LB1, D11

const neverDeletes = (name: string) => COMMON_WORDS.has(name.toLowerCase()) || CONSENT_WORD.test(name) || OPT_OUT_WORD.test(name);
const typeOf = (category: string): CookieType | undefined =>
  category === 'Analytics' ? 'analytics' : category === 'Marketing' ? 'marketing' : undefined;
// D3 (the bump check): each Marketing or Analytics list name of letters only, or with a session, opt-out or consent word,
// sorted; a person sorts a new one into vendor/sorted-names.json (and a classifier rule when it needs one).
export const riskyNames = (list: Record<string, ListEntry[]>): string[] =>
  [...new Set(Object.values(list).flat().filter((e) => typeOf(e.category)).map((e) => e.cookie))]
    .filter((n) => /^[A-Za-z]+$/.test(n) || SESSION_WORD.test(n) || OPT_OUT_WORD.test(n) || CONSENT_WORD.test(n))
    .sort();
// The first host in the list's free-text domain field: "facebook.com (3rd party)" gives facebook.com.
const hostOf = (domain: string) => /^\s*\.?([a-z0-9-]+(?:\.[a-z0-9-]+)+)\b/.exec(domain.toLowerCase())?.[1];

// Build time: the Open Cookie Database file (category name to entries) to the rules classify reads.
export function buildCookieTable(list: Record<string, ListEntry[]>): CookieTable {
  const entries = Object.values(list).flat();
  const needed = entries.filter((e) => !typeOf(e.category));
  const neededPrefixes = needed.filter((e) => e.wildcardMatch === '1').map((e) => e.cookie);
  // A rule never covers a needed name: equal to one, under a needed prefix, or (as a prefix) over a needed name.
  const coversNeeded = (name: string, prefix: boolean) =>
    neededPrefixes.some((p) => name.startsWith(p)) || needed.some((e) => e.cookie === name || (prefix && e.cookie.startsWith(name)));
  const rules = new Map<string, CookieType>();
  for (const { cookie: name, category, domain, wildcardMatch } of entries) {
    const type = typeOf(category);
    const prefix = wildcardMatch === '1';
    const short = name.length < 4 && name !== '_ga';
    if (!type || (short && prefix) || neverDeletes(name) || coversNeeded(name, prefix)) continue;
    const host = short || PLAIN_WORDS.has(name) ? hostOf(domain) : '';
    if (host === undefined) continue; // a short name or a plain word with no host is never a delete class (LB2, D12)
    const key = JSON.stringify([prefix, name, host]);
    rules.set(key, type);
  }
  const table: CookieTable = { exact: {}, prefixes: [], onHost: [], consent: [], consentPrefixes: [] };
  for (const [key, type] of rules) {
    const [prefix, name, host] = JSON.parse(key) as [boolean, string, string];
    if (host) table.onHost.push([name, host, type, prefix]);
    else if (prefix) table.prefixes.push([name, type]);
    else table.exact[name] = type;
  }
  for (const e of entries) {
    if (!CONSENT_WORD.test(e.cookie) || OPT_OUT_RECORDS.has(e.cookie) || OPT_OUT_WORD.test(e.cookie)) continue;
    const names = e.wildcardMatch === '1' ? table.consentPrefixes : table.consent;
    if (!names.includes(e.cookie)) names.push(e.cookie);
  }
  return table;
}

let table: CookieTable | undefined;

// Run time: the class of one cookie, by name (case-sensitive) and the cookie's domain.
// The table argument is for tests with a made-up list.
export function classify(name: string, domain: string, t: CookieTable = (table ??= loadTable())): CookieClass {
  const host = domain.replace(/^\./, '').toLowerCase();
  if (LOGIN_SITES.has(getDomainWithoutSuffix(host, { allowPrivateDomains: true }) ?? '') || OPT_OUT_WORD.test(name)) return 'needed';
  if (t.consent.includes(name) || t.consentPrefixes.some((p) => name.startsWith(p))) return 'consent-tool';
  if (SESSION_WORD.test(name)) return 'needed';
  if (COMMON_WORDS.has(name.toLowerCase())) return 'unknown'; // a list prefix can cover a common word
  if (Object.hasOwn(t.exact, name)) return t.exact[name];
  const prefix = t.prefixes.find(([p]) => name.startsWith(p));
  if (prefix) return prefix[1];
  const onHost = ([n, h, , p]: CookieTable['onHost'][number]) => (p ? name.startsWith(n) : n === name) && (host === h || host.endsWith('.' + h));
  return t.onHost.find(onHost)?.[2] ?? 'unknown';
}
