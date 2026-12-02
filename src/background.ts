import { createCleanup } from './cleanup.ts';
import { handleConsentMessage } from './consent.ts';
import { isStricter, type Preset } from './presets.ts';
import { DEFAULT_PRESET } from './settings.ts';

const cleanup = createCleanup(chrome);

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleConsentMessage(msg, sender, chrome).then(sendResponse);
  return true;
});

chrome.cookies.onChanged.addListener(cleanup.onCookieChanged);

// D2: the first cleanup at install, with the saved or default preset.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install') return;
  await cleanup.resetConsentCookies();
  await cleanup.sweep();
});

// D3: a stricter preset runs the consent reset and a sweep again.
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !changes.preset) return;
  const [from, to] = [changes.preset.oldValue, changes.preset.newValue].map((p) => ({ ...DEFAULT_PRESET, ...(p as Partial<Preset>) }));
  if (!isStricter(from, to)) return;
  await cleanup.resetConsentCookies();
  await cleanup.sweep();
});

cleanup.resume();
