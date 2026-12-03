import { classify } from './classifier.ts';
import { record } from './ledger.ts';
import { policyFor } from './presets.ts';
import { readSettings } from './settings.ts';
import { siteOf } from './site.ts';

type Deps = {
  cookies: Pick<typeof chrome.cookies, 'remove' | 'get' | 'getAll' | 'getAllCookieStores'>;
  storage: Pick<typeof chrome.storage, 'local' | 'session'>;
};
type Job = 'sweepUnfinished' | 'resetUnfinished';

// Deletes the known tracking cookies that the saved preset refuses (design, Modules and interfaces).
export function createCleanup({ cookies, storage }: Deps) {
  async function remove(cookie: chrome.cookies.Cookie) {
    const url = `http${cookie.secure ? 's' : ''}://${cookie.domain.replace(/^\./, '')}${cookie.path}`;
    const details = { url, name: cookie.name, storeId: cookie.storeId, ...(cookie.partitionKey && { partitionKey: cookie.partitionKey }) };
    // Decision "Cleanup prior art": a null or failed remove is a failed delete, and on Chrome a second read confirms it.
    let deleted = false;
    try {
      deleted = (await cookies.remove(details)) !== null && !(await cookies.get(details));
    } catch {}
    if (globalThis.__DEV__) console.log(`Cookie Oven: ${deleted ? 'deleted' : 'failed to delete'} ${cookie.name} on ${cookie.domain}`);
    return deleted;
  }

  // D3: the site a cookie counts for: its partition's top site, else its own.
  const siteFor = (cookie: chrome.cookies.Cookie) => siteOf(cookie.partitionKey?.topLevelSite ?? cookie.domain);

  // Its own site or its partition's top site is paused (D5).
  const isPaused = (cookie: chrome.cookies.Cookie, paused: string[]) =>
    [cookie.domain, cookie.partitionKey?.topLevelSite].filter((s) => s !== undefined).some((s) => paused.includes(siteOf(s)));

  // Deletes the cookie when its class is one of `classes`, unless it is paused.
  async function deleteIf(cookie: chrome.cookies.Cookie, classes: Set<string>, paused: string[]) {
    const kind = classify(cookie.name, cookie.domain);
    if (!classes.has(kind)) return;
    if (isPaused(cookie, paused) || !(await remove(cookie))) return;
    // D3: a confirmed tracker delete counts for the cookie's site, or its partition's top site; a failed record stops nothing.
    // A store other than the regular one ("0") is a private window's.
    if (kind === 'marketing' || kind === 'analytics') {
      await record(storage, { type: 'deleted', name: cookie.name, site: siteFor(cookie), kind, private: cookie.storeId !== '0' }).catch(() => {});
    }
  }

  // Every cookie of every store, partitioned ones included; the storage.session flag stays set until the job ends,
  // so the next service-worker start finishes an interrupted one (decision "Cleanup prior art").
  async function runOnce(job: Job, classesFor: (preset: Parameters<typeof policyFor>[0]) => Set<string>) {
    await storage.session.set({ [job]: true });
    const { preset, paused } = await readSettings(storage);
    const classes = classesFor(preset);
    for (const { id } of await cookies.getAllCookieStores()) {
      for (const cookie of await cookies.getAll({ storeId: id, partitionKey: {} })) await deleteIf(cookie, classes, paused);
    }
    await storage.session.remove(job);
  }

  // One run of a job at a time: a second call waits for the first, so one flag stands for one run.
  const runs: Partial<Record<Job, Promise<void>>> = {};
  const run = (job: Job, classesFor: Parameters<typeof runOnce>[1]) =>
    (runs[job] = (runs[job] ?? Promise.resolve()).catch(() => {}).then(() => runOnce(job, classesFor)));

  const sweep = () => run('sweepUnfinished', (preset) => policyFor(preset).refused);
  const resetConsentCookies = () => run('resetUnfinished', () => new Set(['consent-tool']));

  return {
    async onCookieChanged({ removed, cookie }: chrome.cookies.CookieChangeInfo) {
      if (removed) return; // every cause, our own deletes and overwrites included
      const { preset, paused } = await readSettings(storage);
      // D5: Salt for an unknown cookie a site sets while the user browses; the sweeps add none.
      if (classify(cookie.name, cookie.domain) === 'unknown' && !isPaused(cookie, paused)) {
        await record(storage, { type: 'unknown', name: cookie.name, site: siteFor(cookie), private: cookie.storeId !== '0' }).catch(() => {});
      }
      await deleteIf(cookie, policyFor(preset).refused, paused);
    },
    sweep,
    resetConsentCookies,
    // At a service-worker start: finish a reset or sweep that an earlier worker did not end.
    async resume() {
      const flags = await storage.session.get(['resetUnfinished', 'sweepUnfinished']);
      if (flags.resetUnfinished) await resetConsentCookies();
      if (flags.sweepUnfinished) await sweep();
    },
  };
}
