import { evalSnippets, filterCompactRules } from '@duckduckgo/autoconsent';
import compactRules from '@duckduckgo/autoconsent/rules/compact-rules.json' with { type: 'json' };
import fullRules from '@duckduckgo/autoconsent/rules/rules.json' with { type: 'json' };
import { policyFor } from './presets.ts';
import { readSettings } from './settings.ts';
import { siteOf } from './site.ts';

type Deps = {
  runtime: Pick<typeof chrome.runtime, 'id'>;
  scripting: Pick<typeof chrome.scripting, 'executeScript'>;
  storage: Pick<typeof chrome.storage, 'local'>;
};

// Answers one autoconsent content-script message; undefined means no reply.
export async function handleConsentMessage(
  msg: { type: string; id?: string; code?: string; snippetId?: string },
  sender: chrome.runtime.MessageSender,
  { runtime, scripting, storage }: Deps,
) {
  if (sender.id !== runtime.id || !sender.tab || !sender.url) return;
  if (msg.type === 'init') {
    const { preset, paused } = await readSettings(storage);
    // D3: only accept needs the full rules; compact rules cannot opt in.
    const optIn = policyFor(preset).answer === 'accept';
    return {
      type: 'initResp',
      rules: optIn
        ? { autoconsent: fullRules.autoconsent }
        : { autoconsent: [], compact: filterCompactRules(compactRules, { url: sender.url, mainFrame: sender.frameId === 0 }) },
      // The tab's page decides, so frames of other domains inside a paused site are left alone too.
      config: { enabled: !paused.includes(siteOf(sender.tab.url ?? sender.url)), autoAction: optIn ? 'optIn' : 'optOut', enableCosmeticRules: true },
    };
  }
  if (msg.type === 'eval') {
    // Main-world code only from autoconsent's own snippets, by id; msg.code is never run.
    const id = msg.snippetId;
    if (!id || !Object.hasOwn(evalSnippets, id)) return { type: 'evalResp', id: msg.id, result: false };
    const [injected] = await scripting.executeScript({
      target: { tabId: sender.tab.id!, frameIds: [sender.frameId!] },
      world: 'MAIN',
      func: evalSnippets[id as keyof typeof evalSnippets],
    });
    return { type: 'evalResp', id: msg.id, result: injected?.result };
  }
}
