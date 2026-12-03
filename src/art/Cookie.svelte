<script lang="ts">
  import { draw, fade } from 'svelte/transition';
  import { bake, makeCrack, type Crack } from '../bake.ts';
  import type { Preset } from '../presets.ts';
  import { T } from '../ui/motion.ts';

  // The cookie, drawn from the bake seed; its chips show the preset. spin: it turns slowly. cracked (the pause): it stops,
  // cracks along a new random line, drops crumbs and parts in two pieces that stay apart; uncracked, they join and it turns on.
  let { seed, preset, size = 200, label, spin = false, cracked = false }: { seed?: number; preset: Preset; size?: number; label: string; spin?: boolean; cracked?: boolean } = $props();
  const uid = $props.id();
  const c = $derived(bake(seed, preset));
  const SPLIT = 560; // ms: the crack draws first, then the pieces move apart
  let body = $state<SVGSVGElement>();
  let crack = $state<Crack>();
  let angle = $state(0);
  let joined = $state(true);
  let moving = $state(false); // a crack made after the popup opened moves; one there at the start (a paused site) is apart at once
  let started = false;

  $effect(() => {
    if (!cracked) {
      crack = undefined;
      const t = setTimeout(() => (joined = true), 300 * T); // the moment the pieces' join ends
      return () => clearTimeout(t);
    }
    // The angle where the turn stopped, so the crack, the pieces and the crumbs use screen directions.
    const m = new DOMMatrix(getComputedStyle(body!.querySelector('.body')!).transform);
    angle = (Math.atan2(m.b, m.a) * 180) / Math.PI;
    joined = false;
    moving = started && T > 0;
    crack = makeCrack(Math.random);
  });
  $effect(() => {
    started = true;
  });
  // On resume the pieces slide back together.
  const join = () => ({ duration: 300 * T, css: (t: number) => `transform: translate(calc(var(--tx) * ${t}), calc(var(--ty) * ${t})) rotate(calc(var(--rot) * ${t}))` });
  const px = (v: number) => ((v * size) / 100).toFixed(1) + 'px';
</script>

