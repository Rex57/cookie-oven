import type { Preset } from './presets.ts';

// D4: no stored preset acts as Ordinary; D5: Custom starts with Analytics on, Marketing off.
const DEFAULT_PRESET: Preset = { kind: 'ordinary', analytics: true, marketing: false };

// A saved preset over the default: a missing one, or a missing field, acts as the default.
export const withDefaults = (preset: unknown): Preset => ({ ...DEFAULT_PRESET, ...(preset as Partial<Preset>) });

export async function readSettings(storage: Pick<typeof chrome.storage, 'local'>): Promise<{ preset: Preset; paused: string[]; setupDone: boolean; seed: number | undefined }> {
  const { preset, paused, setupDone, bake } = await storage.local.get(['preset', 'paused', 'setupDone', 'bake']);
  // seed: the look of the last baked cookie; undefined gives the fixed first cookie.
  return { preset: withDefaults(preset), paused: (paused as string[]) ?? [], setupDone: setupDone === true, seed: (bake as { seed?: number } | undefined)?.seed };
}

export async function setPaused(storage: Pick<typeof chrome.storage, 'local'>, site: string, on: boolean) {
  const others = (await readSettings(storage)).paused.filter((s) => s !== site);
  await storage.local.set({ paused: on ? [...others, site] : others });
}

// "Start baking" (run 4, D2): one write, so the background sees the preset and setupDone in one change.
export async function finishSetup(storage: Pick<typeof chrome.storage, 'local'>, preset: Preset) {
  await storage.local.set({ preset, setupDone: true });
}

// An order (run 4): the new preset and a new bake seed in one write; the background's stricter-preset check sees the preset change.
export async function placeOrder(storage: Pick<typeof chrome.storage, 'local'>, preset: Preset, seed: number) {
  await storage.local.set({ preset, bake: { seed } });
}