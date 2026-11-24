/* Pet aptitude, names and releasing (GDD §8 资质). A pet the child hatches has its own aptitude: each starting stat is
   cfg.petStatRoll (0.5–1.0) of the species' table value (the table is the best possible), and one growth rate (成长率)
   in cfg.petGrowthRoll scales its per-level growth and what each attribute point gives. Pets without an aptitude
   (fairy-tale friends, the starter) are full: 1.0 everywhere. */
import { cfg, G } from '../data/content';
import type { Rng } from '../rng';
import type { PetInstance, SaveData } from './save';

export type PetApt = NonNullable<PetInstance['apt']>;
const KEYS = ['hp', 'atk', 'def', 'spd'];
const r2 = (x: number) => Math.round(x * 100) / 100;
const within = (x: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, x));

/** a fresh aptitude: every starting stat and the growth rate rolled inside their config ranges */
export function rollApt(rng: Rng): PetApt {
  const roll = ([lo, hi]: [number, number]) => r2(lo + rng() * (hi - lo));
  return { stats: Object.fromEntries(KEYS.map(k => [k, roll(cfg().petStatRoll)])), rate: roll(cfg().petGrowthRoll) };
}
/** this pet's share of the table's starting value for one stat (1 = full). Old saves rolled 0.9–1.1: read inside the range. */
export function aptStat(p: PetInstance, k: string): number {
  const v = p.apt?.stats?.[k];
  return v === undefined ? 1 : within(v, cfg().petStatRoll);
}
/** this pet's growth rate (1 = full). Old saves kept one multiplier per stat: their mean, inside the range. */
export function growthRate(p: PetInstance): number {
  const a = p.apt;
  if (!a) return 1;
  if (typeof a.rate === 'number') return within(a.rate, cfg().petGrowthRoll);
  const g = Object.values(a.growth ?? {});
  return g.length ? within(r2(g.reduce((x, y) => x + y, 0) / g.length), cfg().petGrowthRoll) : 1;
}
/** a word for the whole roll: where its average sits between the lowest and the best possible (0..1) */
export function petGrade(apt: { stats: Record<string, number>; rate?: number }): string {
  const [slo, shi] = cfg().petStatRoll, [glo, ghi] = cfg().petGrowthRoll;
  const st = Object.values(apt.stats).map(v => (within(v, [slo, shi]) - slo) / (shi - slo));
  const gr = ((apt.rate ?? ghi) - glo) / (ghi - glo);
  const t = (st.reduce((a, b) => a + b, 0) / Math.max(1, st.length) + gr) / 2;
  return t >= 0.85 ? '极品' : t >= 0.6 ? '优秀' : t >= 0.35 ? '普通' : '一般';
}

/** the name shown for a pet: its own name, else the species' */
export const petName = (p: PetInstance) => p.name || G().common.pets[p.base]?.name || p.base;
/** give a pet its own name (trimmed, at most cfg.petNameMax characters); an empty name goes back to the species name */
export function renamePet(save: SaveData, uid: string, name: string) {
  const p = save.pets.find(x => x.uid === uid);
  if (!p) return { ok: false, why: '没有这只宠物' };
  const n = [...name.trim()].slice(0, cfg().petNameMax).join('');
  if (n) p.name = n; else delete p.name;
  return { ok: true, why: '' };
}
/** a fairy-tale friend (some region's storyPet, any form of its line) */
export function isStoryPet(base: string): boolean {
  const line = new Set<string>([base]);
  for (let grew = true; grew;) { // walk the evolution table both ways
    grew = false;
    for (const e of G().common.petEvolutions) if (line.has(e.from) !== line.has(e.to)) { line.add(e.from); line.add(e.to); grew = true; }
  }
  return G().regions.some(r => r.storyPet && line.has(r.storyPet));
}
/** let a pet go: never the one going first, a fairy-tale friend, or the last pet */
export function releasePet(save: SaveData, uid: string) {
  const p = save.pets.find(x => x.uid === uid);
  if (!p) return { ok: false, why: '没有这只宠物' };
  if (save.pets.length <= 1) return { ok: false, why: '只剩这一只了，留着它吧' };
  if (save.activePet === uid) return { ok: false, why: '首发的宠物不能放生，先换一只首发' };
  if (isStoryPet(p.base)) return { ok: false, why: '童话伙伴不能放生' };
  save.pets = save.pets.filter(x => x.uid !== uid);
  return { ok: true, why: `${petName(p)} 回到大自然去了` };
}
/** room for one more pet (cfg.petMax) */
export const petsFull = (save: SaveData) => save.pets.length >= cfg().petMax;
