/* Attribute points (GDD §6.1): every level gives the hero cfg.pointsPerLevel and each pet cfg.petPointsPerLevel.
   One point adds cfg.pointStats[stat] to one of 体力 / 魔力 / 攻击 / 防御 / 速度. Points are worked out from the level,
   so older saves get theirs at once. A reset (gold + study points × level + a 忘却沙漏, cfg.pointReset*) frees them all; a rebirth clears the
   hero's and keeps cfg.rebirthPointKeep of that life's points as extra points for good (adventure.kept). */
import { cfg, G } from '../data/content';
import type { Stats } from '../data/types';
import { addItem, itemCount, type PetInstance, type SaveData } from './save';
import { aptStat, growthRate } from './pets';

/** the stats a point can go to, in display order */
export const pointStatIds = () => Object.keys(cfg().pointStats);
const spent = (alloc: Record<string, number> | undefined) => Object.values(alloc ?? {}).reduce((s, n) => s + n, 0);
/** the stats an allocation adds: pointStats × points */
export function pointBonus(alloc: Record<string, number> | undefined): Stats {
  const ps = cfg().pointStats, s: Stats = {};
  for (const [k, n] of Object.entries(alloc ?? {})) if (ps[k] && n) s[k] = ps[k] * n;
  return s;
}

/** what one point gives this pet in each stat: cfg.pointStats × how strong the pet starts in that stat compared with
   its other stats (its starting stats, aptitude roll included, each divided by the average of every species, then by the
   mean of those ratios), kept inside cfg.petPointMul. A hard-hitting pet gets more 攻击 per point, a sturdy one more 防御.
   Stats a pet has no starting value in (魔力) stay at pointStats. Everything × the pet's growth rate (成长率, pets.ts). */
export function petPointGain(p: PetInstance): Stats {
  const ps = cfg().pointStats, [lo, hi] = cfg().petPointMul, pets = Object.values(G().common.pets), def = G().common.pets[p.base];
  const start = (k: string) => (def?.stats[k] ?? 0) * aptStat(p, k), rate = growthRate(p);
  const ratio: Record<string, number> = {};
  for (const k of Object.keys(ps)) {
    const ref = pets.reduce((a, x) => a + (x.stats[k] ?? 0), 0) / pets.length;
    if (ref > 0 && start(k) > 0) ratio[k] = start(k) / ref;
  }
  const mean = Object.values(ratio).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(ratio).length);
  const out: Stats = {};
  for (const [k, v] of Object.entries(ps)) out[k] = Math.round(v * (ratio[k] ? Math.min(hi, Math.max(lo, ratio[k] / mean)) : 1) * rate * 10) / 10;
  return out;
}
/** the stats a pet's points add (petPointGain × points) */
export function petPointBonus(p: PetInstance): Stats {
  const g = petPointGain(p), s: Stats = {};
  for (const [k, n] of Object.entries(p.alloc ?? {})) if (g[k] && n) s[k] = g[k] * n;
  return s;
}

/** every point this hero has had in this life plus those carried over from rebirths */
export const heroPointsTotal = (save: SaveData) => (save.adventure.level - 1) * cfg().pointsPerLevel + (save.adventure.kept ?? 0);
export const heroPointsFree = (save: SaveData) => heroPointsTotal(save) - spent(save.adventure.alloc);
export const petPointsTotal = (p: PetInstance) => (p.level - 1) * cfg().petPointsPerLevel;
export const petPointsFree = (p: PetInstance) => petPointsTotal(p) - spent(p.alloc);

/** puts `n` free points into `stat`; false if the stat cannot take points or there are not enough */
function put(alloc: Record<string, number>, free: number, stat: string, n: number) {
  if (!cfg().pointStats[stat] || n < 1 || free < n) return false;
  alloc[stat] = (alloc[stat] ?? 0) + n;
  return true;
}
export const allocHero = (save: SaveData, stat: string, n = 1) => put(save.adventure.alloc ??= {}, heroPointsFree(save), stat, n);
export const allocPet = (p: PetInstance, stat: string, n = 1) => put(p.alloc ??= {}, petPointsFree(p), stat, n);

/** what a reset costs: gold and study points × the character's level, plus cfg.pointResetItems (忘却沙漏) */
export function resetCost(level: number) {
  const c = cfg();
  return { gold: c.pointResetGold * level, points: c.pointResetPoints * level, items: { ...c.pointResetItems } };
}
/** the cost as one line, e.g. "🪙 300 + 📘 30 学识积分 + ⏳忘却沙漏 ×1" */
export const resetCostText = (level: number) => {
  const r = resetCost(level);
  return [`🪙 ${r.gold}`, `${r.points} 学识积分`, ...Object.entries(r.items).map(([id, n]) => `${G().common.items[id]?.emoji ?? ''}${G().common.items[id]?.name ?? id} ×${n}`)].join(' + ');
};
/** frees every point of the hero (uid = null) or one pet; costs resetCost(that character's level) */
export function resetPoints(save: SaveData, uid: string | null) {
  const pet = uid ? save.pets.find(p => p.uid === uid) : null;
  if (uid && !pet) return { ok: false as const, why: '找不到这只宠物' };
  if (!spent(pet ? pet.alloc : save.adventure.alloc)) return { ok: false as const, why: '还没有加过点' };
  const cost = resetCost(pet ? pet.level : save.adventure.level);
  if (save.currencies.gold < cost.gold) return { ok: false as const, why: `金币不够（要 ${cost.gold}）` };
  if (save.currencies.points < cost.points) return { ok: false as const, why: `学识积分不够（要 ${cost.points}）` };
  for (const [id, n] of Object.entries(cost.items)) if (itemCount(id) < n) return { ok: false as const, why: `需要 ${G().common.items[id]?.name ?? id} ×${n}（打童话首领或升级里程碑得到）` };
  save.currencies.gold -= cost.gold; save.currencies.points -= cost.points;
  for (const [id, n] of Object.entries(cost.items)) addItem(id, -n);
  if (pet) pet.alloc = {}; else save.adventure.alloc = {};
  return { ok: true as const };
}

/** at rebirth: this life's points are cleared and cfg.rebirthPointKeep of them (rounded down) stay as extra points */
export function rebirthPoints(save: SaveData) {
  const life = (save.adventure.level - 1) * cfg().pointsPerLevel, keep = Math.floor(life * cfg().rebirthPointKeep);
  save.adventure.kept = (save.adventure.kept ?? 0) + keep;
  save.adventure.alloc = {};
  return keep;
}
