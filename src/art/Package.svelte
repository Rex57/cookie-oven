<script lang="ts">
  // The six Ingredients packages; ratio (0 to 1) is how full each one is.
  type Kind = 'flour' | 'sugar' | 'chocochips' | 'butter' | 'eggs' | 'salt';
  let { kind, ratio = 0, size = 84 }: { kind: Kind; ratio?: number; size?: number } = $props();
  const uid = $props.id();
  const r = $derived(Math.min(1, Math.max(0, ratio)));
  const level = (bottom: number, height: number) => bottom - height * r; // the top of the content
  const wave = (y: number, x0: number, x1: number) => `M${x0} ${y} q${(x1 - x0) / 4} -3 ${(x1 - x0) / 2} 0 t${(x1 - x0) / 2} 0`;
  const wrapTop = $derived(22 + 42 * r); // A1: the butter wrap's top edge; 64 at full, so the fold stays above the label
  const eggs = $derived(r > 0 ? Math.max(1, Math.round(r * 6)) : 0);
  const EGGS = [[22, 52], [40, 52], [58, 52], [22, 66], [40, 66], [58, 66]]; // back row, then front row
  const CHIPS = Array.from({ length: 21 }, (_, i) => [27 + (i % 7) * 4.4 + (Math.floor(i / 7) % 2) * 2, 80 - Math.floor(i / 7) * 5]);
  const CUBES = Array.from({ length: 20 }, (_, i) => [17 + (i % 4) * 11.5, 76 - Math.floor(i / 4) * 11.5]);
  const ink = '#190300';
</script>

