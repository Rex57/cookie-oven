<script lang="ts">
  import { bake } from '../bake.ts';
  import type { Preset } from '../presets.ts';

  // The cookie, drawn from the bake seed; its chips show the preset.
  let { seed, preset, size = 200, label }: { seed?: number; preset: Preset; size?: number; label: string } = $props();
  const uid = $props.id();
  const c = $derived(bake(seed, preset));
</script>

<svg class="cookie" width={size} height={size} viewBox="-4 -4 108 108" role="img" aria-label={label}>
  <defs>
    <radialGradient id="dough-{uid}" cx="44%" cy="40%" r="62%">
      <stop offset="0" stop-color={c.dough} />
      <stop offset="0.7" stop-color={c.dough} />
      <stop offset="1" stop-color={c.crust} />
    </radialGradient>
    <radialGradient id="chip-{uid}" cx="35%" cy="30%" r="80%">
      <stop offset="0" stop-color="#6e3b1c" />
      <stop offset="1" stop-color="#2b1105" />
    </radialGradient>
  </defs>
  <ellipse cx="51" cy="98" rx="36" ry="3.5" fill="#190300" opacity="0.12" />
  <g class="body">
    <path d={c.d} fill="url(#dough-{uid})" stroke={c.edge} stroke-width="2" />
    {#each c.cracks as d, i (i)}<path {d} fill="none" stroke={c.edge} stroke-width="0.9" stroke-linecap="round" opacity="0.35" />{/each}
    {#each c.dots as d, i (i)}<circle cx={d.x} cy={d.y} r={d.r} fill={c.edge} opacity="0.35" />{/each}
    {#each c.chips as chip, i (i)}
      <g class="chip">
        <path d={chip.d} fill="url(#chip-{uid})" />
        <circle cx={chip.x - chip.s * 0.3} cy={chip.y - chip.s * 0.32} r={chip.s * 0.26} fill="#fff" opacity="0.2" />
      </g>
    {/each}
  </g>
</svg>

<style>
  .cookie { overflow: visible; flex: none; }
  .body { transform-box: view-box; transform-origin: 50px 50px; }
</style>
