import { classify } from './classifier.ts';
import { policyFor } from './presets.ts';
import { readSettings } from './settings.ts';

type Deps = {
  cookies: Pick<typeof chrome.cookies, 'remove'>;
  storage: Pick<typeof chrome.storage, 'local'>;
};

// Deletes the known tracking cookies that the saved preset refuses (design, Modules and interfaces).
export function createCleanup({ cookies, storage }: Deps) {
  async function remove(cookie: chrome.cookies.Cookie) {
    const url = `http${cookie.secure ? 's' : ''}://${cookie.domain.replace(/^\./, '')}${cookie.path}`;
    await cookies.remove({ url, name: cookie.name, storeId: cookie.storeId, ...(cookie.partitionKey && { partitionKey: cookie.partitionKey }) });
    if (globalThis.__DEV__) console.log(`Cookie Oven: deleted ${cookie.name} on ${cookie.domain}`);
  }

  return {
    async onCookieChanged({ removed, cookie }: chrome.cookies.CookieChangeInfo) {
      if (removed) return; // every cause, our own deletes and overwrites included
      const { preset } = await readSettings(storage);
      if ((policyFor(preset).refused as Set<string>).has(classify(cookie.name, cookie.domain))) await remove(cookie);
    },
  };
}
