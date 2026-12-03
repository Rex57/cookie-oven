// The Ingredients counts (design, ledger row; decision "Ingredients"): per-site counts and the once-per-session keys
// only in storage.session, totals in storage.local; nothing from private windows (decision "Private windows").
export type Counts = { flour: number; sugar: number; chocochips: number; butter: number; eggs: number; salt: number };
export type LedgerEvent = { type: 'deleted'; name: string; site: string; kind: 'marketing' | 'analytics'; private: boolean };
type Storage = Pick<typeof chrome.storage, 'local' | 'session'>;
type Stored = { siteCounts?: Record<string, Counts>; totals?: Counts; seen?: Record<string, true> };

const zero = (): Counts => ({ flour: 0, sugar: 0, chocochips: 0, butter: 0, eggs: 0, salt: 0 });

async function recordNow(storage: Storage, event: LedgerEvent) {
  if (event.private) return;
  const ingredient = event.kind === 'marketing' ? 'chocochips' : 'butter';
  const { siteCounts = {}, seen = {} }: Stored = await storage.session.get(['siteCounts', 'seen']);
  const key = `${event.site}/${event.name}`; // a site has no "/"
  if (seen[key]) return; // a returned tracker counts once per site per browser session
  const { totals }: Stored = await storage.local.get(['totals']);
  const site: Counts = { ...zero(), ...siteCounts[event.site] };
  const all: Counts = { ...zero(), ...totals };
  site[ingredient]++;
  all[ingredient]++;
  await storage.session.set({ siteCounts: { ...siteCounts, [event.site]: site }, seen: { ...seen, [key]: true } });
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
