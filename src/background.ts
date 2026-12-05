import { createCleanup } from './cleanup.ts';
import { handleConsentMessage } from './consent.ts';
import { record } from './ledger.ts';
import { isStricter } from './presets.ts';
import { withDefaults } from './settings.ts';

const cleanup = createCleanup(chrome);

// The store's review counts a permission as used only where the code names it, so chrome.scripting is named here, not
// only reached inside handleConsentMessage through the object it is given (v1.0.0 was rejected for an unused scripting).
const consentDeps = { runtime: chrome.runtime, storage: chrome.storage, scripting: { executeScript: chrome.scripting.executeScript.bind(chrome.scripting) } };
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleConsentMessage(msg, sender, consentDeps).then(sendResponse);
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

// Run 4, D2: the install (not an update) opens the setup page; the first cleanup waits for "Start baking".
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: 'setup.html' });
});

// "Start baking" (setupDone becomes true) and a stricter preset (run 2, D3) run the consent reset and a sweep;
// one change runs them at most once.
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local') return;
  const started = changes.setupDone?.newValue === true && changes.setupDone.oldValue !== true;
  const stricter = !!changes.preset && isStricter(withDefaults(changes.preset.oldValue), withDefaults(changes.preset.newValue));
  if (!started && !stricter) return;
  await cleanup.resetConsentCookies();
  await cleanup.sweep();
});

cleanup.resume();
