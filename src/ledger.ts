// The Ingredients counts (design, ledger row; decision "Ingredients"): per-site counts and the once-per-session keys
// only in storage.session, totals in storage.local; nothing from private windows (decision "Private windows").
export type Counts = { flour: number; sugar: number; chocochips: number; butter: number; eggs: number; salt: number };
// page: a new page load in a tab; closed: the tab closed; popup: its pop-up answered or hidden; deleted: a confirmed tracker delete;
// unknown: an unknown cookie left alone.
export type LedgerEvent = { private: boolean } & (
  | { type: 'page'; tabId: number; site: string }
  | { type: 'closed'; tabId: number }
  | { type: 'popup'; tabId: number; hidden: boolean }
  | { type: 'deleted'; name: string; site: string; kind: 'marketing' | 'analytics' }
  | { type: 'unknown'; name: string; site: string }
);
type Storage = Pick<typeof chrome.storage, 'local' | 'session'>;
type Page = { site: string; popup: boolean; flour: boolean }; // each tab's current page and what it has counted
type Stored = { siteCounts?: Record<string, Counts>; totals?: Counts; seen?: Record<string, true>; pages?: Record<number, Page> };

const zero = (): Counts => ({ flour: 0, sugar: 0, chocochips: 0, butter: 0, eggs: 0, salt: 0 });

async function recordNow(storage: Storage, event: LedgerEvent) {
  if (event.private) return;
  const { siteCounts = {}, seen = {}, pages = {} }: Stored = await storage.session.get(['siteCounts', 'seen', 'pages']);
  const { totals }: Stored = await storage.local.get(['totals']);
  const all: Counts = { ...zero(), ...totals };
  let counted = false;
  const add = (site: string, ingredient: keyof Counts) => {
    siteCounts[site] = { ...zero(), ...siteCounts[site] };
    siteCounts[site][ingredient]++;
    all[ingredient]++;
    counted = true;
  };
  // A returned tracker or unknown cookie counts once per site per browser session; a site has no "|",
  // and a name is a tracker or unknown, never both, so the keys do not meet.
  const once = (site: string, name: string) => {
    const key = `${site}|${name}`;
    const first = !seen[key];
    seen[key] = true;
    return first;
  };
  // D2: Flour at most once per page load where Cookie Oven did work.
  const work = (page: Page) => {
    if (!page.flour) add(page.site, 'flour');
    page.flour = true;
  };
  if (event.type === 'page') pages[event.tabId] = { site: event.site, popup: false, flour: false };
  if (event.type === 'closed') delete pages[event.tabId]; // D2: only an open page gets Flour
  if (event.type === 'popup') {
    const page = pages[event.tabId];
    if (!page || page.popup) return; // at most one pop-up per page load
    page.popup = true;
    add(page.site, event.hidden ? 'eggs' : 'sugar');
    work(page);
  }
  if (event.type === 'deleted') {
    Object.values(pages).filter((p) => p.site === event.site).forEach(work);
    if (once(event.site, event.name)) add(event.site, event.kind === 'marketing' ? 'chocochips' : 'butter');
  }
  if (event.type === 'unknown') {
    if (once(event.site, event.name)) add(event.site, 'salt');
  }
  await storage.session.set({ siteCounts, seen, pages });
  if (counted) await storage.local.set({ totals: all });
}

// Records run one after another, so two at once lose no count; a failed one rejects and the next still runs.
let queue = Promise.resolve();
export function record(storage: Storage, event: LedgerEvent) {
  const run = queue.then(() => recordNow(storage, event));
  queue = run.catch(() => {});
  return run;
}

export async function readCounts(storage: Storage, site: string): Promise<{ site: Counts; all: Counts }> {
  const [{ siteCounts = {} }, { totals }]: Stored[] = await Promise.all([storage.session.get(['siteCounts']), storage.local.get(['totals'])]);
  return { site: { ...zero(), ...siteCounts[site] }, all: { ...zero(), ...totals } };
}
