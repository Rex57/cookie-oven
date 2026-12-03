<script lang="ts">
  import type { Preset } from '../presets.ts';
  import { finishSetup, readSettings } from '../settings.ts';
  import Cards from '../ui/Cards.svelte';

  let preset = $state<Preset>();
  let done = $state(false);
  let error = $state('');
  readSettings(chrome.storage).then((s) => (preset = s.preset));

  async function start() {
    error = '';
    try {
      await finishSetup(chrome.storage, preset!);
      done = true;
    } catch (e) {
      error = chrome.i18n.getMessage('notSaved', (e as Error).message);
    }
  }
</script>

<main>
  <h1>{chrome.i18n.getMessage('extShortName')}</h1>
  <p>{chrome.i18n.getMessage('setupIntro')}</p>
  {#if preset}
    <Cards bind:preset />
    <button class="start display" onclick={start}>{chrome.i18n.getMessage('startBaking')}</button>
  {/if}
  {#if done}<p role="status">{chrome.i18n.getMessage('setupDone')}</p>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
  <p class="privacy"><a href="privacy.html" target="_blank">{chrome.i18n.getMessage('privacy')}</a></p>
</main>

<style>
  main { max-width: 380px; margin: 40px auto; padding: 0 16px; }
  h1 { font-size: 34px; margin: 0 0 4px; text-align: center; }
  main > p { text-align: center; color: var(--muted); }
  .privacy { font-size: 12px; }
  .privacy a { color: var(--muted); }
  .start { display: block; width: 100%; border: 0; border-radius: 999px; padding: 12px; background: var(--accent); color: #fff; font-size: 20px; }
</style>
