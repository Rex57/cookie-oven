import type { Preset } from './presets.ts';

// D4: no stored preset acts as Ordinary; D5: Custom starts with Analytics on, Marketing off.
const DEFAULT_PRESET: Preset = { kind: 'ordinary', analytics: true, marketing: false };

export async function readSettings(storage: Pick<typeof chrome.storage, 'local'>): Promise<{ preset: Preset; paused: string[] }> {
  const { preset, paused } = await storage.local.get(['preset', 'paused']);
  return { preset: { ...DEFAULT_PRESET, ...(preset as Partial<Preset>) }, paused: (paused as string[]) ?? [] };
}

export async function setPreset(storage: Pick<typeof chrome.storage, 'local'>, preset: Preset) {
  await storage.local.set({ preset });
}
