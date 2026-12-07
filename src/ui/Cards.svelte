<script lang="ts">
  import { fly } from 'svelte/transition';
  import { PRESETS, type Preset } from '../presets.ts';
  import Cookie from '../art/Cookie.svelte';
  import { T } from './motion.ts';

  // The swipe cards of the setup page and the order phone: the preset in, the chosen preset out (bind:preset).
  let { preset = $bindable() }: { preset: Preset } = $props();
  let dir = $state(1);
  let startX: number | undefined;
  let dragX = $state(0);
  const idx = $derived(PRESETS.findIndex((p) => p.id === preset.kind));
  const card = $derived(PRESETS[idx]);

  function step(d: number) {
    dir = d;
    preset = { ...preset, kind: PRESETS[(idx + d + PRESETS.length) % PRESETS.length].id };
  }
  function key(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  }
  function drop(e: PointerEvent) {
    if (startX === undefined) return;
    const dx = e.clientX - startX;
    startX = undefined;
    dragX = 0;
    if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); // a swipe to the left shows the next card
  }
</script>

<svelte:window onpointermove={(e) => startX !== undefined && (dragX = e.clientX - startX)} onpointerup={drop} />

<!-- The card is one focusable group (the carousel pattern): Tab reaches it, the arrow keys change it. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
<div
  class="card"
  role="group"
  tabindex="0"
  aria-label="{chrome.i18n.getMessage(card.name)}: {chrome.i18n.getMessage(card.label)}"
  aria-roledescription={chrome.i18n.getMessage('card')}
  style:transform="translateX({dragX}px)"
  onkeydown={key}
  onpointerdown={(e) => (startX = e.clientX)}
>
  {#key card.id}
    <div class="face" in:fly={{ x: 120 * dir, duration: 300 * T }}>
      <Cookie {preset} size={110} label={chrome.i18n.getMessage('cookieNamed', chrome.i18n.getMessage(card.name))} />
      <b class="display">{chrome.i18n.getMessage(card.name)}</b>
      <small>{chrome.i18n.getMessage(card.label)}</small>
    </div>
  {/key}
</div>
<div class="nav">
  <button class="arrow" aria-label={chrome.i18n.getMessage('previousCard')} onclick={() => step(-1)}>‹</button>
  <span class="dots" aria-hidden="true">{#each PRESETS as p (p.id)}<span class:on={p.id === card.id}></span>{/each}</span>
  <button class="arrow" aria-label={chrome.i18n.getMessage('nextCard')} onclick={() => step(1)}>›</button>
</div>
{#if preset.kind === 'custom'}
  <fieldset class="tops">
    <legend>{chrome.i18n.getMessage('toppings')}</legend>
    <label><span>{chrome.i18n.getMessage('analyticsChips')} <small>{chrome.i18n.getMessage('analyticsChipsNote')}</small></span><input type="checkbox" role="switch" checked={preset.analytics} onchange={(e) => (preset = { ...preset, analytics: e.currentTarget.checked })} /></label>
    <label><span>{chrome.i18n.getMessage('marketingChips')} <small>{chrome.i18n.getMessage('marketingChipsNote')}</small></span><input type="checkbox" role="switch" checked={preset.marketing} onchange={(e) => (preset = { ...preset, marketing: e.currentTarget.checked })} /></label>
    <label class="locked"><span>{chrome.i18n.getMessage('siteSettings')} <small>{chrome.i18n.getMessage('siteSettingsNote')}</small></span><input type="checkbox" role="switch" checked disabled /></label>
  </fieldset>
{/if}

<style>
  .card { display: grid; place-items: center; min-height: 160px; padding: 16px; border-radius: 20px; background: #fff; box-shadow: 0 1px 0 var(--line), 0 10px 24px rgba(25, 3, 0, 0.08); touch-action: pan-y; user-select: none; cursor: grab; }
  .face { display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; }
  .face b { font-size: 26px; }
  .nav { display: flex; align-items: center; justify-content: center; gap: 12px; margin: 10px 0; }
  .arrow { border: 0; background: var(--tint); border-radius: 50%; width: 32px; height: 32px; font-size: 18px; }
  .dots { display: flex; gap: 6px; }
  .dots span { width: 7px; height: 7px; border-radius: 50%; background: var(--line); }
  .dots span.on { background: var(--accent); }
  .tops { border: 0; background: #fff; border-radius: 14px; padding: 6px 12px; margin: 0 0 10px; }
  .tops legend { font-size: 12px; color: var(--muted); padding: 6px 0 0; float: left; width: 100%; }
  /* clear: the legend floats (to sit inside the box), and a flex row beside a float is squeezed next to it */
  .tops label { clear: both; display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 4px 0; font-weight: 600; font-size: 13px; }
  .tops label span { display: flex; flex-direction: column; }
  .tops input { appearance: none; width: 38px; height: 22px; border-radius: 999px; background: #d9d0c9; position: relative; cursor: pointer; flex: none; margin: 0; }
  .tops input::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left 0.15s; }
  .tops input:checked { background: var(--accent); }
  .tops input:checked::after { left: 19px; }
  .tops .locked { opacity: 0.6; }
</style>
