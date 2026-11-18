/* Adventure level (GDD §2.2): exp curve, level cap, rebirth and awakening, level rewards; and battle
   rewards (exp, gold, drops, first-clear rewards). None of this touches the learning track. */
import { cfg, G, findBattle } from '../data/content';
import type { Element, Quality, Reward } from '../data/types';
import { addItem, nextUid, regionState, type EquipInstance, type PetInstance, type SaveData } from './save';
import type { Battle } from '../battle/battle';
import type { Rng } from '../rng';
import { newEquip, rollStats, dropEquip } from '../forge/forge';
import { hasPetLine } from './evolve';
import { rebirthPoints } from './points';
export { newEquip, rollStats };
import { heroStats } from '../stats/stats';

const c0 = cfg;
export function expNeed(level: number, rebirth: number) {
  const c = cfg();
  return Math.round(c.expBase * Math.pow(level, c.expPow) * Math.pow(c.rebirthExpMul, rebirth));
}
export function levelCap(a: SaveData['adventure']) {
  const c = cfg();
  const r = a.rebirth, n = c.rebirthsBeforeAwaken;
  return c.baseCap + Math.min(r, n) * c.rebirthCapAdd + Math.max(0, r - n) * c.awakenCapAdd;
}
/** what a level-up gave: new skills and slots (first life), milestone items and gold, and attribute points */
export interface LevelUp { from: number; to: number; skills: string[]; slots: number; items: Record<string, number>; gold: number; points: number }

/** adds exp, levels up (stops at the cap; extra exp waits), grants level rewards */
export function gainExp(save: SaveData, exp: number): LevelUp | null {
  const a = save.adventure, from = a.level, cap = levelCap(a);
  a.exp += Math.max(0, Math.round(exp));
  const skills: string[] = [], items: Record<string, number> = {};
  let gold = 0;
  while (a.level < cap && a.exp >= expNeed(a.level, a.rebirth)) {
    a.exp -= expNeed(a.level, a.rebirth);
    a.level++;
    for (const r of G().common.levelRewards) if (r.level === a.level) {
      if (a.rebirth === 0) {
        if (r.skill && !save.skills.owned[r.skill]) { save.skills.owned[r.skill] = 1; skills.push(r.skill); autoLoad(save, r.skill); }
        save.skills.slots = Math.max(save.skills.slots, r.slots);
      }
      for (const [id, n] of Object.entries(r.items ?? {})) { addItem(id, n); items[id] = (items[id] ?? 0) + n; }
      if (r.gold) { save.currencies.gold += r.gold; gold += r.gold; }
    }
  }
  if (a.level >= cap) a.exp = Math.min(a.exp, expNeed(a.level, a.rebirth));
  a.bestLevel = Math.max(a.bestLevel, a.level);
  if (a.level > from) a.vit = null; // a level-up fills HP and MP
  return a.level > from ? { from, to: a.level, skills, slots: save.skills.slots, items, gold, points: (a.level - from) * c0().pointsPerLevel } : null;
}
export function autoLoad(save: SaveData, skill: string) {
  const max = Math.min(cfg().loadoutMax, save.skills.slots);
  if (!save.skills.loadout.includes(skill) && save.skills.loadout.length < max) save.skills.loadout.push(skill);
}

/* ---- rebirth / awakening ---- */
export function rebirthCheck(save: SaveData) {
  const a = save.adventure, c = cfg();
  const atCap = a.level >= levelCap(a);
  const awakening = a.rebirth === c.rebirthsBeforeAwaken && !a.awakened;
  const sage = save.rank >= G().common.ranks.length - 1;
  return { ok: atCap && (!awakening || sage), atCap, awakening, needSage: awakening && !sage, nextCap: levelCap({ ...a, rebirth: a.rebirth + 1 }) };
}
/** back to level 1 with a higher cap, permanent stats and one element resistance; learning, gear and pets stay */
export function rebirth(save: SaveData, resElement: Element) {
  const chk = rebirthCheck(save);
  if (!chk.ok) return false;
  const a = save.adventure, c = cfg();
  if (chk.awakening) a.awakened = true;
  rebirthPoints(save); // before the level goes back to 1: it counts this life's points
  a.rebirth++;
  a.level = 1; a.exp = 0;
  for (const [k, v] of Object.entries(c.rebirthBonus)) a.bonus[k] = (a.bonus[k] ?? 0) + v;
  a.bonus['res_' + resElement] = (a.bonus['res_' + resElement] ?? 0) + c.rebirthRes;
  return true;
}

