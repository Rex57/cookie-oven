<script lang="ts">
  import { untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { T } from '../ui/motion.ts';
  import { trap } from '../ui/trap.ts';

  // The "?" coach marks (prototype Help): a ring, a number and a note for each visible control with data-help.
  let { root, onclose }: { root: HTMLElement; onclose: () => void } = $props();
  const host = untrack(() => root); // the marks are placed once, when the help opens
  const WIDTHS = [172, 144, 118, 100]; // a note narrows to fit a small gap beside its control
  // a note's height before it is measured (the first frame only): 11 px text, 14 px lines, about 6 px a letter
  const est = (t: string, w: number) => Math.ceil((t.length * 6) / (w - 16)) * 14 + 10;
  const box = host.getBoundingClientRect(), BW = host.clientWidth, BH = host.clientHeight;
  type Rect = { left: number; top: number; w: number; h: number };
  const hit = (a: Rect, b: Rect) => a.left < b.left + b.w && b.left < a.left + a.w && a.top < b.top + b.h && b.top < a.top + a.h;
  const rects = [...host.querySelectorAll<HTMLElement>('[data-help]')]
    .filter((el) => el.getClientRects().length)
    .map((el, i) => {
      const r = el.getBoundingClientRect();
      return { n: i + 1, text: el.dataset.help!, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
    });
  const dist = (x: number, y: number, m: (typeof rects)[number]) => Math.hypot(Math.max(m.x - x, 0, x - m.x - m.w), Math.max(m.y - y, 0, y - m.y - m.h));
  // fix F6: every marked control (with its ring), "Got it" and each placed note are taken; a note never covers them.
  // N3: a good spot is free and its centre is nearer to the note's own control than to any other; a note takes the good
  // spot nearest its control (the widest note on a tie). The notes with the fewest good spots are placed first.
  function spots(i: number, height: (w: number) => number, taken: Rect[]) {
    const m = rects[i], out: { r: Rect; score: number }[] = [];
    for (const w of WIDTHS) {
      const nh = height(w);
      for (let top = 8; top <= BH - nh - 8; top += 2) {
        for (let left = 8; left <= BW - w - 8; left += 4) {
          const r = { left, top, w, h: nh };
          if (taken.some((t) => hit(r, t))) continue;
          const [cx, cy] = [left + w / 2, top + nh / 2];
          const own = dist(cx, cy, m);
          out.push({ r, score: own + (172 - w) / 8 + (rects.some((o, j) => j !== i && dist(cx, cy, o) <= own) ? 10_000 : 0) });
        }
      }
    }
    return out;
  }
  function place(height: (i: number, w: number) => number) {
    const fixed: Rect[] = [...rects.map((m) => ({ left: m.x - 6, top: m.y - 6, w: m.w + 12, h: m.h + 12 })), { left: BW - 90, top: 4, w: 86, h: 36 }];
    const good = rects.map((_, i) => spots(i, (w) => height(i, w), fixed).filter((s) => s.score < 10_000).length);
    let order = rects.map((_, i) => i).sort((a, b) => good[a] - good[b]);
    // a note left with no good spot goes first in the next try; the try with the fewest such notes wins
    let keep: { placed: Rect[]; bad: number } | undefined;
    for (let tries = 0; tries <= rects.length; tries++) {
      const taken = [...fixed];
      const bad: number[] = [];
      const placed: Rect[] = [];
      for (const i of order) {
        const best = spots(i, (w) => height(i, w), taken).sort((a, b) => a.score - b.score)[0];
        if (!best || best.score >= 10_000) bad.push(i);
        placed[i] = best?.r ?? { left: 8, top: 8, w: WIDTHS[0], h: height(i, WIDTHS[0]) };
        taken.push(placed[i]);
      }
      if (!keep || bad.length < keep.bad) keep = { placed, bad: bad.length };
      const next = bad.find((i) => order.indexOf(i) > 0);
      if (next === undefined) break;
      order = [next, ...order.filter((i) => i !== next)];
    }
    const placed = keep!.placed;
    return rects.map((m, i) => ({ ...m, left: placed[i].left, top: placed[i].top, nw: placed[i].w }));
  }
  let notes = $state<HTMLElement[]>([]);
  let marks = $state(place((i, w) => est(rects[i].text, w)));
  // Placed again once, with each note's height measured at each width.
  $effect(() => {
    const hs = untrack(() =>
      notes.map((el) => {
        const was = el.style.width;
        const at = Object.fromEntries(WIDTHS.map((w) => ((el.style.width = `${w}px`), [w, el.offsetHeight])));
        el.style.width = was;
        return at;
      }),
    );
    marks = place((i, w) => hs[i][w]);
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
    {#each marks as m (m.n)}<li class="note" bind:this={notes[m.n - 1]} style:left="{m.left}px" style:top="{m.top}px" style:width="{m.nw}px"><b aria-hidden="true">{m.n}</b> {m.text}</li>{/each}
  </ol>
  <button class="close" bind:this={closeBtn} onclick={onclose}>Got it</button>
</div>

<style>
  .help { position: absolute; inset: 0; z-index: 20; outline: none; }
  .dim { position: absolute; inset: 0; }
  .ring { fill: none; stroke: var(--accent); stroke-width: 2; }
  .badge { position: absolute; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); color: #fff; font: 700 11px/20px var(--sans); text-align: center; }
  ol { margin: 0; padding: 0; list-style: none; }
  .note { position: absolute; box-sizing: border-box; background: #fff; color: var(--ink); border-radius: 10px; padding: 5px 8px; font-size: 11px; line-height: 14px; box-shadow: 0 6px 16px rgba(25, 3, 0, 0.25); }
  .note b { color: var(--accent); margin-right: 2px; }
  .close { position: absolute; top: 9px; right: 10px; border: 0; border-radius: 999px; background: var(--accent); color: #fff; padding: 5px 14px; font-weight: 700; }
</style>
