<script lang="ts">
  import { tick } from 'svelte';
  import { fade, fly, scale } from 'svelte/transition';
  import Cookie from '../art/Cookie.svelte';
  import Oven from '../art/Oven.svelte';
  import Phone from '../art/Phone.svelte';
  import { chipsFor } from '../bake.ts';
  import { PRESETS, type Preset } from '../presets.ts';
  import { readCounts, type Counts } from '../ledger.ts';
  import { placeOrder, readSettings, setPaused } from '../settings.ts';
  import { siteOf } from '../site.ts';
  import Cards from '../ui/Cards.svelte';
  import { T } from '../ui/motion.ts';
  import { trap } from '../ui/trap.ts';
  import Help from './Help.svelte';
  import Ingredients from './Ingredients.svelte';

  let preset = $state<Preset>();
  let paused = $state<string[]>([]);
  let site = $state<string>(); // undefined: the active tab is not an http or https page (D6)
  let error = $state('');
  let counts = $state<{ site: Counts; all: Counts }>();
  let setupDone = $state(true);
  let seed = $state<number>();
  let help = $state(false);
  let popupEl = $state<HTMLElement>();
  let helpBtn = $state<HTMLButtonElement>();
  let stage = $state<'idle' | 'phone' | 'oven' | 'open' | 'tray' | 'serve'>('idle');
  let choice = $state<Preset>(); // the card on the phone
  let pending = $state<{ preset: Preset; seed: number }>();
  let busy = $state(false); // an order is being saved: a second click places no second order
  let phoneEl = $state<HTMLElement>();
  let orderBtn = $state<HTMLButtonElement>();
  let ingredientsBtn = $state<HTMLButtonElement>();
  let page = $state<'home' | 'ingredients'>('home');
  const modal = $derived(stage === 'phone' || help); // the phone or Help is open: the rest of the popup is inert (fix F11)
  const isPaused = $derived(!!site && paused.includes(site));
  const card = $derived(PRESETS.find((p) => p.id === preset?.kind)!);
  const choiceName = $derived(chrome.i18n.getMessage(PRESETS.find((p) => p.id === choice?.kind)?.name ?? ''));
  const showCookie = $derived(stage === 'idle' || stage === 'phone' || stage === 'serve');
  const baking = $derived(stage === 'oven' || stage === 'open' || stage === 'tray');

  Promise.all([readSettings(chrome.storage), chrome.tabs.query({ active: true, currentWindow: true })]).then(([settings, [tab]]) => {
    ({ preset, paused, setupDone, seed } = settings);
    if (tab?.url && /^https?:/.test(tab.url)) site = siteOf(tab.url);
    readCounts(chrome.storage, site ?? '').then((c) => (counts = c));
  });

  async function save(write: () => Promise<void>) {
    error = '';
    try {
      await write();
    } catch (e) {
      error = chrome.i18n.getMessage('notSaved', (e as Error).message);
    }
    ({ preset, paused } = await readSettings(chrome.storage));
  }
  const pause = () => save(() => setPaused(chrome.storage, site!, !isPaused));
  // The cookie rolls out to the left and the packages come in (prototype roll).
  // N1: the intros play only on the way back from Ingredients, not when the popup first shows its page.
  let back = false;
  const intro = (ms: number) => (back ? ms * T : 0);
  const roll = (_: Element, p?: { intro?: boolean }) => ({ duration: p?.intro ? intro(750) : 750 * T, css: (t: number) => `transform: translateX(${(t - 1) * 420}px) rotate(${(t - 1) * 360}deg)` });
  async function home() {
    back = true;
    page = 'home';
    await tick();
    ingredientsBtn?.focus();
  }

  // Finish setup: the open setup tab gets the focus; only with none does a new one open (fix F15).
  async function finishSetup() {
    const [open] = await chrome.tabs.query({ url: chrome.runtime.getURL('setup.html') });
    if (open?.id === undefined) return void chrome.tabs.create({ url: 'setup.html' });
    await chrome.tabs.update(open.id, { active: true });
    await chrome.windows.update(open.windowId, { focused: true });
  }

  function openPhone() {
    error = '';
    choice = { ...preset! };
    busy = false;
    stage = 'phone';
  }
  async function closePhone() {
    stage = 'idle';
    await tick(); // Make an order is enabled again
    orderBtn?.focus();
  }
  $effect(() => phoneEl?.querySelector<HTMLElement>('[role="group"]')?.focus());

  // The order is saved first; then the oven opens, the tray comes out, and the new cookie arrives (prototype placeOrder).
  async function order() {
    if (busy) return;
    busy = true;
    const next = { preset: { ...choice! }, seed: 1 + Math.floor(Math.random() * 2 ** 30) };
    try {
      await placeOrder(chrome.storage, next.preset, next.seed);
    } catch (e) {
      error = chrome.i18n.getMessage('orderNotSaved', (e as Error).message);
      closePhone();
      return;
    }
    pending = next;
    stage = 'oven';
    setTimeout(() => (stage = 'open'), 800 * T);
    setTimeout(() => (stage = 'tray'), 1500 * T);
    setTimeout(() => {
      ({ preset, seed } = next);
      stage = 'serve';
    }, 2700 * T);
    setTimeout(async () => {
      stage = 'idle';
      await tick();
      orderBtn?.focus();
    }, 3500 * T);
  }
  async function closeHelp() {
    help = false;
    await tick(); // the header is no longer inert
    helpBtn?.focus();
  }
