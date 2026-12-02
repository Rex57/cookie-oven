export type CookieType = 'analytics' | 'marketing';
// The storage.local `preset` shape (design, Data); analytics and marketing are Custom's switches.
export type Preset = { kind: 'extra' | 'ordinary' | 'plain' | 'custom'; analytics: boolean; marketing: boolean };

export const PRESETS = [
  { id: 'extra', name: 'Extra Chocochip', label: 'Accept all cookies' },
  { id: 'ordinary', name: 'Ordinary', label: 'Say no, remove ad trackers' },
  { id: 'plain', name: 'Plain', label: 'Say no, remove all trackers' },
  { id: 'custom', name: 'Custom', label: 'Make your own mix' },
] as const;

// D4: the new preset refuses a type the old one allowed, or the answer changes from accept to reject.
export function isStricter(from: Preset, to: Preset): boolean {
  const [before, after] = [policyFor(from), policyFor(to)];
  return [...after.refused].some((t) => !before.refused.has(t)) || (before.answer === 'accept' && after.answer === 'reject');
}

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
