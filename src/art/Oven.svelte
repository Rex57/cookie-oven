<script lang="ts">
  import type { Preset } from '../presets.ts';
  import Cookie from './Cookie.svelte';

  // The oven: a door that opens down, and a tray that comes out with the new cookie.
  let { open = false, trayOut = false, seed, preset }: { open?: boolean; trayOut?: boolean; seed?: number; preset: Preset } = $props();
  const uid = $props.id();
  const ink = '#190300';
</script>

<div class="oven" role="img" aria-label={open ? chrome.i18n.getMessage('ovenOpen') : chrome.i18n.getMessage('ovenBaking')}>
  <svg class="base" width="230" height="200" viewBox="0 0 230 200" aria-hidden="true">
    <defs>
      <linearGradient id="body-{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a33" /><stop offset="1" stop-color="#e14d05" /></linearGradient>
      <radialGradient id="heat-{uid}" cx="50%" cy="60%" r="60%"><stop offset="0" stop-color="#ffb347" stop-opacity="0.75" /><stop offset="1" stop-color="#ffb347" stop-opacity="0" /></radialGradient>
    </defs>
    <rect x="30" y="186" width="16" height="10" rx="3" fill={ink} />
    <rect x="184" y="186" width="16" height="10" rx="3" fill={ink} />
    <rect x="6" y="6" width="218" height="184" rx="24" fill="url(#body-{uid})" stroke={ink} stroke-width="3" />
    <rect x="14" y="12" width="200" height="6" rx="3" fill="#fff" opacity="0.25" />
    <rect x="22" y="24" width="186" height="28" rx="10" fill={ink} />
    {#each [44, 74] as x}
      <circle cx={x} cy="38" r="8" fill="#fff8f2" />
      <line x1={x} y1="38" x2={x + 5} y2="33" stroke={ink} stroke-width="2.4" stroke-linecap="round" />
    {/each}
    <rect x="128" y="30" width="44" height="16" rx="4" fill="#3a1606" />
    <text x="150" y="42" class="clock">180°</text>
    <circle cx="190" cy="38" r="4.5" fill={open ? '#5a3a2a' : '#ffb347'} />
    <rect x="22" y="62" width="186" height="114" rx="16" fill="#2a0d03" />
    <rect x="22" y="62" width="186" height="114" rx="16" fill="url(#heat-{uid})" opacity={open ? 0.35 : 1} />
    <rect x="40" y="122" width="150" height="4" rx="2" fill="#5a2a12" />
  </svg>
  <div class="tray" class:out={trayOut}>
    <div class="on"><Cookie {seed} {preset} size={84} label={chrome.i18n.getMessage('newCookieOnTray')} /></div>
    <!-- A3: a flat baking tray with a rim: the floor lies behind the cookie, the front rim in front of its bottom edge -->
    <div class="pan" aria-hidden="true">
      <svg class="floor" width="170" height="26" viewBox="0 0 170 26"><path d="M14 2 H156 L166 16 H4 Z" fill="#c9ccd1" stroke={ink} stroke-width="1.5" stroke-linejoin="round" /><path d="M18 5 H152" stroke="#fff" stroke-width="1.5" opacity="0.6" /></svg>
      <svg class="rim" width="170" height="26" viewBox="0 0 170 26"><rect x="1" y="13" width="168" height="11" rx="3" fill="#aeb3ba" stroke={ink} stroke-width="1.5" /><rect x="6" y="15.5" width="158" height="2" rx="1" fill="#fff" opacity="0.6" /></svg>
    </div>
  </div>
  <svg class="door" class:open width="186" height="114" viewBox="0 0 186 114" aria-hidden="true">
    <defs><linearGradient id="glass-{uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a4a" stop-opacity="0.45" /><stop offset="1" stop-color="#5a1c06" stop-opacity="0.5" /></linearGradient></defs>
    <rect x="1.5" y="1.5" width="183" height="111" rx="15" fill={ink} stroke="#3a1606" stroke-width="3" />
    <rect x="18" y="26" width="150" height="74" rx="10" fill="url(#glass-{uid})" />
    <path d="M30 94 L62 32 L78 32 L46 94 Z" fill="#fff" opacity="0.12" />
    <rect x="48" y="9" width="90" height="8" rx="4" fill="#fff8f2" />
  </svg>
</div>

<style>
  .oven { position: relative; width: 230px; height: 200px; perspective: 600px; }
  .base { position: absolute; inset: 0; }
  .clock { font: 600 11px/1 system-ui, sans-serif; fill: #ffb347; text-anchor: middle; }
  .tray { position: absolute; left: 30px; top: 70px; width: 170px; display: flex; flex-direction: column; align-items: center; transform: scale(0.65); opacity: 0; transition: transform 0.9s cubic-bezier(0.2, 1.25, 0.4, 1), opacity 0.2s; z-index: 1; }
  .tray.out { transform: translateY(95px); opacity: 1; z-index: 3; }
  .on { position: relative; z-index: 1; margin-bottom: -28px; } /* the cookie's bottom edge lands on the tray floor, behind the rim */
  .pan { position: relative; width: 170px; height: 26px; }
  .pan svg { position: absolute; inset: 0; }
  .floor { z-index: 0; }
  .rim { z-index: 2; }
  .door { position: absolute; left: 22px; top: 62px; transform-origin: bottom center; transition: transform 0.7s ease-in-out; z-index: 2; overflow: visible; }
  .door.open { transform: rotateX(-125deg); } /* A2: the door turns down past flat on its hinge, so it shows below the front */
</style>
