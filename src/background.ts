import { createCleanup } from './cleanup.ts';
import { handleConsentMessage } from './consent.ts';
import { record } from './ledger.ts';
import { isStricter } from './presets.ts';
import { withDefaults } from './settings.ts';

const cleanup = createCleanup(chrome);

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleConsentMessage(msg, sender, chrome).then(sendResponse);
  return true;
});

chrome.cookies.onChanged.addListener(cleanup.onCookieChanged);

// D2: a closed tab's page gets no Flour later. onRemoved cannot tell a private tab, but a private tab has no page entry.
chrome.tabs.onRemoved.addListener((tabId) => record(chrome.storage, { type: 'closed', tabId, private: false }).catch(() => {}));
// D2: a tab that starts to load a page Cookie Oven cannot see (not http or https, or a URL it cannot read) leaves its page;
// an http or https load keeps it until the new page's init.
chrome.tabs.onUpdated.addListener((tabId, { status }, tab) => {
  if (status === 'loading' && !/^https?:/.test(tab.url ?? '')) record(chrome.storage, { type: 'closed', tabId, private: false }).catch(() => {});
});

// D2: the first cleanup at install, with the saved or default preset.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install') return;
  await cleanup.resetConsentCookies();
  await cleanup.sweep();
});

// D3: a stricter preset runs the consent reset and a sweep again.
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !changes.preset) return;
  if (!isStricter(withDefaults(changes.preset.oldValue), withDefaults(changes.preset.newValue))) return;
  await cleanup.resetConsentCookies();
  await cleanup.sweep();
});

cleanup.resume();
