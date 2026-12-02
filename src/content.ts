import AutoConsent from '@duckduckgo/autoconsent';

const consent: AutoConsent = new AutoConsent(async (msg) => {
  if (msg.type === 'autoconsentDone' && msg.isCosmetic) unlockScroll();
  const reply = await chrome.runtime.sendMessage(msg);
  if (reply) await consent.receiveMessageCallback(reply);
});

// D10: a hidden pop-up often leaves the page's scroll lock behind.
function unlockScroll() {
  for (const el of [document.documentElement, document.body]) {
    const style = getComputedStyle(el);
    if (style.overflow === 'hidden' || style.overflowY === 'hidden') el.style.setProperty('overflow', 'auto', 'important');
  }
}