/* ---- rewards ---- */
/** quality weights of a dropped piece from cfg.dropQuality */
const qualityRoll = () => Object.entries(cfg().dropQuality).map(([q, weight]) => ({ q: q as Quality, weight: weight ?? 0 }));

export interface PetGain { uid: string; base: string; exp: number; full: number; from: number; to: number }
export interface Gains {
  exp: number; gold: number; points: number; items: Record<string, number>; equip: EquipInstance[]; skills: string[]; pet: string | null; levelUp: LevelUp | null; first: boolean;
  /** battles only: exp before the level-gap cut, and each pet's own exp */
  expFull?: number; pets?: PetGain[];
}

/** exp multiplier for a receiver `gap` levels above the source: full at or below, then ×expDecay per level, never under expFloor */
export function expMul(gap: number) {
  const c = cfg();
  return gap <= 0 ? 1 : Math.max(c.expFloor, Math.pow(c.expDecay, gap));
}
/** pet levels on its own exp; it can be at most cfg.petLevelLead levels above the hero */
export function petGainExp(save: SaveData, uid: string, exp: number) {
  const pet = save.pets.find(p => p.uid === uid);
  if (!pet) return null;
  const from = pet.level;
  pet.exp += Math.max(0, Math.round(exp));
  while (pet.level < save.adventure.level + cfg().petLevelLead && pet.exp >= petNeed(pet.level)) { pet.exp -= petNeed(pet.level); pet.level++; }
  if (pet.level > from) delete pet.vit; // the pet's own level-up fills it
  return { from, to: pet.level };
}

export function grant(save: SaveData, r: Reward, rng: Rng, into?: Gains): Gains {
  const g: Gains = into ?? { exp: 0, gold: 0, points: 0, items: {}, equip: [], skills: [], pet: null, levelUp: null, first: false };
  g.exp += r.exp ?? 0; g.gold += r.gold ?? 0; g.points += r.points ?? 0;
  save.currencies.gold += r.gold ?? 0; save.currencies.points += r.points ?? 0;
  for (const [id, n] of Object.entries(r.items ?? {})) { addItem(id, n); g.items[id] = (g.items[id] ?? 0) + n; }
  for (const id of r.equip ?? []) { const e = newEquip(save, id, G().common.equipment[id].quality, rng); save.inventory.equipment.push(e); g.equip.push(e); }
  for (const s of r.skill ?? []) if (!save.skills.owned[s]) { save.skills.owned[s] = 1; autoLoad(save, s); g.skills.push(s); }
  if (r.pet) { givePet(save, r.pet); g.pet = r.pet; }
  return g;
}
/** a new pet. With `rng` (eggs, and later pets the child catches) it gets its own random starting stats and growth
   inside cfg.petStatRoll / petGrowthRoll; without (story pets and story rewards) it is the species' fixed values. */
export function givePet(save: SaveData, id: string, level = Math.floor(save.adventure.level * cfg().eggLevelRatio), rng?: Rng) {
  if (hasPetLine(save, id)) return null; // any form of this pet's line counts
  const p: PetInstance = { uid: nextUid('p'), base: id, level: Math.max(1, level), exp: 0 };
  if (rng) { const d = G().common.pets[id], c = cfg(); p.apt = { stats: rollStats(d.stats, c.petStatRoll, rng), growth: rollStats(d.growth, c.petGrowthRoll, rng) }; }
  save.pets.push(p);
  save.activePet ??= p.uid;
  return p;
}
/** pet exp to the next level: petExpBase · level^petExpPow */
export const petNeed = (level: number) => Math.round(cfg().petExpBase * Math.pow(level, cfg().petExpPow));

