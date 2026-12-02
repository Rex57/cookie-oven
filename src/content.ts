import AutoConsent from '@duckduckgo/autoconsent';

let autoAction: string | null = null; // from the initResp config: 'optOut' rejects, 'optIn' accepts

const consent: AutoConsent = new AutoConsent(async (msg) => {
  // isCosmetic comes from the rule, not the action: only an opt-out of a cosmetic rule is a hide.
  if (msg.type === 'autoconsentDone' && msg.isCosmetic && autoAction === 'optOut') unlockScroll();
  const reply = await chrome.runtime.sendMessage(msg);
  if (reply?.type === 'initResp') autoAction = reply.config.autoAction;
  if (reply) await consent.receiveMessageCallback(reply);
});

// D10: a hidden pop-up often leaves the page's scroll lock behind.
function unlockScroll() {
  for (const el of [document.documentElement, document.body]) {
    const style = getComputedStyle(el);
    if (style.overflow === 'hidden' || style.overflowY === 'hidden') el.style.setProperty('overflow', 'auto', 'important');
  }
}
