/* Seeded random numbers (mulberry32). Every rule that rolls dice takes an Rng, so tests can replay a seed. */
export interface Rng { (): number; int(min: number, max: number): number; pick<T>(a: readonly T[]): T; chance(p: number): boolean; shuffle<T>(a: readonly T[]): T[]; weighted<T extends { weight: number }>(a: readonly T[]): T }

export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = next as Rng;
  r.int = (min, max) => min + Math.floor(next() * (max - min + 1));
  r.pick = a => a[Math.floor(next() * a.length)];
  r.chance = p => next() < p;
  r.shuffle = a => {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  };
  r.weighted = a => {
    const total = a.reduce((s, x) => s + x.weight, 0);
    let v = next() * total;
    for (const x of a) { v -= x.weight; if (v < 0) return x; }
    return a[a.length - 1];
  };
  return r;
}

/** a fresh seed for live play */
export const liveRng = () => makeRng((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);

/** stable hash of a string, for seeding things like the daily commissions */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
