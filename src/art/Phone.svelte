<script lang="ts">
  import type { Snippet } from 'svelte';

  // The order phone: a frame around its screen.
  let { label, children }: { label: string; children: Snippet } = $props();
</script>

<div class="phone" role="dialog" aria-label={label}>
  <span class="button vol"></span><span class="button power"></span>
  <div class="screen">
    <span class="island" aria-hidden="true"></span>
    {@render children()}
  </div>
</div>

<style>
  .phone { position: relative; width: 250px; height: 470px; padding: 9px; border-radius: 40px; background: linear-gradient(145deg, #3a1606, #190300 40%); box-shadow: inset 0 0 0 1.5px #5a2a12, 0 18px 36px rgba(25, 3, 0, 0.4); }
  .button { position: absolute; width: 3px; border-radius: 2px; background: #3a1606; }
  .vol { left: -3px; top: 96px; height: 44px; }
  .power { right: -3px; top: 120px; height: 64px; }
  .screen { position: relative; height: 100%; padding: 40px 12px 12px; border-radius: 32px; background: var(--cream, #fff8f2); display: flex; flex-direction: column; gap: 8px; overflow: hidden; }
  .island { position: absolute; top: 12px; left: 50%; width: 72px; height: 20px; margin-left: -36px; border-radius: 10px; background: #190300; }
</style>
