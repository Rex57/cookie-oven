import { createCleanup } from './cleanup.ts';
import { handleConsentMessage } from './consent.ts';

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleConsentMessage(msg, sender, chrome).then(sendResponse);
  return true;
});

chrome.cookies.onChanged.addListener(createCleanup(chrome).onCookieChanged);
