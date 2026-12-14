/* Shops, the bag and the hero sheet: buying with gold or study points, selling, equipping, using
   items outside battle, skill loadout, pets (GDD §7–§9). Nothing here is sold for real money. */
import { cfg, G } from '../data/content';
import type { EquipSlot } from '../data/types';
import { addItem, itemCount, type SaveData } from './save';
import { baseSlot, SLOTS } from '../stats/stats';
import { givePet, newEquip } from './adventure';
import { makeRng } from '../rng';
import { pieceLevel } from '../forge/forge';
import { battleOnly, drinkOutside } from './vitals';
import { petsFull } from './pets';
import { learnCheck, usableClass } from './classes';
import type { Rng } from '../rng';
import { pvpEquipProblem } from '../battle/pvp';

export type Currency = 'gold' | 'points';
export function priceOf(entry: string): { gold: number; points: number } {
  if (entry.startsWith('equip:')) return { gold: G().common.equipment[entry.slice(6)].price, points: 0 };
  if (entry.startsWith('skill:')) return { gold: 0, points: G().common.skills[entry.slice(6)]?.learnPoints ?? 0 };
  const it = G().common.items[entry];
  return { gold: it.price, points: it.points };
}
/** buy `n` of a shop entry (gear always one at a time). Shop gear is the plain white piece at exactly the table's
   numbers: no roll, no affixes, marked `shop` (GDD §7.4). */
export function buy(save: SaveData, entry: string, cur: Currency, rng: Rng, n = 1) {
  if (entry.startsWith('equip:')) n = 1;
  const p = priceOf(entry), cost = p[cur] * n;
  if (!p[cur]) return { ok: false as const, why: cur === 'gold' ? '这个不能用金币买' : '这个不能用学识积分买' };
  if (entry.startsWith('skill:')) { // 书爷爷 teaches the skill straight away: no scroll goes in the bag
    const chk = learnCheck(save, entry.slice(6));
    if (!chk.ok) return { ok: false as const, why: chk.why };
  }
  if (save.currencies[cur] < cost) return { ok: false as const, why: cur === 'gold' ? '金币不够' : '学识积分不够' };
  save.currencies[cur] -= cost;
  if (entry.startsWith('skill:')) { save.skills.owned[entry.slice(6)] = 1; return { ok: true as const }; }
  if (entry.startsWith('equip:')) {
    const e = newEquip(save, entry.slice(6), 'white', rng, { plain: true });
    e.shop = true;
    save.inventory.equipment.push(e); return { ok: true as const, equip: e };
  }
  addItem(entry, n);
  return { ok: true as const };
}
/** gold a piece of gear sells for (GDD §7.4): rises with its level, quality and enhance level —
   max(price × sellRate, sellBase + sellPerLevel × level) × sellQualityMul[quality] × (1 + enhance × sellEnhanceStep).
   e.g. a Lv 51 orange +5 piece: (5 + 3 × 51) × 6 × 2 = 1896 */
export function equipSellPrice(e: { base: string; quality: string; enhance: number; level?: number }): number {
  const def = G().common.equipment[e.base];
  if (!def) return 0;
  const c = cfg();
  const base = Math.max(def.price * c.sellRate, c.sellBase + c.sellPerLevel * pieceLevel(e));
  return Math.max(1, Math.round(base * (c.sellQualityMul[e.quality] ?? 1) * (1 + e.enhance * c.sellEnhanceStep)));
}
export const sellPrice = (save: SaveData, uid: string) => {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  return e ? equipSellPrice(e) : 0;
};
export function sell(save: SaveData, uid: string) {
  if (Object.values(save.inventory.equipped).includes(uid)) return 0;
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e || e.favorite || e.pendingRoll) return 0;
  const g = sellPrice(save, uid);
  save.inventory.equipment = save.inventory.equipment.filter(x => x.uid !== uid);
  save.currencies.gold += g;
  return g;
}

/** can the hero learn this skill now: class, the tier before it, level and words learnt (GDD §5; classes.ts) */
export { learnCheck } from './classes';

/* ---- eggs (GDD §8): hatching is a little quiz of cfg.hatchQuestions questions, every one right; a wrong answer
   keeps the egg so the child can try again. No magic rank or mastered-knowledge gate. ---- */
/** can this egg be hatched now (have it, and not the pet already)? */
export function hatchCheck(save: SaveData, id: string) {
  const it = G().common.items[id];
  if (!it || it.kind !== 'egg' || itemCount(id) < 1) return { ok: false, why: '没有这个蛋' };
  if (petsFull(save)) return { ok: false, why: `宠物满了（最多 ${cfg().petMax} 只），先放生一只再孵` };
  return { ok: true, why: '' };
}
/** after the quiz: all right → the egg hatches (the pet gets its own random aptitude); otherwise nothing is used */
export function hatchEgg(save: SaveData, id: string, allRight: boolean, rng: Rng) {
  const chk = hatchCheck(save, id);
  if (!chk.ok) return { ok: false as const, why: chk.why };
  if (!allRight) return { ok: false as const, why: '孵化失败了，蛋还在，再试一次吧' };
  const pet = G().common.pets[String(G().common.items[id].value.pet)];
  addItem(id, -1); givePet(save, pet.id, 1, rng); // a newly hatched pet always starts at level 1 (2026-12-04)
  return { ok: true as const, why: `${pet.name} 孵出来了！`, pet: pet.id };
}

