import { classify } from './classifier.ts';
import { policyFor } from './presets.ts';
import { readSettings } from './settings.ts';
import { siteOf } from './site.ts';

type Deps = {
  cookies: Pick<typeof chrome.cookies, 'remove' | 'get'>;
  storage: Pick<typeof chrome.storage, 'local'>;
};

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
  }

  return {
    async onCookieChanged({ removed, cookie }: chrome.cookies.CookieChangeInfo) {
      if (removed) return; // every cause, our own deletes and overwrites included
      const { preset, paused } = await readSettings(storage);
      if (!(policyFor(preset).refused as Set<string>).has(classify(cookie.name, cookie.domain))) return;
      // D5: skip when the cookie's own site or its partition's top site is paused.
      const sites = [cookie.domain, cookie.partitionKey?.topLevelSite].filter((s) => s !== undefined).map(siteOf);
      if (!sites.some((s) => paused.includes(s))) await remove(cookie);
    },
  };
}
