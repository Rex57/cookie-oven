import { evalSnippets, filterCompactRules } from '@duckduckgo/autoconsent';
import compactRules from '@duckduckgo/autoconsent/rules/compact-rules.json' with { type: 'json' };
import fullRules from '@duckduckgo/autoconsent/rules/rules.json' with { type: 'json' };
import { record } from './ledger.ts';
import { policyFor } from './presets.ts';
import { readSettings } from './settings.ts';
import { siteOf } from './site.ts';

type Deps = {
  runtime: Pick<typeof chrome.runtime, 'id'>;
  scripting: Pick<typeof chrome.scripting, 'executeScript'>;
  storage: Pick<typeof chrome.storage, 'local' | 'session'>;
};

// Answers one autoconsent content-script message; undefined means no reply.
export async function handleConsentMessage(
  msg: { type: string; id?: string; code?: string; snippetId?: string; cmp?: string; result?: boolean; isCosmetic?: boolean; details?: unknown },
  sender: chrome.runtime.MessageSender,
  { runtime, scripting, storage }: Deps,
) {
  if (sender.id !== runtime.id || !sender.tab || !sender.url) return;
  if (msg.type === 'init') {
    // D2: the main frame starts the tab's page; not awaited, so a slow or failed record never holds or changes the reply.
    if (sender.frameId === 0) record(storage, { type: 'page', tabId: sender.tab.id!, site: siteOf(sender.tab.url ?? sender.url), private: !!sender.tab.incognito }).catch(() => {});
    const { preset, paused } = await readSettings(storage);
    // D3: only accept needs the full rules; compact rules cannot opt in.
    const optIn = policyFor(preset).answer === 'accept';
    return {
      type: 'initResp',
      rules: optIn
        ? { autoconsent: fullRules.autoconsent }
        : { autoconsent: [], compact: filterCompactRules(compactRules, { url: sender.url, mainFrame: sender.frameId === 0 }) },
      // The tab's page decides, so frames of other domains inside a paused site are left alone too.
      config: {
        enabled: !paused.includes(siteOf(sender.tab.url ?? sender.url)),
        autoAction: optIn ? 'optIn' : 'optOut',
        enableCosmeticRules: true,
        ...(globalThis.__DEV__ && { logs: { lifecycle: true, rulesteps: true, evals: true, errors: true } }),
      },
    };
  }
  if (msg.type === 'eval') {
    // Main-world code only from autoconsent's own snippets, by id; msg.code is never run.
    const id = msg.snippetId;
    if (!id || !Object.hasOwn(evalSnippets, id)) {
      if (globalThis.__DEV__) console.log(`Cookie Oven: refused eval ${id} from ${sender.url}`);
      return { type: 'evalResp', id: msg.id, result: false };
    }
    try {
      const [injected] = await scripting.executeScript({
        target: { tabId: sender.tab.id!, frameIds: [sender.frameId!] },
        world: 'MAIN',
        func: evalSnippets[id as keyof typeof evalSnippets],
      });
      return { type: 'evalResp', id: msg.id, result: injected?.result };
    } catch {
      // The frame can be gone (navigated or removed) before the snippet runs.
      if (globalThis.__DEV__) console.log(`Cookie Oven: eval ${id} failed on ${sender.url}`);
      return { type: 'evalResp', id: msg.id, result: false };
    }
  }
  // Results and done get no reply.
  if (msg.type === 'autoconsentDone') {
    // isCosmetic comes from the rule: after an accept click the pop-up was answered, not hidden.
    const hidden = !!msg.isCosmetic && policyFor((await readSettings(storage)).preset).answer === 'reject';
    if (globalThis.__DEV__ && hidden) console.log(`Cookie Oven: hid ${msg.cmp} pop-up on ${sender.url}`);
    await record(storage, { type: 'popup', tabId: sender.tab.id!, hidden, private: !!sender.tab.incognito }).catch(() => {});
    return;
  }
  if (globalThis.__DEV__) {
    if (msg.type === 'optOutResult' || msg.type === 'optInResult') {
      console.log(`Cookie Oven: ${msg.cmp} ${msg.type === 'optInResult' ? 'accept' : 'reject'}${msg.result ? '' : ' failed'} on ${sender.url}`);
    } else if (msg.type === 'autoconsentError') {
      console.log(`Cookie Oven: error on ${sender.url}`, msg.details);
    }
  }
}