</script>

<div class="popup" bind:this={popupEl}>
  <header inert={modal}>
    <img src="icons/icon-32.png" width="26" height="26" alt="" />
    <h1>{chrome.i18n.getMessage('extShortName')}</h1>
    <button class="helpbtn" bind:this={helpBtn} disabled={stage !== 'idle'} aria-label={chrome.i18n.getMessage('helpButton')} aria-expanded={help} onclick={() => (help = true)}>?</button>
  </header>
  {#if preset}
    <div class="site" inert={modal}>
      <span data-help={chrome.i18n.getMessage('siteHelp')}>{site ?? chrome.i18n.getMessage('notAWebPage')}</span>
      <button class="pause" aria-pressed={isPaused} disabled={!site} aria-describedby={site ? undefined : 'why'} data-help={chrome.i18n.getMessage('pauseHelp')} onclick={pause}>{chrome.i18n.getMessage('pause')}</button>
    </div>
    {#if !site}<p id="why" class="why" inert={modal}>{chrome.i18n.getMessage('notRunHere')}</p>{/if}
    <main>
      {#if page === 'home'}
      <section class="home" inert={modal}>
        <div class="stage">
          <div data-help={chrome.i18n.getMessage('cookieHelp')} in:roll|global={{ intro: true }} out:roll|global>
            {#if showCookie}
              <div in:fly={{ y: 130, duration: 700 * T }} out:fade={{ duration: 250 * T }}>
                <Cookie {seed} {preset} spin cracked={isPaused} size={200} label={chrome.i18n.getMessage('cookieWithChips', [chrome.i18n.getMessage(card.name), String(chipsFor(preset))])} />
              </div>
            {/if}
          </div>
          {#if baking && pending}
            <div class="ovenwrap" in:scale={{ duration: 400 * T, start: 0.6 }} out:fade={{ duration: 350 * T }}>
              <Oven open={stage !== 'oven'} trayOut={stage === 'tray'} seed={pending.seed} preset={pending.preset} />
            </div>
          {/if}
        </div>
        <div class="caption" out:fade|global={{ duration: 200 * T }} in:fade|global={{ duration: intro(300), delay: intro(400) }}>
          <h2>{chrome.i18n.getMessage(card.name)}</h2>
          <p class="label" class:paused={isPaused}>{isPaused ? chrome.i18n.getMessage('pausedHere') : chrome.i18n.getMessage(card.label)}</p>
        </div>
        {#if error}<p role="alert">{error}</p>{/if}
        {#if !setupDone}<button class="finish" out:fade|global={{ duration: 200 * T }} in:fade|global={{ duration: intro(300), delay: intro(400) }} data-help={chrome.i18n.getMessage('finishHelp')} onclick={finishSetup}>{chrome.i18n.getMessage('finishSetup')}</button>{/if}
        <div class="actions" out:fade|global={{ duration: 200 * T }} in:fade|global={{ duration: intro(300), delay: intro(400) }}>
          <button class="primary" bind:this={orderBtn} data-help={chrome.i18n.getMessage('orderHelp')} data-help-pos="above" disabled={stage !== 'idle'} onclick={openPhone}>{chrome.i18n.getMessage('makeOrder')}</button>
          <button class="secondary" bind:this={ingredientsBtn} data-help={chrome.i18n.getMessage('ingredientsHelp')} data-help-pos="above" disabled={stage !== 'idle' || !counts} onclick={() => (page = 'ingredients')}>{chrome.i18n.getMessage('ingredients')}</button>
        </div>
      </section>
      {:else if counts}
        <div inert={modal}><Ingredients {counts} {site} onback={home} /></div>
      {/if}
      {#if stage === 'phone' && choice}
        <div class="backdrop" role="presentation" onclick={closePhone} transition:fade={{ duration: 200 * T }}></div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="phonewrap" bind:this={phoneEl} use:trap onkeydown={(e) => e.key === 'Escape' && closePhone()} in:fly={{ y: 560, duration: 500 * T }} out:fly={{ y: 560, duration: 400 * T }}>
          <Phone label={chrome.i18n.getMessage('orderPhone')}>
            <div class="appbar"><b class="display">{chrome.i18n.getMessage('order')}</b><button class="x" aria-label={chrome.i18n.getMessage('close')} onclick={closePhone}>✕</button></div>
            <div class="body"><Cards bind:preset={choice} /></div>
            <button class="orderbtn display" disabled={busy} onclick={order}>{chrome.i18n.getMessage('placeOrder', choiceName)}</button>
          </Phone>
        </div>
      {/if}
    </main>
  {/if}
  {#if help && popupEl}<Help root={popupEl} onclose={closeHelp} />{/if}
</div>

<style>
  .popup { position: relative; width: 380px; height: 560px; display: flex; flex-direction: column; overflow: hidden; }
  header { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--line); }
  h1 { font-size: 20px; margin: 0; }
  .helpbtn { margin-left: auto; width: 28px; height: 28px; padding: 0; border-radius: 50%; border: 1px solid var(--line); background: #fff; font-family: var(--display); font-style: italic; font-weight: 600; font-size: 17px; line-height: 1; }
  .site { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 14px; font-size: 12px; background: var(--tint); }
  .site span { padding-left: 10px; } /* F3: the Help badge (20 px, 10 px out from the corner) clears the site name */
  .pause { border: 1px solid var(--ink); background: transparent; border-radius: 999px; padding: 3px 11px; font-size: 12px; }
  .pause[aria-pressed='true'] { background: var(--ink); color: var(--cream); }
  .pause:disabled { opacity: 0.5; cursor: default; }
  .why { margin: 0; padding: 4px 14px; font-size: 12px; color: var(--muted); background: var(--tint); }
  main { position: relative; flex: 1; overflow: hidden; }
  .home { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; padding-top: 4px; }
  h2 { margin: 0; font-size: 28px; }
  .label { margin: 2px 0 0; color: var(--muted); }
  .label.paused { color: var(--accent); font-weight: 600; }
  .finish { margin-top: 8px; border: 1px solid var(--accent); background: #fff; color: var(--accent); border-radius: 999px; padding: 5px 14px; font-weight: 600; }
  .actions { margin-top: auto; padding: 14px; display: flex; gap: 10px; width: 100%; }
  .actions button { flex: 1; border: 0; border-radius: 999px; padding: 11px; font-size: 17px; font-family: var(--display); font-style: italic; font-weight: 600; }
  .primary { background: var(--accent); color: #fff; }
  .secondary { background: var(--ink); color: var(--cream); }
  .stage { position: relative; width: 100%; height: 290px; display: grid; place-items: center; }
  .ovenwrap { position: absolute; top: 20px; left: 50%; margin-left: -115px; }
  .caption { text-align: center; }
  .helpbtn:disabled, .actions button:disabled { opacity: 0.5; cursor: default; }
  .backdrop { position: fixed; inset: 0; background: rgba(25, 3, 0, 0.4); }
  .phonewrap { position: fixed; left: 50%; top: 50px; margin-left: -125px; }
  .appbar { display: flex; justify-content: space-between; align-items: center; font-size: 20px; }
  .x { border: 0; background: var(--tint); border-radius: 50%; width: 28px; height: 28px; }
  .body { flex: 1; min-height: 0; overflow-y: auto; }
  .orderbtn { border: 0; border-radius: 999px; padding: 12px; background: var(--accent); color: #fff; font-size: 17px; }
</style>