/** gold for one bag item (0 = cannot be sold): a share of its shop price, or by quality when it has no gold price */
export function itemSellPrice(id: string): number {
  const it = G().common.items[id], c = cfg();
  if (!it || c.noSellKinds.includes(it.kind)) return 0;
  if (c.itemSellOverride?.[id] !== undefined) return c.itemSellOverride[id];
  return it.price > 0 ? Math.max(1, Math.round(it.price * c.itemSellRate)) : c.itemSellByQuality[it.quality ?? 'white'] ?? 0;
}
/** sell up to `n` of a bag item for gold */
export function sellItem(save: SaveData, id: string, n = 1) {
  const each = itemSellPrice(id), have = itemCount(id), k = Math.min(n, have);
  if (!each) return { ok: false as const, why: '这个不能卖', gold: 0 };
  if (k < 1) return { ok: false as const, why: '没有这个物品', gold: 0 };
  addItem(id, -k); save.currencies.gold += each * k;
  return { ok: true as const, why: '', gold: each * k, n: k };
}

/* ---- equipment ---- */
export function equipCheck(save: SaveData, uid: string) {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false, why: '找不到' };
  const need = pieceLevel(e); // the piece's own level (a drop: the monster's ± 2; user 2026-12-14: one level for all)
  if (save.adventure.level < need) return { ok: false, why: `要冒险等级 ${need} 级才能穿（你现在 ${save.adventure.level} 级）` };
  // a PvP piece (GDD §12.3.5) also needs the current 段位
  const pvp = pvpEquipProblem(save, e);
  if (pvp) return { ok: false, why: pvp };
  return { ok: true, why: '' };
}
export function equip(save: SaveData, uid: string, requested?: EquipSlot) {
  const chk = equipCheck(save, uid);
  if (!chk.ok) return chk;
  const e = save.inventory.equipment.find(x => x.uid === uid)!;
  const slot = G().common.equipment[e.base].slot;
  const slots = SLOTS.filter(s => baseSlot(s) === slot);
  if (requested && !slots.includes(requested)) return { ok: false, why: '不匹配的装备位置' };
  const target: EquipSlot = requested ?? slots.find(s => !save.inventory.equipped[s]) ?? slots[0];
  for (const s of SLOTS) if (save.inventory.equipped[s] === uid) delete save.inventory.equipped[s];
  save.inventory.equipped[target] = uid;
  return chk;
}
export function unequip(save: SaveData, slot: EquipSlot) { delete save.inventory.equipped[slot]; }

/* ---- items outside battle ---- */
export function useItem(save: SaveData, id: string, rng: Rng = makeRng(Date.now())) {
  const it = G().common.items[id];
  if (!it || itemCount(id) < 1) return { ok: false, why: '没有这个物品' };
  if (it.kind === 'book') {
    const skill = String(it.value.skill);
    const chk = learnCheck(save, skill);
    if (!chk.ok) return chk;
    const sk = G().common.skills[skill];
    addItem(id, -1); save.skills.owned[skill] = 1;
    return { ok: true, why: `学会了「${sk.name}」` };
  }
  if (it.kind === 'egg') { void rng; return { ok: false, why: `孵化要连续答对 ${cfg().hatchQuestions} 道题（点「孵化」开始）` }; }
  if (it.kind === 'potion' && battleOnly(id)) return { ok: false, why: '这个只能在战斗里用' };
  if (it.kind === 'potion' || it.kind === 'refill') { addItem(id, -1); return { ok: true, why: drinkOutside(save, id) }; }
  return { ok: false, why: '这个物品不能直接用' };
}

/* ---- skills ---- */
export const loadoutMax = (save: SaveData) => Math.min(cfg().loadoutMax, save.skills.slots);
export function toggleLoadout(save: SaveData, skill: string) {
  const l = save.skills.loadout;
  if (l.includes(skill)) { if (l.length > 1) l.splice(l.indexOf(skill), 1); return true; }
  if (l.length >= loadoutMax(save) || !save.skills.owned[skill] || !usableClass(save, G().common.skills[skill])) return false;
  l.push(skill); return true;
}
export const skillUpCost = (save: SaveData, skill: string) => G().common.skills[skill].pointsPerLevel * (save.skills.owned[skill] ?? 1);
/** the highest level a skill can be raised to: cfg.skillLevelCap (10), +cfg.skillLevelCapPerRebirth (10) per rebirth */
export const skillLevelCap = (save: SaveData) => cfg().skillLevelCap + cfg().skillLevelCapPerRebirth * (save.adventure.rebirth ?? 0);
/** skill levels: +cfg.skillLevelPower power each (applied in battle), up to skillLevelCap */
export function upgradeSkill(save: SaveData, skill: string) {
  const cost = skillUpCost(save, skill);
  if (!save.skills.owned[skill] || save.skills.owned[skill] >= skillLevelCap(save) || save.currencies.points < cost) return false;
  save.currencies.points -= cost; save.skills.owned[skill]++;
  return true;
}
export const skillPowerMul = (level: number) => 1 + cfg().skillLevelPower * (level - 1);
// pet evolution lives in ./evolve.ts (the pet_evolutions table)
