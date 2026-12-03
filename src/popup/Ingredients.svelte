<script lang="ts">
  import { untrack } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import Package from '../art/Package.svelte';
  import type { Counts } from '../ledger.ts';
  import { T } from '../ui/motion.ts';

  // The Ingredients page (prototype Ingredients): one package per count, for this site or all time.
  let { counts, site, onback }: { counts: { site: Counts; all: Counts }; site?: string; onback: () => void } = $props();
  // D8: off an http or https page there is no site, so the page starts on All time.
  let view = $state<'site' | 'all'>(untrack(() => (site ? 'site' : 'all')));
  let tip = $state<keyof Counts>();
  let back = $state<HTMLButtonElement>();
  $effect(() => back?.focus());

  // D7: what each package counts (design, ledger row).
  // fix F13: [key, name, what for many, what for one]
  const ITEMS: [keyof Counts, string, string, string][] = [
    ['flour', 'Flour', 'page visits where Cookie Oven did work', 'page visit where Cookie Oven did work'],
    ['sugar', 'Sugar', 'cookie pop-ups answered', 'cookie pop-up answered'],
    ['chocochips', 'Chocochips', 'ad trackers deleted', 'ad tracker deleted'],
    ['butter', 'Butter', 'analytics trackers deleted', 'analytics tracker deleted'],
    ['eggs', 'Eggs', 'pop-ups hidden', 'pop-up hidden'],
    ['salt', 'Salt', 'unknown cookies left alone', 'unknown cookie left alone'],
  ];
  const shown = $derived(counts[view]);
  const max = $derived(Math.max(...Object.values(shown)) || 1);
  const ratio = (n: number) => (n ? Math.log1p(n) / Math.log1p(max) : 0); // log scale, so 2 and 2,410 both show
  const num = (n: number) => n.toLocaleString('en');
</script>

<section class="ing">
  <div class="head" in:fly|global={{ x: 320, duration: 450 * T }} out:fly|global={{ x: 320, duration: 300 * T }}>
    <button class="back display" bind:this={back} data-help="Go back to your cookie." onclick={onback}><span aria-hidden="true">←</span> My cookie</button>
    <!-- fix F12: two toggle buttons, not tabs (no tab panel and no arrow-key pattern to keep) -->
    <div class="tabs" role="group" aria-label="Period" data-help="Counts for this site, or for all time.">
      <button aria-pressed={view === 'site'} disabled={!site} onclick={() => (view = 'site')}>This site</button>
      <button aria-pressed={view === 'all'} onclick={() => (view = 'all')}>All time</button>
    </div>
  </div>
  <h2 in:fly|global={{ x: 320, duration: 450 * T, delay: 60 * T }} out:fade|global={{ duration: 150 * T }}>Ingredients</h2>
  <div class="grid" data-help="Each package is one count. Point at a package, or move the focus to it, to see its number.">
    {#each ITEMS as [key, name, many, one], i (key)}
      {@const what = shown[key] === 1 ? one : many}
      <div class="cell" in:fly|global={{ x: 340, duration: 500 * T, delay: (180 + i * 90) * T }} out:fly|global={{ x: 340, duration: 300 * T }}>
        <button class="pkg" aria-label="{name}: {num(shown[key])} {what}" onmouseenter={() => (tip = key)} onmouseleave={() => (tip = undefined)} onfocus={() => (tip = key)} onblur={() => (tip = undefined)}>
          <Package kind={key} ratio={ratio(shown[key])} />
          <span class="display">{name}</span>
        </button>
        {#if tip === key}
          <div class="tip" class:below={i < 3} role="tooltip"><b>{num(shown[key])}</b> {what}<br /><small>{view === 'site' ? 'on this site' : 'all time'}</small></div>
        {/if}
      </div>
    {/each}
  </div>
</section>

<style>
  .ing { position: absolute; inset: 0; padding: 10px 14px; overflow-y: auto; }
  .head { display: flex; justify-content: space-between; align-items: center; }
  .back { border: 0; background: none; padding: 4px 0; font-size: 16px; }
  h2 { margin: 6px 0 4px; font-size: 22px; }
  .tabs { display: inline-flex; background: var(--tint); border-radius: 999px; padding: 2px; }
  .tabs button { border: 0; background: none; padding: 3px 10px; border-radius: 999px; font-size: 12px; }
  .tabs button[aria-pressed='true'] { background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
  .tabs button:disabled { color: var(--muted); cursor: default; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 4px; }
  .cell { position: relative; }
  .pkg { width: 100%; border: 0; background: none; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 14px; padding: 4px 2px; border-radius: 12px; }
  .pkg:hover { background: var(--tint); }
  .tip { position: absolute; z-index: 5; left: 50%; bottom: 100%; transform: translateX(-50%); width: 150px; background: var(--ink); color: #fff; border-radius: 10px; padding: 6px 8px; font-size: 12px; text-align: center; box-shadow: 0 6px 14px rgba(0, 0, 0, 0.25); }
  .tip.below { bottom: auto; top: 100%; } /* fix F14: the top row's tip opens below, clear of the Period buttons */
  .tip small { color: #f3d9c8; }
</style>
