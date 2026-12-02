import { filterCompactRules } from '@duckduckgo/autoconsent';
import compactRules from '@duckduckgo/autoconsent/rules/compact-rules.json' with { type: 'json' };

type Deps = {
  runtime: Pick<typeof chrome.runtime, 'id'>;
  scripting: Pick<typeof chrome.scripting, 'executeScript'>;
  storage: Pick<typeof chrome.storage, 'local'>;
};

// Answers one autoconsent content-script message; undefined means no reply.
export async function handleConsentMessage(msg: { type: string }, sender: chrome.runtime.MessageSender, { runtime }: Deps) {
  if (sender.id !== runtime.id || !sender.tab || !sender.url) return;
  if (msg.type === 'init') {
    return {
      type: 'initResp',
      rules: { autoconsent: [], compact: filterCompactRules(compactRules, { url: sender.url, mainFrame: sender.frameId === 0 }) },
      config: { enabled: true, autoAction: 'optOut', enableCosmeticRules: true },
    };
  }
}