{#snippet defs()}
  <radialGradient id="dough-{uid}" cx="44%" cy="40%" r="62%">
    <stop offset="0" stop-color={c.dough} />
    <stop offset="0.7" stop-color={c.dough} />
    <stop offset="1" stop-color={c.crust} />
  </radialGradient>
  <radialGradient id="chip-{uid}" cx="35%" cy="30%" r="80%">
    <stop offset="0" stop-color="#6e3b1c" />
    <stop offset="1" stop-color="#2b1105" />
  </radialGradient>
{/snippet}
{#snippet dough()}
  <path d={c.d} fill="url(#dough-{uid})" stroke={c.edge} stroke-width="2" />
  {#each c.cracks as d, i (i)}<path {d} fill="none" stroke={c.edge} stroke-width="0.9" stroke-linecap="round" opacity="0.35" />{/each}
  {#each c.dots as d, i (i)}<circle cx={d.x} cy={d.y} r={d.r} fill={c.edge} opacity="0.35" />{/each}
  {#each c.chips as chip, i (i)}
    <path d={chip.d} fill="url(#chip-{uid})" />
    <circle cx={chip.x - chip.s * 0.3} cy={chip.y - chip.s * 0.32} r={chip.s * 0.26} fill="#fff" opacity="0.2" />
  {/each}
{/snippet}

<div class="cookie" style:width="{size}px" style:height="{size}px" role="img" aria-label={cracked ? `${label}, broken in two: Cookie Oven is paused on this site` : label}>
  <svg class="shadow" viewBox="-4 -4 108 108" aria-hidden="true"><ellipse cx="51" cy="98" rx="36" ry="3.5" fill="#190300" opacity="0.12" /></svg>
  <svg bind:this={body} viewBox="-4 -4 108 108" aria-hidden="true" style:visibility={crack || !joined ? 'hidden' : null}>
    <defs>{@render defs()}</defs>
    <g class="body" class:spin={spin && T > 0} class:frozen={cracked}>{@render dough()}</g>
  </svg>
  {#if crack}
    {#each crack.halves as h, i (i)}
      <svg class="half" class:moving viewBox="-4 -4 108 108" aria-hidden="true" out:join|global style="--tx:{px(h.dx)};--ty:{px(h.dy)};--rot:{h.rot}deg;animation-delay:{SPLIT * T}ms">
        <defs>
          {@render defs()}
          <clipPath id="h{i}{uid}"><polygon points={h.poly} /></clipPath>
          <clipPath id="o{i}{uid}"><path d={c.d} transform="rotate({angle} 50 50)" /></clipPath>
          <mask id="m{i}{uid}"><rect x="-30" y="-30" width="160" height="160" fill="#fff" /><polygon points={crack.notch} fill="#000" /></mask>
        </defs>
        <g clip-path="url(#h{i}{uid})"><g mask="url(#m{i}{uid})">
          <g transform="rotate({angle} 50 50)">{@render dough()}</g>
          <g clip-path="url(#o{i}{uid})">
            <path class="edge" d={crack.main} stroke={c.edge} />
            <path class="rim" d={crack.rim} />
            {#each crack.branches as b, j (j)}<path class="gap thin" d={b} />{/each}
          </g>
        </g></g>
      </svg>
    {/each}
    {#if moving}
      <svg class="crack" viewBox="-4 -4 108 108" aria-hidden="true" out:fade|global={{ duration: 200 * T }}>
        <defs><clipPath id="c{uid}"><path d={c.d} transform="rotate({angle} 50 50)" /></clipPath></defs>
        <g clip-path="url(#c{uid})"><g class="line" style="animation-delay:{(SPLIT + 30) * T}ms">
          <path class="gap" d={crack.main} in:draw|global={{ duration: 420 * T, delay: 80 * T }} />
        </g></g>
        {#each crack.crumbs as cr, i (i)}
          <g class="crumb" style="--dx:{cr.dx}px;--dy:{cr.dy}px;--r:{cr.r}deg;animation-delay:{cr.delay}ms">
            <polygon points={cr.pts} fill={c.dough} stroke={c.edge} stroke-width="0.5" />
            {#if cr.chip}<circle cx={cr.x} cy={cr.y} r={cr.chip} fill="#2b1105" />{/if}
          </g>
        {/each}
      </svg>
    {/if}
  {/if}
</div>

<style>
  .cookie { position: relative; flex: none; }
  .cookie svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .body { transform-box: view-box; transform-origin: 50px 50px; }
  .spin { animation: spin 30s linear infinite; }
  .frozen { animation-play-state: paused; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .half { transform: translate(var(--tx), var(--ty)) rotate(var(--rot)); }
  .half.moving { animation: split 480ms cubic-bezier(0.3, 1.45, 0.55, 1) both; }
  @keyframes split { from { transform: none; } to { transform: translate(var(--tx), var(--ty)) rotate(var(--rot)); } }
  .crack { pointer-events: none; }
  .line { animation: gone 180ms forwards; }
  @keyframes gone { to { opacity: 0; } }
  .gap { fill: none; stroke: #3d2210; stroke-width: 1.5; stroke-linecap: round; }
  .gap.thin { stroke-width: 0.9; }
  .edge { fill: none; stroke-width: 2.4; }
  .rim { fill: none; stroke: #7a4a22; stroke-width: 1; }
  .crumb { transform-box: fill-box; transform-origin: center; opacity: 0; animation: fall 1s cubic-bezier(0.45, 0, 0.9, 0.6) forwards; }
  @keyframes fall {
    0% { opacity: 1; transform: translate(0, 0) rotate(0); }
    18% { opacity: 1; transform: translate(calc(var(--dx) * 0.3), -4px) rotate(calc(var(--r) * 0.2)); }
    75% { opacity: 1; }
    100% { opacity: 0; transform: translate(var(--dx), var(--dy)) rotate(var(--r)); }
  }
</style>
