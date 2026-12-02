import { createCleanup } from './cleanup.ts';
import { handleConsentMessage } from './consent.ts';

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

cleanup.resume();
