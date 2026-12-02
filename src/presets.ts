export type CookieType = 'analytics' | 'marketing';
// The storage.local `preset` shape (design, Data); analytics and marketing are Custom's switches.
export type Preset = { kind: 'extra' | 'ordinary' | 'plain' | 'custom'; analytics: boolean; marketing: boolean };

export const PRESETS = [
  { id: 'extra', name: 'Extra Chocochip', label: 'Accept all cookies' },
  { id: 'ordinary', name: 'Ordinary', label: 'Say no, remove ad trackers' },
  { id: 'plain', name: 'Plain', label: 'Say no, remove all trackers' },
  { id: 'custom', name: 'Custom', label: 'Make your own mix' },
] as const;

export function policyFor(preset: Preset): { answer: 'accept' | 'reject'; refused: Set<CookieType> } {
  switch (preset.kind) {
    case 'extra':
      return { answer: 'accept', refused: new Set() };
    case 'ordinary':
      return { answer: 'reject', refused: new Set(['marketing']) };
    case 'plain':
      return { answer: 'reject', refused: new Set(['analytics', 'marketing']) };
    case 'custom':
      return { answer: 'reject', refused: new Set((['analytics', 'marketing'] as const).filter((t) => !preset[t])) };
  }
}
