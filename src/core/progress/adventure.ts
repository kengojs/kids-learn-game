/* Adventure level (GDD §2.2): exp curve, level cap, rebirth and awakening, level rewards; and battle
   rewards (exp, gold, drops, first-clear rewards). None of this touches the learning track. */
import { cfg, G, findBattle } from '../data/content';
import type { Element, Quality, Reward } from '../data/types';
import { addItem, itemCount, nextUid, regionState, type EquipInstance, type PetInstance, type SaveData } from './save';
import { ME, type Battle } from '../battle/battle';
import type { Rng } from '../rng';
import { newEquip, dropEquip, dropSetEquip, dropLevel } from '../forge/forge';
import { equipSellPrice } from './shop';
import { hasPetLine } from './evolve';
import { rollApt } from './pets';
import { rebirthPoints } from './points';
import { floorMonster, scaleMonster, floorLevel, capDropBase, enemiesRange } from './dungeon';
import { challengeMonster, tierOf } from '../battle/challenge';
export { newEquip };
import { heroStats } from '../stats/stats';

const c0 = cfg;
/** how many same-level battles a level-up from `level` takes (GDD §2.2): expFightsBase at expFightsFrom, then each
 *  level adds the step of its band in expFightSteps [[from, step], …] (sorted by from; the last band runs on).
 *  e.g. with base 6 and [[11,3],[100,6]]: fightsToLevel(12) = 9, fightsToLevel(101) = 6 + 3·89 + 6 = 279 */
export function fightsToLevel(level: number) {
  const c = cfg(), steps = c.expFightSteps;
  let n = c.expFightsBase;
  steps.forEach(([from, step], i) => {
    const to = i + 1 < steps.length ? steps[i + 1][0] : Infinity;
    n += step * Math.max(0, Math.min(level, to) - from);
  });
  return n;
}
/** exp to go from `level` to the next (GDD §2.2), × rebirthExpMul^rebirth:
 *  - below expFightsFrom: expBase · level^expPow, × expEarlyMul below level expEarlyBelow
 *  - from expFightsFrom: expFightK · level² · fightsToLevel(level) (expFightK · L² is an average battle's exp)
 *  e.g. expNeed(11, 0) = round(12.4 · 121 · 6) = 9002 */
