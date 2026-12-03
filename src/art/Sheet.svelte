<script lang="ts">
  // The art sheet for the owner (D3): every piece at real size and at 4x. scripts/art-sheet.ts renders it; it does not ship.
  import type { Preset } from '../presets.ts';
  import Cards from '../ui/Cards.svelte';
  import Cookie from './Cookie.svelte';
  import Oven from './Oven.svelte';
  import Package from './Package.svelte';
  import Phone from './Phone.svelte';

  const p = (kind: Preset['kind'], analytics = true, marketing = false): Preset => ({ kind, analytics, marketing });
  const COOKIES: [string, Preset][] = [['Plain, 0 chips', p('plain')], ['Ordinary, 5', p('ordinary')], ['Custom, Marketing only, 9', p('custom', false, true)], ['Extra Chocochip, 14', p('extra')]];
  const SEEDS = [3, 101, 2024, 77777, 123456789];
  const KINDS = ['flour', 'sugar', 'chocochips', 'butter', 'eggs', 'salt'] as const;
  const FILLS = [0, 0.25, 0.6, 1];
  let card = $state(p('ordinary'));
</script>

{#snippet icons()}{#each [16, 32, 48, 128] as s (s)}<figure><img src="icons/icon-{s}.png" width={s} height={s} alt="" /><figcaption>{s} px PNG</figcaption></figure>{/each}{/snippet}
{#snippet cookies()}{#each COOKIES as [name, preset] (name)}<figure><Cookie seed={3} {preset} size={200} label={name} /><figcaption>{name} (first cookie, 200 px)</figcaption></figure>{/each}{/snippet}
{#snippet seeds()}{#each SEEDS as seed (seed)}<figure><Cookie {seed} preset={p('extra')} size={110} label="seed {seed}" /><figcaption>seed {seed}, card size</figcaption></figure>{/each}<figure><Cookie seed={2024} preset={p('ordinary')} size={84} label="tray" /><figcaption>tray size</figcaption></figure>{/snippet}
{#snippet ovens()}
  <figure><Oven preset={p('ordinary')} seed={2024} /><figcaption>baking (door shut)</figcaption></figure>
  <figure><Oven open preset={p('ordinary')} seed={2024} /><figcaption>door open</figcaption></figure>
  <figure class="tall"><Oven open trayOut preset={p('ordinary')} seed={2024} /><figcaption>tray out</figcaption></figure>
{/snippet}
{#snippet phone()}<figure><Phone label="Order a cookie"><b class="display">Order</b><Cards bind:preset={card} /></Phone><figcaption>the order phone</figcaption></figure>{/snippet}
{#snippet packages()}{#each KINDS as kind (kind)}<figure>{#each FILLS as ratio (ratio)}<Package {kind} {ratio} />{/each}<figcaption>{kind}: 0, 25, 60, 100 %</figcaption></figure>{/each}{/snippet}

<h1>Cookie Oven art sheet</h1>
<p>Run 4. Each piece at real size, then at 4x. Palette: warm white #FFF8F2, black #190300, burnt orange #FB5E0D.</p>

<h2>Toolbar icon</h2>
<section>{@render icons()}</section>
<section class="x4 pixel">{@render icons()}</section>

<h2>Cookie</h2>
<section>{@render cookies()}</section>
<section>{@render seeds()}</section>
<section class="x4">{@render cookies()}</section>
<section class="x4">{@render seeds()}</section>

<h2>Oven</h2>
<section>{@render ovens()}</section>
<section class="x4">{@render ovens()}</section>

<h2>Phone</h2>
<section>{@render phone()}</section>
<section class="x4">{@render phone()}</section>

<h2>Ingredients</h2>
<section class="pkgs">{@render packages()}</section>
<section class="x4">{@render packages()}</section>

<style>
  :global(html) { background: var(--cream); }
  :global(body) { padding: 24px; width: max-content; }
  h1 { margin: 0; font-size: 32px; }
  h2 { margin: 28px 0 8px; font-size: 24px; border-top: 1px solid var(--line); padding-top: 12px; }
  section { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-end; margin-bottom: 16px; max-width: 1200px; }
  section.x4 { zoom: 4; gap: 12px; max-width: 1200px; }
  section.x4 figcaption { display: none; }
  .pixel img { image-rendering: pixelated; }
  figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; }
  figure.tall { padding-bottom: 100px; }
  .pkgs figure { flex-direction: row; align-items: flex-end; flex-wrap: wrap; width: 380px; }
  figcaption { font-size: 12px; color: var(--muted); }
</style>
