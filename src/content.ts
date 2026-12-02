import AutoConsent from '@duckduckgo/autoconsent';

const consent: AutoConsent = new AutoConsent(async (msg) => {
  const reply = await chrome.runtime.sendMessage(msg);
  if (reply) await consent.receiveMessageCallback(reply);
});
