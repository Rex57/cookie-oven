<script lang="ts">
  import { untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { T } from '../ui/motion.ts';
  import { trap } from '../ui/trap.ts';

  // The "?" coach marks (prototype Help): a ring, a number and a note for each visible control with data-help.
  let { root, onclose }: { root: HTMLElement; onclose: () => void } = $props();
  const host = untrack(() => root); // the marks are placed once, when the help opens
  const NW = 160;
  const est = (t: string) => Math.ceil(t.length / 24) * 15 + 12; // note height guess, to keep notes apart
  const box = host.getBoundingClientRect(), BW = host.clientWidth, BH = host.clientHeight;
  const placed: { left: number; top: number; h: number }[] = [];
  const marks = [...host.querySelectorAll<HTMLElement>('[data-help]')]
    .filter((el) => el.getClientRects().length)
    .map((el, i) => {
      const r = el.getBoundingClientRect(), x = r.left - box.left, y = r.top - box.top, w = r.width, h = r.height;
      const text = el.dataset.help!, pos = el.dataset.helpPos ?? 'below', nh = est(text);
      const left = Math.min(Math.max(x + w / 2 - NW / 2, 8), BW - NW - 8);
      let top = pos === 'above' ? y - 10 - nh : y + h + 10;
      for (let k = 0; k < 6; k++) {
        const hit = placed.find((p) => left < p.left + NW && p.left < left + NW && top < p.top + p.h + 4 && p.top < top + nh + 4);
        if (!hit) break;
        top = pos === 'above' ? hit.top - nh - 6 : hit.top + hit.h + 6;
      }
      placed.push({ left, top, h: nh });
      return { n: i + 1, text, x, y, w, h, left, top };
    });
  let closeBtn = $state<HTMLButtonElement>();
  $effect(() => closeBtn?.focus());
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div class="help" role="dialog" aria-modal="true" aria-label="What each control does" tabindex="-1" use:trap onclick={onclose} transition:fade={{ duration: 180 * T }}>
  <svg class="dim" width={BW} height={BH} aria-hidden="true">
    <defs><mask id="holes"><rect width={BW} height={BH} fill="#fff" />{#each marks as m (m.n)}<rect x={m.x - 4} y={m.y - 4} width={m.w + 8} height={m.h + 8} rx="12" fill="#000" />{/each}</mask></defs>
    <rect width={BW} height={BH} fill="rgba(25,3,0,.62)" mask="url(#holes)" />
    {#each marks as m (m.n)}<rect class="ring" x={m.x - 4} y={m.y - 4} width={m.w + 8} height={m.h + 8} rx="12" />{/each}
  </svg>
  {#each marks as m (m.n)}<span class="badge" style:left="{Math.max(m.x - 10, 2)}px" style:top="{Math.max(m.y - 10, 2)}px" aria-hidden="true">{m.n}</span>{/each}
  <ol>
    {#each marks as m (m.n)}<li class="note" style:left="{m.left}px" style:top="{m.top}px"><b aria-hidden="true">{m.n}</b> {m.text}</li>{/each}
  </ol>
  <button class="close" bind:this={closeBtn} onclick={onclose}>Got it</button>
</div>

<style>
  .help { position: absolute; inset: 0; z-index: 20; outline: none; }
  .dim { position: absolute; inset: 0; }
  .ring { fill: none; stroke: var(--accent); stroke-width: 2; }
  .badge { position: absolute; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); color: #fff; font: 700 11px/20px var(--sans); text-align: center; }
  ol { margin: 0; padding: 0; list-style: none; }
  .note { position: absolute; width: 160px; background: #fff; color: var(--ink); border-radius: 10px; padding: 6px 8px; font-size: 12px; line-height: 15px; box-shadow: 0 6px 16px rgba(25, 3, 0, 0.25); }
  .note b { color: var(--accent); margin-right: 2px; }
  .close { position: absolute; top: 9px; right: 10px; border: 0; border-radius: 999px; background: var(--accent); color: #fff; padding: 5px 14px; font-weight: 700; }
</style>