/** everything a won battle gives: monster gold/drops, the battle's reward, first-clear reward, and exp.
   Exp is worked out separately for the hero and for every pet that went onto the field, each by its
   own level: a kill gives monster.exp × expMul(receiver level − monster level) (pets × petExpRate).
   The battle's own exp: first clear in full; repeats × expMul(receiver level − recommended level). */
export function battleRewards(save: SaveData, b: Battle, rng: Rng): Gains {
  const { battle } = findBattle(b.def.id);
  const rs = regionState(b.regionId);
  const first = !rs.wins[battle.id];
  rs.wins[battle.id] = (rs.wins[battle.id] ?? 0) + 1;
  save.stats.battlesWon++;
  const r = first && Object.keys(battle.firstReward).length ? battle.firstReward : battle.reward;
  const g = grant(save, { ...r, exp: 0 }, rng);
  g.first = first;
  const c = cfg(), bonus = r.exp ?? 0, useFirst = r === battle.firstReward;
  const hero = save.adventure.level, hs = heroStats(save);
  const expMulHero = 1 + (hs.exp_bonus ?? 0), goldMul = 1 + (hs.gold_bonus ?? 0); // 打怪经验 / 金币收获 from gear
  const used = b.parties?.find(p => p.owner === 'me')?.entered ?? (save.activePet ? [save.activePet] : []);
  const pets = save.pets.filter(p => used.includes(p.uid)).map(p => ({ p, exp: 0, full: 0 }));
  const give = (exp: number, level: number, monster = false) => {
    g.exp += exp * expMul(hero - level) * (monster ? expMulHero : 1); g.expFull = (g.expFull ?? 0) + exp;
    for (const x of pets) { x.full += exp * c.petExpRate; x.exp += exp * c.petExpRate * expMul(x.p.level - level); }
  };
  if (useFirst) { g.exp += bonus; g.expFull = (g.expFull ?? 0) + bonus; for (const x of pets) { x.exp += bonus * c.petExpRate; x.full += bonus * c.petExpRate; } }
  else give(bonus, battle.recLevel);
  for (const [id, n] of Object.entries(b.kills)) {
    const m = G().regions.flatMap(r => Object.values(r.monsters)).find(x => x.id === id)!;
    for (let i = 0; i < n; i++) {
      give(m.exp, m.level, true);
      const gold = Math.round(m.gold * goldMul);
      g.gold += gold; save.currencies.gold += gold;
      for (const d of m.drops) {
        if (!rng.chance(d.rate)) continue;
        const count = d.min !== undefined ? rng.int(d.min, d.max ?? d.min) : 1;
        if (d.item === 'gold') { g.gold += count; save.currencies.gold += count; }
        else if (d.item.startsWith('equip:')) {
          const base = d.item.slice(6), fixed = G().common.equipment[base].quality; // legendaries always drop as themselves
          const q = fixed === 'white' ? rng.weighted(qualityRoll()).q : fixed;
          const e = dropEquip(save, base, q, rng); save.inventory.equipment.push(e); g.equip.push(e); // with a random +N and extra affixes
        } else { addItem(d.item, count); g.items[d.item] = (g.items[d.item] ?? 0) + count; }
      }
    }
  }
  g.exp = Math.round(g.exp); g.expFull = Math.round(g.expFull ?? g.exp);
  g.levelUp = gainExp(save, g.exp);
  g.pets = pets.map(x => {
    const exp = Math.round(x.exp), lv = petGainExp(save, x.p.uid, exp)!;
    return { uid: x.p.uid, base: x.p.base, exp, full: Math.round(x.full), ...lv };
  });
  return g;
}

/** equipment needs an adventure level (its table's `level`); magic ranks no longer matter for equipment */
export const equipLevel = (base: string) => G().common.equipment[base]?.level ?? 1;