<svg width={size} height={size * 96 / 80} viewBox="0 0 80 96" aria-hidden="true">
  <ellipse cx="40" cy="92" rx="28" ry="3" fill={ink} opacity="0.12" />
  {#if kind === 'flour' || kind === 'sugar'}
    <defs>
      <clipPath id="jar-{uid}"><rect x="12" y="22" width="56" height="66" rx="13" /></clipPath>
      <linearGradient id="lid-{uid}" x1="0" x2="1">
        {#if kind === 'flour'}<stop offset="0" stop-color="#d9a466" /><stop offset="1" stop-color="#a86f36" />{:else}<stop offset="0" stop-color="#e6e9ec" /><stop offset="1" stop-color="#9aa3ad" />{/if}
      </linearGradient>
    </defs>
    <rect x="19" y="7" width="42" height="15" rx="4" fill="url(#lid-{uid})" stroke={ink} stroke-width="1.2" />
    {#if kind === 'flour'}{#each [11, 15] as y}<line x1="22" x2="58" y1={y} y2={y} stroke="#7a4b1e" stroke-width="0.8" opacity="0.5" />{/each}{/if}
    {#if kind === 'sugar'}{#each [24, 30, 36, 42, 48, 54] as x}<line x1={x} x2={x} y1="9" y2="20" stroke="#6b7480" stroke-width="0.8" opacity="0.5" />{/each}{/if}
    <g clip-path="url(#jar-{uid})">
      {#if kind === 'flour'}
        <rect x="12" y={level(88, 62) + 1} width="56" height={62 * r + 1} fill="#f5ead3" />
        {#if r > 0}<path d={wave(level(88, 62) + 1, 12, 68) + ' V88 H12 Z'} fill="#f5ead3" stroke="#d9c49a" stroke-width="1" />{/if}
      {:else}
        {#each CUBES as [x, y], i (i)}
          {#if y + 11 > level(88, 62)}<rect {x} {y} width="10" height="10" rx="1.5" fill="#fff" stroke="#c8d3da" stroke-width="0.8" />{/if}
        {/each}
      {/if}
    </g>
    <rect x="12" y="22" width="56" height="66" rx="13" fill="rgba(200,225,235,0.22)" stroke="#7f9fae" stroke-width="2" />
    <rect x="17" y="30" width="4" height="46" rx="2" fill="#fff" opacity="0.55" />
    <rect x="22" y="42" width="36" height="16" rx="3" fill="#fff8f2" stroke={ink} stroke-width="0.8" />
    <text x="40" y="53.5" class="name">{kind === 'flour' ? chrome.i18n.getMessage('flour') : chrome.i18n.getMessage('sugar')}</text>
  {:else if kind === 'chocochips'}
    <defs><clipPath id="win-{uid}"><rect x="24" y="56" width="32" height="28" rx="6" /></clipPath></defs>
    <path d="M14 22 L66 22 L71 88 L9 88 Z" fill="#c99761" stroke={ink} stroke-width="1.2" />
    <path d="M14 22 L66 22 L64 14 L16 14 Z" fill="#b38150" stroke={ink} stroke-width="1.2" />
    <path d="M16 14 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4" fill="none" stroke={ink} stroke-width="1.2" stroke-linejoin="round" />
    <rect x="14" y="30" width="52" height="16" fill="#fb5e0d" />
    <text x="40" y="41" class="name light" style:font-size="8.5px">{chrome.i18n.getMessage('chocochips')}</text>
    <rect x="24" y="56" width="32" height="28" rx="6" fill="#fff8f2" />
    <g clip-path="url(#win-{uid})">
      {#each CHIPS as [x, y], i (i)}{#if i < Math.round(r * CHIPS.length)}<path d="M{x} {y - 3} C{x + 2.8} {y} {x + 2.4} {y + 2} {x} {y + 2} C{x - 2.4} {y + 2} {x - 2.8} {y} {x} {y - 3} Z" fill="#3a1606" />{/if}{/each}
    </g>
    <rect x="24" y="56" width="32" height="28" rx="6" fill="none" stroke={ink} stroke-width="1" />
  {:else if kind === 'butter'}
    <!-- A1: a butter stick standing in its paper wrap; the more it counts, the more of the stick is out of the wrap -->
    <defs><linearGradient id="butter-{uid}" x1="0" x2="1"><stop offset="0" stop-color="#ffe58a" /><stop offset="1" stop-color="#f2c94c" /></linearGradient></defs>
    <path d="M16 22 L24 14 H64 L56 22 Z" fill="#fff2b3" stroke={ink} stroke-width="1.1" />
    <rect x="16" y="22" width="40" height="66" fill="url(#butter-{uid})" stroke={ink} stroke-width="1.1" />
    <path d="M56 22 L64 14 V80 L56 88 Z" fill="#e8b93a" stroke={ink} stroke-width="1.1" />
    <!-- the wrap: its top edge goes down as the stick comes out; a folded-back paper band marks the edge -->
    <rect x="15" y={wrapTop} width="42" height={89 - wrapTop} fill="#fff8f2" stroke={ink} stroke-width="1.1" />
    <path d="M57 {wrapTop} L65 {wrapTop - 8} V81 L57 89 Z" fill="#efe2d4" stroke={ink} stroke-width="1.1" />
    {#if r === 0}
      <path d="M15 22 L23 14 H65 L57 22 Z" fill="#fff8f2" stroke={ink} stroke-width="1.1" />
      <path d="M23 14 L36 22 M65 14 L44 22" fill="none" stroke="#c9b9a6" stroke-width="0.8" />
    {:else}
      <path d="M15 {wrapTop} H57 L54 {wrapTop + 5} H18 Z" fill="#efe2d4" stroke={ink} stroke-width="0.8" />
    {/if}
    <rect x="15" y="70" width="42" height="13" fill="#fb5e0d" />
    <text x="36" y="79.6" class="name light" style:font-size="9px">{chrome.i18n.getMessage('butter')}</text>
  {:else if kind === 'eggs'}
    <!-- the open lid behind, the tray of six cups, the eggs (back row first), the front lip -->
    <path d="M10 22 L70 22 L68 40 L12 40 Z" fill="#c9b99f" stroke={ink} stroke-width="1.1" />
    <path d="M8 42 L72 42 L72 74 L8 74 Z" fill="#d8c9ae" stroke={ink} stroke-width="1.1" />
    {#each EGGS as [x, y], i (i)}
      <ellipse cx={x} cy={y + 4} rx="8" ry="4" fill="#b8a688" />
      {#if i < eggs}
        <ellipse cx={x} cy={y - 2} rx="7" ry="8.5" fill="#fffaf0" stroke={ink} stroke-width="0.9" />
        <ellipse cx={x - 2.4} cy={y - 5.5} rx="1.8" ry="2.6" fill="#fff" />
      {/if}
    {/each}
    <path d="M6 70 L74 70 L71 86 L9 86 Z" fill="#e6dac4" stroke={ink} stroke-width="1.1" />
    <rect x="26" y="72.5" width="28" height="10" rx="2" fill="#fff8f2" stroke={ink} stroke-width="0.8" />
    <text x="40" y="80.3" class="name small">{chrome.i18n.getMessage('eggs')}</text>
  {:else}
    <defs>
      <clipPath id="salt-{uid}"><path d="M24 30 H56 L60 80 Q60 88 52 88 H28 Q20 88 20 80 Z" /></clipPath>
      <linearGradient id="cap-{uid}" x1="0" x2="1"><stop offset="0" stop-color="#eef0f2" /><stop offset="1" stop-color="#9aa3ad" /></linearGradient>
    </defs>
    <path d="M24 30 Q24 12 40 12 Q56 12 56 30 Z" fill="url(#cap-{uid})" stroke={ink} stroke-width="1.2" />
    {#each [[34, 20], [40, 18], [46, 20], [37, 25], [43, 25]] as [x, y]}<circle cx={x} cy={y} r="1.2" fill={ink} />{/each}
    <g clip-path="url(#salt-{uid})">
      <rect x="18" y={level(88, 56)} width="44" height={56 * r} fill="#fff" />
      {#if r > 0}<path d={wave(level(88, 56), 18, 62)} fill="none" stroke="#c8d3da" stroke-width="1" />{/if}
      {#each Array.from({ length: 18 }, (_, i) => [26 + (i % 6) * 5.5, 84 - Math.floor(i / 6) * 6]) as [x, y], i (i)}
        {#if y > level(88, 56) + 2}<circle cx={x} cy={y} r="0.8" fill="#b9c6cf" />{/if}
      {/each}
    </g>
    <path d="M24 30 H56 L60 80 Q60 88 52 88 H28 Q20 88 20 80 Z" fill="rgba(200,225,235,0.22)" stroke="#7f9fae" stroke-width="2" />
    <rect x="25" y="36" width="3.5" height="40" rx="1.75" fill="#fff" opacity="0.55" />
    <rect x="30" y="48" width="20" height="12" rx="2" fill="#fff8f2" stroke={ink} stroke-width="0.8" />
    <text x="40" y="57" class="name small">{chrome.i18n.getMessage('salt')}</text>
  {/if}
</svg>

<style>
  svg { overflow: visible; flex: none; }
  .name { font-family: var(--display); font-style: italic; font-weight: 600; font-size: 10px; text-anchor: middle; fill: #190300; }
  .small { font-size: 7.5px; }
  .light { fill: #fff8f2; }
</style>
