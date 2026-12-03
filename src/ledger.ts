// The Ingredients counts (design, ledger row; decision "Ingredients"): per-site counts only in storage.session, totals in storage.local.
export type Counts = { flour: number; sugar: number; chocochips: number; butter: number; eggs: number; salt: number };
export type LedgerEvent = { type: 'deleted'; name: string; site: string; kind: 'marketing' | 'analytics' };
type Storage = Pick<typeof chrome.storage, 'local' | 'session'>;
type Stored = { siteCounts?: Record<string, Counts>; totals?: Counts };

const zero = (): Counts => ({ flour: 0, sugar: 0, chocochips: 0, butter: 0, eggs: 0, salt: 0 });

export async function record(storage: Storage, event: LedgerEvent) {
  const ingredient = event.kind === 'marketing' ? 'chocochips' : 'butter';
  const { siteCounts = {} }: Stored = await storage.session.get(['siteCounts']);
  const { totals }: Stored = await storage.local.get(['totals']);
  const site: Counts = { ...zero(), ...siteCounts[event.site] };
  const all: Counts = { ...zero(), ...totals };
  site[ingredient]++;
  all[ingredient]++;
  await storage.session.set({ siteCounts: { ...siteCounts, [event.site]: site } });
  await storage.local.set({ totals: all });
}

export async function readCounts(storage: Storage, site: string): Promise<{ site: Counts; all: Counts }> {
  const [{ siteCounts = {} }, { totals }]: Stored[] = await Promise.all([storage.session.get(['siteCounts']), storage.local.get(['totals'])]);
  return { site: { ...zero(), ...siteCounts[site] }, all: { ...zero(), ...totals } };
}
