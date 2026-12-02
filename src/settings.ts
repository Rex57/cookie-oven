import type { Preset } from './presets.ts';

// D4: no stored preset acts as Ordinary; D5: Custom starts with Analytics on, Marketing off.
const DEFAULT_PRESET: Preset = { kind: 'ordinary', analytics: true, marketing: false };

// A saved preset over the default: a missing one, or a missing field, acts as the default.
export const withDefaults = (preset: unknown): Preset => ({ ...DEFAULT_PRESET, ...(preset as Partial<Preset>) });

export async function readSettings(storage: Pick<typeof chrome.storage, 'local'>): Promise<{ preset: Preset; paused: string[] }> {
  const { preset, paused } = await storage.local.get(['preset', 'paused']);
  return { preset: withDefaults(preset), paused: (paused as string[]) ?? [] };
}

export async function setPaused(storage: Pick<typeof chrome.storage, 'local'>, site: string, on: boolean) {
  const others = (await readSettings(storage)).paused.filter((s) => s !== site);
  await storage.local.set({ paused: on ? [...others, site] : others });
}

export async function setPreset(storage: Pick<typeof chrome.storage, 'local'>, preset: Preset) {
  await storage.local.set({ preset });
}
