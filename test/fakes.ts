// Fakes of the chrome API objects the modules take; every call is recorded in `calls`.
// removeResult: what cookies.remove does ('ok' resolves details, 'null' resolves null, 'reject' rejects); stillThere: a second read finds the cookie.
export function fakes(
  id = 'cookie-oven-id',
  saved: Record<string, unknown> = {},
  { failWrites = false, failScripts = false, removeResult = 'ok', stillThere = false } = {},
) {
  const calls: string[] = [];
  const injections: unknown[] = [];
  const removals: unknown[] = [];
  const data: Record<string, unknown> = structuredClone(saved);
  const deps = {
    runtime: { id },
    scripting: {
      executeScript: async (injection: unknown) => {
        calls.push('executeScript');
        injections.push(injection);
        if (failScripts) throw new Error('Frame with ID 4 was removed.');
        return [{ documentId: 'd', frameId: 0, result: 'fake-result' }];
      },
    },
    cookies: {
      remove: async (details: { name: string; url: string; storeId?: string }) => {
        calls.push('remove');
        removals.push(details);
        if (removeResult === 'reject') throw new Error('No host permissions for cookies at url');
        return removeResult === 'null' ? null : { name: details.name, url: details.url, storeId: details.storeId };
      },
      get: async (details: { name: string; url: string }) => {
        calls.push('cookies.get');
        return stillThere ? { name: details.name, value: 'v', domain: new URL(details.url).hostname, path: '/' } : null;
      },
    },
    storage: {
      local: {
        get: async (keys: string[]) => {
          calls.push('get');
          return Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, structuredClone(data[k])]));
        },
        set: async (items: Record<string, unknown>) => {
          calls.push('set');
          if (failWrites) throw new Error('QUOTA_BYTES quota exceeded');
          Object.assign(data, structuredClone(items));
        },
      },
    },
  };
  return {
    calls,
    injections,
    removals,
    deps: deps as unknown as { runtime: typeof chrome.runtime; scripting: typeof chrome.scripting; cookies: typeof chrome.cookies; storage: typeof chrome.storage },
  };
}