export function expNeed(level: number, rebirth: number) {
  const c = cfg();
  const base = level >= (c.expFightsFrom ?? Infinity)
    ? c.expFightK * level * level * fightsToLevel(level)
    : c.expBase * Math.pow(level, c.expPow) * (level < (c.expEarlyBelow ?? 0) ? (c.expEarlyMul ?? 1) : 1);
  return Math.round(base * Math.pow(c.rebirthExpMul, rebirth));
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
    const egg = levelEggFor(save, a.level); // every 5 levels: an elite egg of the map ahead
    if (egg) { addItem(egg, 1); items[egg] = (items[egg] ?? 0) + 1; }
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
  // magic ranks gate nothing for now (2026-11-19): awakening no longer needs 贤者
  return { ok: atCap, atCap, awakening, needSage: false, nextCap: levelCap({ ...a, rebirth: a.rebirth + 1 }) };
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
/** quality weights of a dropped piece from cfg.dropQuality (bosses: cfg.bossDropQuality, §4) */
export const qualityRoll = (boss = false, table?: Partial<Record<Quality, number>>) => Object.entries(table ?? (boss ? cfg().bossDropQuality : cfg().dropQuality)).map(([q, weight]) => ({ q: q as Quality, weight: weight ?? 0 }));

export interface PetGain { uid: string; base: string; exp: number; full: number; from: number; to: number }
export interface Gains {
  exp: number; gold: number; points: number; items: Record<string, number>; equip: EquipInstance[]; skills: string[]; pet: string | null; levelUp: LevelUp | null; first: boolean;
  /** battles only: exp before the level-gap cut, and each pet's own exp */
  expFull?: number; pets?: PetGain[];
  /** co-op: the reward was cut for many wrong answers (answerRewardMul) */
  answerCut?: { asked: number; right: number; mul: number };
  /** white pieces that dropped and sold themselves (equipment 3.0 §8): how many, and the gold (already in `gold`) */
  sold?: { count: number; gold: number };
}
/** a dropped piece goes into the bag — unless it is white: then it sells itself at once (equipment 3.0 §8) */
function keepOrSell(save: SaveData, e: EquipInstance, g: Gains) {
  if (e.quality !== 'white') { save.inventory.equipment.push(e); g.equip.push(e); return; }
  const gold = equipSellPrice(e);
  save.currencies.gold += gold; g.gold += gold;
  g.sold = { count: (g.sold?.count ?? 0) + 1, gold: (g.sold?.gold ?? 0) + gold };
}

/** exp of one kill in a 野外 (field) battle of `count` monsters, monster level `level` (2026-12-13, user: 野外也按场次):
 *  expNeed(level, 0) / (cfg.fieldExpFights · level · count), so a same-level hero levels up in about
 *  fieldExpFights × level field fights, whatever their size.
 *  @example fieldExpFights 1, level 30, 2 monsters: 703080 / (30 × 2) = 11718 each (was 6 × 900 = 5400) */
export function fieldExp(level: number, count: number) {
  const L = Math.max(1, Math.round(level));
  return Math.max(1, Math.round(expNeed(L, 0) / ((cfg().fieldExpFights ?? 1) * L * Math.max(1, count))));
}
/** exp multiplier for a receiver `gap` levels above the source: full up to cfg.expGrace levels above, then ×expDecay
   per further level, never under expFloor */
export function expMul(gap: number) {
  const c = cfg();
  const over = gap - (c.expGrace ?? 0);
  return over <= 0 ? 1 : Math.max(c.expFloor, Math.pow(c.expDecay, over));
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
  // a hatched pet (rng given) rolls its own aptitude and may be a second one of a species; a story or reward pet comes once
  if (!rng && hasPetLine(save, id)) return null; // any form of this pet's line counts
  const p: PetInstance = { uid: nextUid('p'), base: id, level: Math.max(1, level), exp: 0 };
  if (rng) p.apt = rollApt(rng);
  save.pets.push(p);
  save.activePet ??= p.uid;
  return p;
}
/** pet exp to the next level: petExpBase · level^petExpPow */
export const petNeed = (level: number) => Math.round(cfg().petExpBase * Math.pow(level, cfg().petExpPow));

/** the egg item that hatches this pet, or null */
export function eggFor(petId: string): string | null {
  return Object.values(G().common.items).find(i => i.kind === 'egg' && i.value.pet === petId)?.id ?? null;
}
/** a monster drops its egg while none is in the bag (a second pet of a species is fine: its own aptitude roll) */
const eggDroppable = (egg: string | null): egg is string => !!egg && !itemCount(egg);
/** a gift egg is still worth giving: not in the bag, and the child has no form of its pet yet */
const eggWanted = (save: SaveData, egg: string | null): egg is string =>
  eggDroppable(egg) && !hasPetLine(save, String(G().common.items[egg].value.pet));
/** one beaten monster's egg roll (GDD §8): every monster is also a pet and drops its own egg, at cfg.eggDropRate
   (bosses at the lower eggDropRateBoss) */
export function rollEgg(save: SaveData, monsterId: string, boss: boolean, rng: Rng): string | null {
  const egg = eggFor(monsterId);
  if (!eggDroppable(egg) || !rng.chance(boss ? cfg().eggDropRateBoss : cfg().eggDropRate)) return null;
  return egg;
}
/** the egg given on reaching `level` (GDD §8): every cfg.levelEggEvery levels, an egg of the strongest ordinary
   (non-boss) monster of the map ahead: the first book whose levels start above `level` (the last book once the
   child is past them all). One the child already has is skipped for the next strongest; when that map has
   nothing left, the maps before it. */
export function levelEggFor(save: SaveData, level: number): string | null {
  const every = cfg().levelEggEvery;
  if (!every || level % every) return null;
  const byStart = [...G().regions].sort((a, b) => a.recLevel[0] - b.recLevel[0]);
  const next = byStart.findIndex(r => r.recLevel[0] > level);
  const ahead = byStart.slice(0, next < 0 ? byStart.length : next + 1).reverse();
  for (const r of ahead) {
    const pool = Object.values(r.monsters).filter(m => !m.boss).sort((a, b) => b.level - a.level || b.stats.hp - a.stats.hp);
    for (const m of pool) { const e = eggFor(m.id); if (eggWanted(save, e)) return e; }
  }
  return null;
}

/** everything a won battle gives: monster gold/drops, the battle's reward, first-clear reward, and exp.
   Exp is worked out separately for the hero and for every pet that went onto the field, each by its
   own level: a kill gives monster.exp × expMul(receiver level − monster level) (pets × petExpRate).
   The battle's own exp: first clear in full; repeats × expMul(receiver level − recommended level). */
/** co-op (2026-12-12): how much of a won fight's reward a member keeps by their answers in it. Fewer than minAsked
    questions: all of it; else the first step whose accuracy is reached. Default: ≥ 60% right → 1, ≥ 30% → 0.6,
    below → 0.3. Example: 1 right of 5 (20%) → 0.3 of the exp and gold, and each drop only at 30% of its chance */
export function answerRewardMul(asked: number, right: number): number {
  const c = cfg().partyAnswerCut ?? { minAsked: 3, steps: [{ acc: 0.6, mul: 1 }, { acc: 0.3, mul: 0.6 }, { acc: 0, mul: 0.3 }] };
  if (asked < c.minAsked) return 1;
  const acc = right / asked;
  return [...c.steps].sort((x, y) => y.acc - x.acc).find(s => acc >= s.acc)?.mul ?? 1;
}

/** 组队地宫 exp cap (2026-12-13, user: 组队封顶 3 倍): a 地宫 fight's kills pay at most cfg.dungeon.party.expCap times an
    average solo fight (enemiesMin..Max); with more kills each one's exp is cut to fit. Gold and drops are not cut.
    Solo fights (2–3, endless up to 5 monsters) stay under it. @example cap 3, enemies 2–3, 10 kills: 7.5 / 10 = 0.75 */
export function dungeonExpCut(b: Battle): number {
  const cap = cfg().dungeon.party?.expCap ?? 0;
  if (!b.dungeon || !(cap > 0)) return 1;
  const kills = Object.values(b.kills).reduce((t, n) => t + n, 0);
  const [lo, hi] = enemiesRange();
  return kills > 0 ? Math.min(1, cap * (lo + hi) / 2 / kills) : 1;
}
/** `mul` (co-op answer cut, answerRewardMul): exp, gold and every drop chance × mul */
export function battleRewards(save: SaveData, b: Battle, rng: Rng, owner = ME, mul = 1): Gains {
  // a dungeon fight (GDD §5.8) has no battle reward of its own and no region record: only the kills pay
  // a 首领挑战 fight (battle/challenge.ts) neither: its tier multiplies what the kills give
  const battle = b.dungeon || b.challenge ? b.def : findBattle(b.def.id).battle;
  const rs = b.dungeon || b.challenge ? null : regionState(b.regionId);
  const tier = b.challenge ? tierOf(b.challenge.tier) : null;
  const first = !!rs && !rs.wins[battle.id];
  if (rs) rs.wins[battle.id] = (rs.wins[battle.id] ?? 0) + 1;
  save.stats.battlesWon++;
  const r = first && Object.keys(battle.firstReward).length ? battle.firstReward : battle.reward;
  const g = grant(save, { ...r, exp: 0 }, rng);
  g.first = first;
  const c = cfg(), bonus = r.exp ?? 0, useFirst = r === battle.firstReward;
  const hero = save.adventure.level, hs = heroStats(save);
  // 打怪经验 / 金币收获 from gear; the 故事屋 story buff adds cfg.tales.buffExp for its battles (GDD §10.17)
  const storyBuff = b.kills && Object.keys(b.kills).length && save.tales?.buff ? c.tales.buffExp : 0;
  if (storyBuff) save.tales!.buff--;
  const expMulHero = 1 + (hs.exp_bonus ?? 0) + storyBuff, goldMul = 1 + (hs.gold_bonus ?? 0);
  const used = b.parties?.find(p => p.owner === owner)?.entered ?? (save.activePet ? [save.activePet] : []);
  const pets = save.pets.filter(p => used.includes(p.uid)).map(p => ({ p, exp: 0, full: 0 }));
  const give = (exp: number, level: number, monster = false) => {
    g.exp += exp * expMul(hero - level) * (monster ? expMulHero : 1); g.expFull = (g.expFull ?? 0) + exp;
    for (const x of pets) { x.full += exp * c.petExpRate; x.exp += exp * c.petExpRate * expMul(x.p.level - level); }
  };
  if (useFirst) { g.exp += bonus; g.expFull = (g.expFull ?? 0) + bonus; for (const x of pets) { x.exp += bonus * c.petExpRate; x.full += bonus * c.petExpRate; } }
  else give(bonus, battle.recLevel);
  // 地宫: no equipment above the floor's own level (endless waves and storybook bosses are higher)
  const dropCap = b.dungeon ? floorLevel(b.dungeon.floor) : Infinity;
  // 野外 (field battles): each kill pays fieldExp, so a same-level hero levels up in about fieldExpFights × level fights
  const fieldN = battle.field && !b.dungeon && !b.challenge && c.fieldExpFights! > 0 ? battle.waves.flat().length : 0;
  const expCut = dungeonExpCut(b);
  for (const [id, n] of Object.entries(b.kills)) {
    let plain = b.dungeon ? floorMonster(id, b.dungeon.floor, b.dungeon.level) : G().regions.flatMap(r => Object.values(r.monsters)).find(x => x.id === id)!;
    if (fieldN) plain = { ...plain, exp: fieldExp(plain.level, fieldN) };
    const m = b.challenge ? challengeMonster(plain, b.challenge.tier, scaleMonster) : plain;
    for (let i = 0; i < n; i++) {
      give(m.exp * (tier?.exp ?? 1) * mul * expCut, m.level, true);
      const gold = Math.round(m.gold * goldMul * (tier?.gold ?? 1) * mul);
      g.gold += gold; save.currencies.gold += gold;
      for (const d of m.drops) {
        // 首领挑战: every drop more likely by the tier (legendaries by their own multiplier)
        const legend = d.item.startsWith('equip:') && !!G().common.equipment[d.item.slice(6)]?.effectId;
        if (!rng.chance(Math.min(1, d.rate * mul * (tier ? (legend ? tier.legend : tier.drop) : 1)))) continue;
        const count = d.min !== undefined ? rng.int(d.min, d.max ?? d.min) : 1;
        if (d.item === 'gold') { g.gold += count; save.currencies.gold += count; }
        else if (d.item.startsWith('equip:')) {
          const base = b.dungeon ? capDropBase(d.item.slice(6), dropCap) : d.item.slice(6);
          if (!base) continue;
          const fixed = G().common.equipment[base].quality; // legendaries always drop as themselves
          const q = fixed === 'white' ? rng.weighted(qualityRoll(m.boss, m.boss ? tier?.quality : undefined)).q : fixed; // bosses drop better colours
          // its level is the monster's ± 2 (never above a 地宫 floor's), with a random +N; a white one sells itself
          keepOrSell(save, dropEquip(save, base, q, rng, dropLevel(m.level, rng, dropCap)), g);
        } else { addItem(d.item, count); g.items[d.item] = (g.items[d.item] ?? 0) + count; }
      }
      if (mul < 1 && !rng.chance(mul)) continue; // a cut share: the egg, set piece and gem below come less often too
      const egg = rollEgg(save, m.id, m.boss, rng); // now and then this monster's own egg
      if (egg) { addItem(egg, 1); g.items[egg] = (g.items[egg] ?? 0) + 1; }
      const setPiece = dropSetEquip(save, Math.min(m.level, dropCap), rng.pick(['weapon','head','body','hands','feet']), rng, m.boss);
      if (setPiece) { save.inventory.equipment.push(setPiece); g.equip.push(setPiece); }
      if (rng.chance(cfg().gemDropRate ?? 0)) {
        const gems = Object.keys(G().common.gems), gem = gems.length ? rng.pick(gems) : '';
        if (gem) { addItem(gem, 1); g.items[gem] = (g.items[gem] ?? 0) + 1; }
      }
    }
  }
  // 首领挑战 保底 (2026-12-13): a won challenge always pays at least tier.equipMin pieces of equipment
  if (tier && b.challenge) {
    const bossId = Object.keys(b.kills).find(id => G().regions.some(r => r.monsters[id]?.boss));
    const boss = bossId ? challengeMonster(G().regions.flatMap(r => Object.values(r.monsters)).find(x => x.id === bossId)!, b.challenge.tier, scaleMonster) : null;
    for (let i = g.equip.length; boss && i < (tier.equipMin ?? 1); i++) {
      const base = guaranteeBase(boss.drops.map(d => d.item), boss.level, rng);
      if (!base) break;
      keepOrSell(save, dropEquip(save, base, rng.weighted(qualityRoll(true, tier.quality)).q, rng, dropLevel(boss.level, rng)), g);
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

/** the base of a 首领挑战 guaranteed piece: one of the boss's own plain equipment drops, else one of the highest-level
    plain bases (no set, no legendary) not above the boss's level */
function guaranteeBase(drops: string[], level: number, rng: Rng): string | null {
  const eq = G().common.equipment;
  const own = drops.filter(d => d.startsWith('equip:')).map(d => d.slice(6)).filter(id => eq[id] && eq[id].quality === 'white' && !eq[id].setId && !eq[id].effectId);
  if (own.length) return rng.pick(own);
  const plain = Object.values(eq).filter(e => e.quality === 'white' && !e.setId && !e.effectId && e.level <= level);
  const top = Math.max(-Infinity, ...plain.map(e => e.level));
  const best = plain.filter(e => e.level >= top - 5).map(e => e.id).sort();
  return best.length ? rng.pick(best) : null;
}

/** equipment needs an adventure level (its table's `level`); magic ranks no longer matter for equipment */
export const equipLevel = (base: string) => G().common.equipment[base]?.level ?? 1;
