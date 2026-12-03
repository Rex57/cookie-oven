// Fakes of the chrome API objects the modules take; every call is recorded in `calls`.
// removeResult: what cookies.remove does ('ok' resolves details, 'null' resolves null, 'reject' rejects); stillThere: a second read finds the cookie.
// jar: the cookies of each store (getAll gives partitioned ones only with a partitionKey); interruptAfter: after that many removes,
// every cookies call throws, as when the service worker stops; session: the storage.session data at start;
// failSessionWrites: storage.session.set rejects; sessionWriteFailures: that many first storage.session.set calls reject
// (a full quota). sessionGets: the keys of each storage.session.get (null: all).
export function fakes(
  id = 'cookie-oven-id',
  saved: Record<string, unknown> = {},
  {
    failWrites = false,
    failScripts = false,
    removeResult = 'ok',
    stillThere = false,
    jar = {} as Record<string, chrome.cookies.Cookie[]>,
    interruptAfter = Infinity,
    session = {} as Record<string, unknown>,
    failSessionWrites = false,
    sessionWriteFailures = 0,
  } = {},
) {
  const calls: string[] = [];
  const injections: unknown[] = [];
  const removals: unknown[] = [];
  const sessionGets: (string[] | null)[] = [];
  const data: Record<string, unknown> = structuredClone(saved);
  const sessionData: Record<string, unknown> = structuredClone(session);
  const interrupt = () => {
    if (removals.length >= interruptAfter) throw new Error('interrupted');
  };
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
      getAllCookieStores: async () => {
        interrupt();
        return Object.keys(jar).map((id) => ({ id, tabIds: [] }));
      },
      getAll: async ({ storeId, partitionKey }: { storeId: string; partitionKey?: object }) => {
        interrupt();
        return (jar[storeId] ?? []).filter((c) => !c.partitionKey || partitionKey);
      },
      remove: async (details: { name: string; url: string; storeId?: string }) => {
        interrupt();
        calls.push('remove');
        removals.push(details);
        if (removeResult === 'reject') throw new Error('No host permissions for cookies at url');
        return removeResult === 'null' ? null : { name: details.name, url: details.url, storeId: details.storeId };
      },
      get: async (details: { name: string; url: string }) => {
        interrupt();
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
      session: {
        get: async (keys: string[] | null) => {
          calls.push('session.get');
          sessionGets.push(keys);
          return Object.fromEntries((keys ?? Object.keys(sessionData)).filter((k) => k in sessionData).map((k) => [k, structuredClone(sessionData[k])]));
        },
        set: async (items: Record<string, unknown>) => {
          calls.push('session.set');
          if (failSessionWrites || sessionWriteFailures-- > 0) throw new Error('QUOTA_BYTES quota exceeded');
          Object.assign(sessionData, items);
        },
        remove: async (keys: string | string[]) => {
          calls.push('session.remove');
          for (const key of [keys].flat()) delete sessionData[key];
        },
      },
    },
  };
  return {
    calls,
    injections,
    removals,
    sessionGets,
    session: sessionData,
    deps: deps as unknown as { runtime: typeof chrome.runtime; scripting: typeof chrome.scripting; cookies: typeof chrome.cookies; storage: typeof chrome.storage },
  };
}
