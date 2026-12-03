<script lang="ts">
  import Cookie from '../art/Cookie.svelte';
  import { PRESETS, type Preset } from '../presets.ts';
  import { readCounts, type Counts } from '../ledger.ts';
  import { readSettings, setPaused, setPreset } from '../settings.ts';
  import { siteOf } from '../site.ts';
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
  const isPaused = $derived(!!site && paused.includes(site));
  const card = $derived(PRESETS.find((p) => p.id === preset?.kind)!);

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
  const choose = (next: Preset) => save(() => setPreset(chrome.storage, (preset = next)));
  const pause = () => save(() => setPaused(chrome.storage, site!, !isPaused));
  const show = (id: string) => document.getElementById(id)?.scrollIntoView();
  function closeHelp() {
    help = false;
    helpBtn?.focus();
  }
</script>

<div class="popup" bind:this={popupEl}>
  <header>
    <img src="icons/icon-32.png" width="26" height="26" alt="" />
    <h1>Cookie Oven</h1>
    <button class="helpbtn" bind:this={helpBtn} aria-label="Help: what each control does" aria-expanded={help} onclick={() => (help = true)}>?</button>
  </header>
  {#if preset}
    <div class="site">
      <span data-help="The site in this tab.">{site ?? 'Not a web page'}</span>
      <button class="pause" aria-pressed={isPaused} disabled={!site} aria-describedby={site ? undefined : 'why'} data-help="Turn Cookie Oven off on this site only. The cookie cracks." onclick={pause}>Pause on this site</button>
    </div>
    {#if !site}<p id="why" class="why">Cookie Oven does not run on this page.</p>{/if}
    <main>
      <section class="home">
        <div data-help="Your cookie. More chips: more cookies allowed."><Cookie {seed} {preset} spin cracked={isPaused} size={200} label="{card.name} cookie" /></div>
        <h2>{card.name}</h2>
        <p class="label" class:paused={isPaused}>{isPaused ? 'Paused on this site' : card.label}</p>
        {#if error}<p role="alert">{error}</p>{/if}
        {#if !setupDone}<button class="finish" data-help="Finish the setup: pick your first cookie." onclick={() => chrome.tabs.create({ url: 'setup.html' })}>Finish setup</button>{/if}
        <div class="actions">
          <button class="primary" data-help="Pick a new cookie: a new cookie rule for all sites." data-help-pos="above" onclick={() => show('order')}>Make an order</button>
          <button class="secondary" data-help="See what Cookie Oven did." data-help-pos="above" onclick={() => show('ingredients')}>Ingredients</button>
        </div>
      </section>
      <!-- Until T-4 and T-5: the plain preset controls and the counts table. -->
      <fieldset id="order">
        <legend>Preset</legend>
        {#each PRESETS as p (p.id)}
          <label class="preset">
            <input type="radio" name="preset" value={p.id} checked={preset.kind === p.id} onchange={() => choose({ ...preset!, kind: p.id })} />
            <strong>{p.name}</strong> <span>{p.label}</span>
          </label>
        {/each}
      </fieldset>
      {#if preset.kind === 'custom'}
        <fieldset>
          <legend>Your mix</legend>
          <label><input type="checkbox" role="switch" checked={preset.analytics} onchange={(e) => choose({ ...preset!, analytics: e.currentTarget.checked })} /> Analytics</label>
          <label><input type="checkbox" role="switch" checked={preset.marketing} onchange={(e) => choose({ ...preset!, marketing: e.currentTarget.checked })} /> Marketing</label>
        </fieldset>
      {/if}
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
  .home { min-height: 100%; display: flex; flex-direction: column; align-items: center; padding-top: 24px; }
  h2 { margin: 12px 0 0; font-size: 28px; }
  .label { margin: 2px 0 0; color: var(--muted); }
  .label.paused { color: var(--accent); font-weight: 600; }
  .finish { margin-top: 8px; border: 1px solid var(--accent); background: #fff; color: var(--accent); border-radius: 999px; padding: 5px 14px; font-weight: 600; }
  .actions { margin-top: auto; padding: 14px; display: flex; gap: 10px; width: 100%; }
  .actions button { flex: 1; border: 0; border-radius: 999px; padding: 11px; font-size: 17px; font-family: var(--display); font-style: italic; font-weight: 600; }
  .primary { background: var(--accent); color: #fff; }
  .secondary { background: var(--ink); color: var(--cream); }
  fieldset { border: 1px solid var(--line); margin: 0 14px 12px; padding: 8px; }
  label { display: block; padding: 4px 0; }
  .preset span { display: block; margin-left: 24px; color: var(--muted); }
  table { width: calc(100% - 28px); margin: 0 14px 14px; border-collapse: collapse; font-size: 13px; }
  caption { text-align: left; font-weight: bold; padding-bottom: 4px; }
  th, td { text-align: left; padding: 2px 4px; vertical-align: top; }
  td:nth-child(n + 3), thead th:nth-child(n + 3) { text-align: right; }
  td:nth-child(2) { color: var(--muted); }
</style>
