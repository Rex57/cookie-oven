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
  import Help from './Help.svelte';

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
  let phoneEl = $state<HTMLElement>();
  let orderBtn = $state<HTMLButtonElement>();
  const isPaused = $derived(!!site && paused.includes(site));
  const card = $derived(PRESETS.find((p) => p.id === preset?.kind)!);
  const choiceName = $derived(PRESETS.find((p) => p.id === choice?.kind)?.name);
  const showCookie = $derived(stage === 'idle' || stage === 'phone' || stage === 'serve');
  const baking = $derived(stage === 'oven' || stage === 'open' || stage === 'tray');

  // D7: one row per Ingredient, with what it counts (design, ledger row).
  const INGREDIENTS: [keyof Counts, string, string][] = [
    ['flour', 'Flour', 'Page visits where it did work'],
    ['sugar', 'Sugar', 'Pop-ups answered'],
    ['chocochips', 'Chocochips', 'Ad trackers deleted'],
    ['butter', 'Butter', 'Analytics trackers deleted'],
    ['eggs', 'Eggs', 'Pop-ups hidden'],
    ['salt', 'Salt', 'Unknown cookies left alone'],
  ];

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
      error = `Not saved: ${(e as Error).message}`;
    }
    ({ preset, paused } = await readSettings(chrome.storage));
  }
  const pause = () => save(() => setPaused(chrome.storage, site!, !isPaused));
  const show = (id: string) => document.getElementById(id)?.scrollIntoView();

  function openPhone() {
    error = '';
    choice = { ...preset! };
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
    const next = { preset: { ...choice! }, seed: 1 + Math.floor(Math.random() * 2 ** 30) };
    try {
      await placeOrder(chrome.storage, next.preset, next.seed);
    } catch (e) {
      error = `Your order was not saved: ${(e as Error).message}`;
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
  function closeHelp() {
    help = false;
    helpBtn?.focus();
  }
</script>

<div class="popup" bind:this={popupEl}>
  <header>
    <img src="icons/icon-32.png" width="26" height="26" alt="" />
    <h1>Cookie Oven</h1>
    <button class="helpbtn" bind:this={helpBtn} disabled={stage !== 'idle'} aria-label="Help: what each control does" aria-expanded={help} onclick={() => (help = true)}>?</button>
  </header>
  {#if preset}
    <div class="site">
      <span data-help="The site in this tab.">{site ?? 'Not a web page'}</span>
      <button class="pause" aria-pressed={isPaused} disabled={!site} aria-describedby={site ? undefined : 'why'} data-help="Turn Cookie Oven off on this site only. The cookie cracks." onclick={pause}>Pause on this site</button>
    </div>
    {#if !site}<p id="why" class="why">Cookie Oven does not run on this page.</p>{/if}
    <main>
      <section class="home">
        <div class="stage">
          <div data-help="Your cookie. More chips: more cookies allowed.">
            {#if showCookie}
              <div in:fly={{ y: 130, duration: 700 * T }} out:fade={{ duration: 250 * T }}>
                <Cookie {seed} {preset} spin cracked={isPaused} size={200} label="{card.name} cookie with {chipsFor(preset)} chips" />
              </div>
            {/if}
          </div>
          {#if baking && pending}
            <div class="ovenwrap" in:scale={{ duration: 400 * T, start: 0.6 }} out:fade={{ duration: 350 * T }}>
              <Oven open={stage !== 'oven'} trayOut={stage === 'tray'} seed={pending.seed} preset={pending.preset} />
            </div>
          {/if}
        </div>
        <h2>{card.name}</h2>
        <p class="label" class:paused={isPaused}>{isPaused ? 'Paused on this site' : card.label}</p>
        {#if error}<p role="alert">{error}</p>{/if}
        {#if !setupDone}<button class="finish" data-help="Finish the setup: pick your first cookie." onclick={() => chrome.tabs.create({ url: 'setup.html' })}>Finish setup</button>{/if}
        <div class="actions">
          <button class="primary" bind:this={orderBtn} data-help="Pick a new cookie: a new cookie rule for all sites." data-help-pos="above" disabled={stage !== 'idle'} onclick={openPhone}>Make an order</button>
          <button class="secondary" data-help="See what Cookie Oven did." data-help-pos="above" disabled={stage !== 'idle'} onclick={() => show('ingredients')}>Ingredients</button>
        </div>
      </section>
      <!-- Until T-5: the counts table. -->
      {#if counts}
        <table id="ingredients">
          <caption>Ingredients</caption>
          <thead><tr><th scope="col">Ingredient</th><th scope="col">Counts</th><th scope="col">This site</th><th scope="col">All time</th></tr></thead>
          <tbody>
            {#each INGREDIENTS as [key, name, meaning] (key)}
              <tr><th scope="row">{name}</th><td>{meaning}</td><td>{site ? counts.site[key] : ''}</td><td>{counts.all[key]}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
      {#if stage === 'phone' && choice}
        <div class="backdrop" role="presentation" onclick={closePhone} transition:fade={{ duration: 200 * T }}></div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="phonewrap" bind:this={phoneEl} onkeydown={(e) => e.key === 'Escape' && closePhone()} in:fly={{ y: 560, duration: 500 * T }} out:fly={{ y: 560, duration: 400 * T }}>
          <Phone label="Order a cookie">
            <div class="appbar"><b class="display">Order</b><button class="x" aria-label="Close" onclick={closePhone}>✕</button></div>
            <div class="body"><Cards bind:preset={choice} /></div>
            <button class="orderbtn display" onclick={order}>Place order: {choiceName}</button>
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
  .pause { border: 1px solid var(--ink); background: transparent; border-radius: 999px; padding: 3px 11px; font-size: 12px; }
  .pause[aria-pressed='true'] { background: var(--ink); color: var(--cream); }
  .pause:disabled { opacity: 0.5; cursor: default; }
  .why { margin: 0; padding: 4px 14px; font-size: 12px; color: var(--muted); background: var(--tint); }
  main { position: relative; flex: 1; overflow-y: auto; }
  .home { min-height: 100%; display: flex; flex-direction: column; align-items: center; padding-top: 4px; }
  h2 { margin: 12px 0 0; font-size: 28px; }
  .label { margin: 2px 0 0; color: var(--muted); }
  .label.paused { color: var(--accent); font-weight: 600; }
  .finish { margin-top: 8px; border: 1px solid var(--accent); background: #fff; color: var(--accent); border-radius: 999px; padding: 5px 14px; font-weight: 600; }
  .actions { margin-top: auto; padding: 14px; display: flex; gap: 10px; width: 100%; }
  .actions button { flex: 1; border: 0; border-radius: 999px; padding: 11px; font-size: 17px; font-family: var(--display); font-style: italic; font-weight: 600; }
  .primary { background: var(--accent); color: #fff; }
  .secondary { background: var(--ink); color: var(--cream); }
  .stage { position: relative; width: 100%; height: 230px; display: grid; place-items: center; }
  .ovenwrap { position: absolute; top: 4px; left: 50%; margin-left: -115px; }
  .helpbtn:disabled, .actions button:disabled { opacity: 0.5; cursor: default; }
  .backdrop { position: fixed; inset: 0; background: rgba(25, 3, 0, 0.4); }
  .phonewrap { position: fixed; left: 50%; top: 50px; margin-left: -125px; }
  .appbar { display: flex; justify-content: space-between; align-items: center; font-size: 20px; }
  .x { border: 0; background: var(--tint); border-radius: 50%; width: 28px; height: 28px; }
  .body { flex: 1; min-height: 0; overflow-y: auto; }
  .orderbtn { border: 0; border-radius: 999px; padding: 12px; background: var(--accent); color: #fff; font-size: 17px; }
  table { width: calc(100% - 28px); margin: 0 14px 14px; border-collapse: collapse; font-size: 13px; }
  caption { text-align: left; font-weight: bold; padding-bottom: 4px; }
  th, td { text-align: left; padding: 2px 4px; vertical-align: top; }
  td:nth-child(n + 3), thead th:nth-child(n + 3) { text-align: right; }
  td:nth-child(2) { color: var(--muted); }
</style>
