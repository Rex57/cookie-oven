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

export type Crumb = { pts: string; x: number; y: number; chip: number; dx: string; dy: string; r: number; delay: number };
export type Crack = { main: string; branches: string[]; notch: string; rim: string; crumbs: Crumb[]; halves: { poly: string; dx: number; dy: number; rot: number }[] };

// The pause (prototype cookie.js): a new random crack in screen directions. It starts at the edge, where a chunk
// breaks off, and runs across; 7 to 9 crumbs fall; the two pieces each move straight out from the crack.
export function makeCrack(rand: () => number): Crack {
  const P = (a: number, r: number): Point => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  const a0 = rand() * 2 * Math.PI, a1 = a0 + Math.PI + (rand() - 0.5) * 1.2;
  const s = P(a0, 50), e = P(a1, 50), n = 7, pts: Point[] = [];
  const nx = -(e[1] - s[1]), ny = e[0] - s[0], L = Math.hypot(nx, ny);
  for (let i = 0; i <= n; i++) {
    const t = i / n, j = i === 0 || i === n ? 0 : (rand() - 0.5) * 9;
    pts.push([s[0] + (e[0] - s[0]) * t + (nx / L) * j, s[1] + (e[1] - s[1]) * t + (ny / L) * j]);
  }
  const line = (p: Point[]) => 'M' + p.map((q) => `${f(q[0])} ${f(q[1])}`).join(' L');
  const poly = (p: Point[]) => p.map((q) => `${f(q[0])},${f(q[1])}`).join(' ');
  const branches = [];
  for (let b = 0, nb = 1 + Math.floor(rand() * 2); b < nb; b++) {
    const k = 2 + Math.floor(rand() * (n - 3));
    let [x, y] = pts[k];
    let dir = Math.atan2(e[1] - s[1], e[0] - s[0]) + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.7);
    const bp: Point[] = [[x, y]];
    for (let i = 0; i < 3; i++) {
      dir += (rand() - 0.5) * 0.6;
      const st = 4 + rand() * 3;
      x += Math.cos(dir) * st;
      y += Math.sin(dir) * st;
      bp.push([x, y]);
    }
    branches.push(line(bp));
  }
  const span = 0.16 + rand() * 0.1;
  const inner = [P(a0 - span * 0.6, 44 - rand() * 3), P(a0, 40 - rand() * 4), P(a0 + span * 0.5, 43 - rand() * 3)];
  const notch = [P(a0 - span, 53), ...inner, P(a0 + span, 53)];
  const crumbs: Crumb[] = [], c0 = P(a0, 42), count = 7 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    const fromNotch = i < 5, base = fromNotch ? c0 : pts[1 + Math.floor(rand() * (n - 1))];
    const x = base[0] + (rand() - 0.5) * 6, y = base[1] + (rand() - 0.5) * 6, size = fromNotch ? 1.6 + rand() * 2.2 : 0.8 + rand();
    const ps: Point[] = [];
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * 2 * Math.PI + rand() * 0.6, rr = size * (0.6 + rand() * 0.5);
      ps.push([x + rr * Math.cos(ang), y + rr * Math.sin(ang)]);
    }
    crumbs.push({
      pts: poly(ps), x, y, chip: fromNotch && rand() < 0.4 ? size * 0.45 : 0,
      dx: f(((x - 50) / 50) * 14 + (rand() - 0.5) * 10), dy: f(45 + rand() * 30), r: Math.round((rand() - 0.5) * 540), delay: Math.round((fromNotch ? 120 : 320) + rand() * 200),
    });
  }
  // Each piece is the crack line closed by a wide arc on its side; its small turn stays under the gap, so the pieces never touch.
  const arc = (from: number, to: number) => Array.from({ length: 11 }, (_, i) => P(from + ((to - from) * i) / 10, 80));
  const gap = 3 + rand() * 3, turn = ((0.3 + rand() * 0.6) * gap) / 0.77, sign = rand() < 0.5 ? -1 : 1;
  const halves = [arc(a1, a0), arc(a1, a0 + 2 * Math.PI)].map((outer, i) => {
    const mid = i ? (a1 + a0 + 2 * Math.PI) / 2 : (a0 + a1) / 2;
    return { poly: poly([...pts, ...outer]), dx: Math.cos(mid) * gap, dy: Math.sin(mid) * gap, rot: +((i ? -1 : 1) * sign * turn).toFixed(1) };
  });
  return { main: line(pts), branches, notch: poly(notch), rim: line(inner), crumbs, halves };
}
