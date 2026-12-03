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
      const [x, y, w, h] = [r.left - box.left, r.top - box.top, r.width, r.height];
      // the badge sits at the control's top-left corner; data-help-badge="end" puts it after the control (F7: the site
      // name's text starts at its box edge, so a corner badge would cover it)
      return { n: i + 1, text: el.dataset.help!, x, y, w, h, end: false, badge: { left: Math.max(x - 10, 2), top: Math.max(y - 10, 2) }, wantsEnd: el.dataset.helpBadge === 'end' };
    });
  // F8: the end place is taken only when the badge (20 px, 6 px off the control) ends before the next marked control on its row
  for (const m of rects) {
    if (!m.wantsEnd) continue;
    m.badge.top = Math.max(m.y - 20, 2); // the corner place, above the name so it covers no text
    const left = m.x + m.w + 6;
    if (rects.some((o) => o !== m && o.x + o.w > m.x + m.w && o.y < m.y + m.h && m.y < o.y + o.h && o.x < left + 20 + 6) || left + 20 > BW - 2) continue;
    m.end = true;
    m.badge = { left, top: m.y + m.h / 2 - 10 };
  }
  const dist2 = (x: number, y: number, m: (typeof rects)[number]) => Math.max(m.x - x, 0, x - m.x - m.w) ** 2 + Math.max(m.y - y, 0, y - m.y - m.h) ** 2;
  // fix F6: every marked control (with its ring), "Got it" and each placed note are taken; a note never covers them.
  // N3: a good spot is free and its centre is nearer to the note's own control than to any other; a note takes the good
  // spot nearest its control (the widest note on a tie). The notes with the fewest good spots are placed first.
  function spots(i: number, height: (w: number) => number, taken: Rect[], k: number, strict = true) {
    const m = rects[i], out: { r: Rect; score: number }[] = [];
    for (const w of WIDTHS) {
      const nh = height(w);
      for (let top = 8; top <= BH - nh - 8; top += 2 * k) {
        for (let left = 8; left <= BW - w - 8; left += 4 * k) {
          // plain loops and no allocation until a spot passes: this runs about 75,000 times a note
          let free = true;
          for (const t of taken) if (left < t.left + t.w && t.left < left + w && top < t.top + t.h && t.top < top + nh) { free = false; break; }
          if (!free) continue;
          const [cx, cy] = [left + w / 2, top + nh / 2];
          const own = dist2(cx, cy, m);
          if (strict) for (let j = 0; j < rects.length; j++) if (j !== i && dist2(cx, cy, rects[j]) <= own) free = false;
          if (free) out.push({ r: { left, top, w, h: nh }, score: Math.sqrt(own) + (172 - w) / 8 });
        }
      }
    }
    return out;
  }
  // k widens the grid: the first frame, which the measured pass replaces at once, needs only a rough place
  function place(height: (i: number, w: number) => number, k = 1) {
    const fixed: Rect[] = [...rects.map((m) => ({ left: m.x - 6, top: m.y - 6, w: m.w + 12, h: m.h + 12 })), ...rects.filter((m) => m.end).map((m) => ({ ...m.badge, w: 20, h: 20 })), { left: BW - 160, top: 4, w: 156, h: 36 }]; // "Privacy" and "Got it"
    // the spots of each note, best first, found once: its good spots, or with none (a long site name can crowd its
    // neighbours) its nearest free spots; loose: the nearest free spots of every note
    const lists = (loose = false) =>
      rects.map((_, i) => {
        const h = (w: number) => height(i, w);
        const s = loose ? [] : spots(i, h, fixed, k);
        return (s.length ? s : spots(i, h, fixed, k, false)).sort((a, b) => a.score - b.score);
      });
    let found = search(lists());
    // a crowded popup (a wide system font, such as DejaVu Sans on Linux) can have no full layout of good spots: then the
    // search runs again over every free spot, so no note covers a control or another note
    if (found.best.length < rects.length) {
      const loose = search(lists(true));
      if (loose.best.length > found.best.length) found = loose;
    }
    const out: Rect[] = [];
    found.order.forEach((i, n) => (out[i] = found.best[n] ?? { left: 8, top: 8, w: WIDTHS[0], h: height(i, WIDTHS[0]) }));
    return rects.map((m, i) => ({ ...m, left: out[i].left, top: out[i].top, nw: out[i].w }));
  }
  // The notes with the fewest spots are placed first. Depth-first: each note tries its best few free spots in turn, so
  // one note's pick never leaves another with none; when no full layout is found within the budget, the deepest partial
  // one wins and the rest sit at the corner.
  function search(good: { r: Rect; score: number }[][]) {
    const order = good.map((_, i) => i).sort((a, b) => good[a].length - good[b].length);
    let best: Rect[] = [], budget = 20_000;
    const placed: Rect[] = [];
    const dfs = (k: number): boolean => {
      if (placed.length > best.length) best = [...placed];
      if (k === order.length) return true;
      let tried = 0;
      for (const s of good[order[k]]) {
        if (tried >= 12 || budget <= 0) break;
        if (placed.some((t) => hit(s.r, t))) continue;
        tried++;
        budget--;
        placed.push(s.r);
        if (dfs(k + 1)) return true;
        placed.pop();
      }
      return false;
    };
    dfs(0);
    return { order, best };
  }
  let notes = $state<HTMLElement[]>([]);
  let marks = $state(place((i, w) => est(rects[i].text, w), 4));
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
<div class="help" role="dialog" aria-modal="true" aria-label={chrome.i18n.getMessage('helpDialog')} tabindex="-1" use:trap onclick={onclose} transition:fade={{ duration: 180 * T }}>
  <svg class="dim" width={BW} height={BH} aria-hidden="true">
    <defs><mask id="holes"><rect width={BW} height={BH} fill="#fff" />{#each marks as m (m.n)}<rect x={m.x - 4} y={m.y - 4} width={m.w + 8} height={m.h + 8} rx="12" fill="#000" />{/each}</mask></defs>
    <rect width={BW} height={BH} fill="rgba(25,3,0,.62)" mask="url(#holes)" />
    {#each marks as m (m.n)}<rect class="ring" x={m.x - 4} y={m.y - 4} width={m.w + 8} height={m.h + 8} rx="12" />{/each}
  </svg>
  {#each marks as m (m.n)}<span class="badge" style:left="{m.badge.left}px" style:top="{m.badge.top}px" aria-hidden="true">{m.n}</span>{/each}
  <ol>
    {#each marks as m (m.n)}<li class="note" bind:this={notes[m.n - 1]} style:left="{m.left}px" style:top="{m.top}px" style:width="{m.nw}px"><b aria-hidden="true">{m.n}</b> {m.text}</li>{/each}
  </ol>
  <a class="privacy" href="privacy.html" target="_blank">{chrome.i18n.getMessage('privacy')}</a>
  <button class="close" bind:this={closeBtn} onclick={onclose}>{chrome.i18n.getMessage('gotIt')}</button>
</div>

<style>
  .help { position: absolute; inset: 0; z-index: 20; outline: none; }
  .dim { position: absolute; inset: 0; }
  .ring { fill: none; stroke: var(--accent); stroke-width: 2; }
  .badge { position: absolute; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); color: #fff; font: 700 11px/20px var(--sans); text-align: center; }
  ol { margin: 0; padding: 0; list-style: none; }
  .note { position: absolute; box-sizing: border-box; background: #fff; color: var(--ink); border-radius: 10px; padding: 5px 8px; font-size: 11px; line-height: 14px; box-shadow: 0 6px 16px rgba(25, 3, 0, 0.25); }
  .note b { color: var(--accent); margin-right: 2px; }
  .privacy { position: absolute; top: 13px; right: 96px; color: #fff; font-size: 12px; }
  .close { position: absolute; top: 9px; right: 10px; border: 0; border-radius: 999px; background: var(--accent); color: #fff; padding: 5px 14px; font-weight: 700; }
</style>
