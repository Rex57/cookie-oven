<script lang="ts">
  import { untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { T } from '../ui/motion.ts';
  import { trap } from '../ui/trap.ts';

  // The "?" coach marks (prototype Help): a ring, a number and a note for each visible control with data-help.
  let { root, onclose }: { root: HTMLElement; onclose: () => void } = $props();
  const host = untrack(() => root); // the marks are placed once, when the help opens
  const NW = 172; // two notes fit side by side
  const est = (t: string) => Math.ceil(t.length / 22) * 15 + 14; // a note's height before it is measured
  const box = host.getBoundingClientRect(), BW = host.clientWidth, BH = host.clientHeight;
  type Rect = { left: number; top: number; w: number; h: number };
  const hit = (a: Rect, b: Rect) => a.left < b.left + b.w && b.left < a.left + a.w && a.top < b.top + b.h && b.top < a.top + a.h;
  const rects = [...host.querySelectorAll<HTMLElement>('[data-help]')]
    .filter((el) => el.getClientRects().length)
    .map((el, i) => {
      const r = el.getBoundingClientRect();
      return { n: i + 1, text: el.dataset.help!, above: el.dataset.helpPos === 'above', x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
    });
  // fix F6: every marked control (with its ring), "Got it" and each placed note are taken; a note goes to the free place
  // nearest its control, in the left or the right column first, so two notes fit side by side.
  function place(heights: number[]) {
    const taken: Rect[] = [...rects.map((m) => ({ left: m.x - 6, top: m.y - 6, w: m.w + 12, h: m.h + 12 })), { left: BW - 90, top: 4, w: 86, h: 36 }];
    return rects.map((m, i) => {
      const nh = heights[i];
      const want = m.above ? m.y - 10 - nh : m.y + m.h + 10;
      const center = Math.min(Math.max(m.x + m.w / 2 - NW / 2, 8), BW - NW - 8);
      const columns = [8, BW - NW - 8].sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
      const lefts = [...columns, center, ...Array.from({ length: Math.floor((BW - NW - 16) / 4) + 1 }, (_, k) => 8 + k * 4)];
      let spot: Rect = { left: center, top: Math.min(Math.max(want, 8), BH - nh - 8), w: NW, h: nh };
      search: for (let d = 0; d < BH; d += 4) {
        for (const top of [want + (m.above ? -d : d), want + (m.above ? d : -d)]) {
          if (top < 8 || top > BH - nh - 8) continue;
          for (const left of lefts) {
            const r = { left, top, w: NW, h: nh };
            if (!taken.some((t) => hit(r, t))) {
              spot = r;
              break search;
            }
          }
        }
      }
      taken.push(spot);
      return { ...m, left: spot.left, top: spot.top };
    });
  }
  let notes = $state<HTMLElement[]>([]);
  let marks = $state(place(rects.map((m) => est(m.text))));
  // Placed again once, with the notes' real heights.
  $effect(() => {
    marks = place(untrack(() => notes.map((el) => el.offsetHeight)));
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
    {#each marks as m (m.n)}<li class="note" bind:this={notes[m.n - 1]} style:left="{m.left}px" style:top="{m.top}px"><b aria-hidden="true">{m.n}</b> {m.text}</li>{/each}
  </ol>
  <button class="close" bind:this={closeBtn} onclick={onclose}>Got it</button>
</div>

<style>
  .help { position: absolute; inset: 0; z-index: 20; outline: none; }
  .dim { position: absolute; inset: 0; }
  .ring { fill: none; stroke: var(--accent); stroke-width: 2; }
  .badge { position: absolute; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); color: #fff; font: 700 11px/20px var(--sans); text-align: center; }
  ol { margin: 0; padding: 0; list-style: none; }
  .note { position: absolute; width: 172px; background: #fff; color: var(--ink); border-radius: 10px; padding: 5px 8px; font-size: 11px; line-height: 14px; box-shadow: 0 6px 16px rgba(25, 3, 0, 0.25); }
  .note b { color: var(--accent); margin-right: 2px; }
  .close { position: absolute; top: 9px; right: 10px; border: 0; border-radius: 999px; background: var(--accent); color: #fff; padding: 5px 14px; font-weight: 700; }
</style>
