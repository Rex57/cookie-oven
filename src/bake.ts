import type { Preset } from './presets.ts';

// The bake (design, ui row; prototype cookie.js): a pure function of the seed and the preset.
// Each order writes a new seed, so each cookie from the oven is new, and it keeps its look until the next order.

export const FIRST_SEED = 3; // no stored seed: the fixed first cookie

// Chips show how much the preset lets through: Analytics 5, Marketing 9 (prototype data.js).
export function chipsFor(preset: Preset): number {
  switch (preset.kind) {
    case 'extra':
      return 14;
    case 'ordinary':
      return 5;
    case 'plain':
      return 0;
    case 'custom':
      return (preset.analytics ? 5 : 0) + (preset.marketing ? 9 : 0);
  }
}

type Point = [number, number];
export type Chip = { x: number; y: number; s: number; d: string };
export type Cookie = { d: string; dough: string; edge: string; crust: string; dots: { x: number; y: number; r: number }[]; cracks: string[]; chips: Chip[] };

// A small seeded random number source (an LCG): the same seed gives the same numbers.
export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
const f = (v: number) => v.toFixed(1);
// A smooth closed outline through the points (quadratic curves between midpoints).
export function blob(pts: Point[]) {
  const n = pts.length;
  const mid = (a: Point, b: Point) => `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
  let d = 'M' + mid(pts[0], pts[1]);
  for (let i = 1; i <= n; i++) d += ` Q${f(pts[i % n][0])} ${f(pts[i % n][1])} ${mid(pts[i % n], pts[(i + 1) % n])}`;
  return d + 'Z';
}

// Dough, edge and crust colours: light, golden, well baked.
const BAKES = [
  ['#f2c98e', '#c98f4e', '#e0ad6a'],
  ['#e8b46a', '#b9793a', '#d39a52'],
  ['#d99a4e', '#a2652b', '#c2803c'],
];

// The cookie in a 100 x 100 box. The chips come from their own number stream, so more chips add places and never move the old ones.
export function bake(seed: number | undefined, preset: Preset): Cookie {
  seed ??= FIRST_SEED;
  const r = rng(seed);
  const wobble = 0.04 + r() * 0.1;
  const pts: Point[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 2 * Math.PI, rad = 45 * (1 - wobble * r());
    pts.push([50 + rad * Math.cos(a), 50 + rad * Math.sin(a)]);
  }
  const [dough, edge, crust] = BAKES[Math.floor(r() * BAKES.length)];
  const dr = rng(seed + 99), dots = [];
  for (let i = 0; i < 14; i++) {
    const a = dr() * 2 * Math.PI, q = Math.sqrt(dr()) * 34;
    dots.push({ x: 50 + q * Math.cos(a), y: 50 + q * Math.sin(a), r: 0.6 + dr() * 0.9 });
  }
  // A few short baked cracks on the top.
  const cracks = [];
  for (let i = 0, n = 3 + Math.floor(dr() * 3); i < n; i++) {
    const a = dr() * 2 * Math.PI, q = 8 + dr() * 26, x = 50 + q * Math.cos(a), y = 50 + q * Math.sin(a);
    const b = a + Math.PI / 2 + (dr() - 0.5), len = 4 + dr() * 6, bend = (dr() - 0.5) * 5;
    const [dx, dy] = [Math.cos(b) * len, Math.sin(b) * len];
    cracks.push(`M${f(x - dx)} ${f(y - dy)} Q${f(x - dy * bend / len)} ${f(y + dx * bend / len)} ${f(x + dx)} ${f(y + dy)}`);
  }
  const cs = rng(seed + 7), chips: Chip[] = [];
  for (let t = 0; chips.length < 14 && t < 900; t++) {
    const a = cs() * 2 * Math.PI, q = Math.sqrt(cs()) * 31, x = 50 + q * Math.cos(a), y = 50 + q * Math.sin(a), s = 3 + cs() * 2.8;
    if (!chips.every((p) => Math.hypot(p.x - x, p.y - y) > p.s + s + 2)) continue;
    const rot = cs() * 2 * Math.PI, bp: Point[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = rot + (i / 6) * 2 * Math.PI, rr = s * (0.7 + cs() * 0.4);
      bp.push([x + rr * Math.cos(ang), y + rr * Math.sin(ang)]);
    }
    chips.push({ x, y, s, d: blob(bp) });
  }
  return { d: blob(pts), dough, edge, crust, dots, cracks, chips: chips.slice(0, chipsFor(preset)) };
}
