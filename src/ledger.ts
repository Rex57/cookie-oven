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
type Stored = { siteCounts?: Record<string, Counts>; totals?: Counts; pages?: Record<number, Page> };

const zero = (): Counts => ({ flour: 0, sugar: 0, chocochips: 0, butter: 0, eggs: 0, salt: 0 });

async function recordNow(storage: Storage, event: LedgerEvent) {
  if (event.private) return;
  // F1: each once-per-session key is its own storage.session key ("seen:<site>|<name>"); a site has no "|",
  // and a name is a tracker or unknown, never both, so the keys do not meet.
  const seenKey = 'name' in event ? `seen:${event.site}|${event.name}` : undefined;
  const got = await storage.session.get(['siteCounts', 'pages', ...(seenKey ? [seenKey] : [])]);
  const { siteCounts = {}, pages = {} }: Stored = got;
  const changes: Record<string, unknown> = {}; // only what this record changed is written
  const added: Partial<Counts> = {};
  const add = (site: string, ingredient: keyof Counts) => {
    siteCounts[site] = { ...zero(), ...siteCounts[site] };
    siteCounts[site][ingredient]++;
    added[ingredient] = (added[ingredient] ?? 0) + 1;
    changes.siteCounts = siteCounts;
  };
  // A returned tracker or unknown cookie counts once per site per browser session.
  const once = () => {
    if (!seenKey || got[seenKey]) return false;
    changes[seenKey] = true;
    return true;
  };
  // D2: Flour at most once per page load where Cookie Oven did work.
  const work = (page: Page) => {
    if (page.flour) return;
    add(page.site, 'flour');
    page.flour = true;
    changes.pages = pages;
  };
  if (event.type === 'page') {
    pages[event.tabId] = { site: event.site, popup: false, flour: false };
    changes.pages = pages;
  }
  if (event.type === 'closed' && pages[event.tabId]) {
    delete pages[event.tabId]; // D2: only an open page gets Flour
    changes.pages = pages;
  }
  if (event.type === 'popup') {
    const page = pages[event.tabId];
    if (!page || page.popup) return; // at most one pop-up per page load
    page.popup = true;
    changes.pages = pages;
    add(page.site, event.hidden ? 'eggs' : 'sugar');
    work(page);
  }
  if (event.type === 'deleted') {
    Object.values(pages).filter((p) => p.site === event.site).forEach(work);
    if (once()) add(event.site, event.kind === 'marketing' ? 'chocochips' : 'butter');
  }
  if (event.type === 'unknown' && once()) add(event.site, 'salt');
  if (!Object.keys(changes).length) return;
  try {
    await storage.session.set(changes);
  } catch {
    // A full storage.session: drop every seen key and write once more, so counting goes on; a returned tracker
    // can then count again in this browser session (controller's ruling on F1).
    await storage.session.remove(Object.keys(await storage.session.get(null)).filter((k) => k.startsWith('seen:')));
    await storage.session.set(changes);
  }
  if (!changes.siteCounts) return;
  const { totals }: Stored = await storage.local.get(['totals']);
  const all: Counts = { ...zero(), ...totals };
  for (const [k, n] of Object.entries(added) as [keyof Counts, number][]) all[k] += n;
  await storage.local.set({ totals: all });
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
