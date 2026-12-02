<script lang="ts">
  import { PRESETS, type Preset } from '../presets.ts';
  import { readSettings, setPaused, setPreset } from '../settings.ts';
  import { siteOf } from '../site.ts';

  let preset = $state<Preset>();
  let paused = $state<string[]>([]);
  let site = $state<string>(); // undefined: the active tab is not an http or https page (D6)
  let error = $state('');

  Promise.all([readSettings(chrome.storage), chrome.tabs.query({ active: true, currentWindow: true })]).then(([settings, [tab]]) => {
    preset = settings.preset;
    paused = settings.paused;
    if (tab?.url && /^https?:/.test(tab.url)) site = siteOf(tab.url);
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
  const pause = (on: boolean) => save(() => setPaused(chrome.storage, site!, on));
</script>

<main>
  <h1>Cookie Oven</h1>
  {#if preset}
    <fieldset>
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
    <label>
      <input type="checkbox" role="switch" disabled={!site} checked={!!site && paused.includes(site)} onchange={(e) => pause(e.currentTarget.checked)} />
      Pause on this site{site ? `: ${site}` : ''}
    </label>
    {#if !site}<p>Cookie Oven does not run on this page.</p>{/if}
    {#if error}<p role="alert">{error}</p>{/if}
  {/if}
</main>

<style>
  main { width: 320px; padding: 12px; font: 14px/1.4 system-ui, sans-serif; }
  h1 { font-size: 18px; margin: 0 0 8px; }
  fieldset { border: 1px solid #ccc; margin: 0 0 12px; padding: 8px; }
  label { display: block; padding: 4px 0; }
  .preset span { display: block; margin-left: 24px; color: #555; }
</style>
