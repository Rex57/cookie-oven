import { filterCompactRules } from '@duckduckgo/autoconsent';
import compactRules from '@duckduckgo/autoconsent/rules/compact-rules.json' with { type: 'json' };
import fullRules from '@duckduckgo/autoconsent/rules/rules.json' with { type: 'json' };
import { policyFor } from './presets.ts';
import { readSettings } from './settings.ts';

type Deps = {
  runtime: Pick<typeof chrome.runtime, 'id'>;
  scripting: Pick<typeof chrome.scripting, 'executeScript'>;
  storage: Pick<typeof chrome.storage, 'local'>;
};

// Answers one autoconsent content-script message; undefined means no reply.
export async function handleConsentMessage(msg: { type: string }, sender: chrome.runtime.MessageSender, { runtime, storage }: Deps) {
  if (sender.id !== runtime.id || !sender.tab || !sender.url) return;
  if (msg.type === 'init') {
    const { preset } = await readSettings(storage);
    // D3: only accept needs the full rules; compact rules cannot opt in.
    const optIn = policyFor(preset).answer === 'accept';
    return {
      type: 'initResp',
      rules: optIn
        ? { autoconsent: fullRules.autoconsent }
        : { autoconsent: [], compact: filterCompactRules(compactRules, { url: sender.url, mainFrame: sender.frameId === 0 }) },
      config: { enabled: true, autoAction: optIn ? 'optIn' : 'optOut', enableCosmeticRules: true },
    };
  }
}
