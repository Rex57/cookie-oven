// Fakes of the chrome API objects the modules take; every call is recorded in `calls`.
export function fakes(id = 'cookie-oven-id', saved: Record<string, unknown> = {}, { failWrites = false, failScripts = false } = {}) {
  const calls: string[] = [];
  const injections: unknown[] = [];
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
  return { calls, injections, data, deps: deps as unknown as { runtime: typeof chrome.runtime; scripting: typeof chrome.scripting; storage: typeof chrome.storage } };
}
