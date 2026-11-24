/* Forge (GDD §7): enhance, reroll, salvage and synthesis. Probabilities and costs come from the tables and the Rng
   is injected, so tests can check the rates. Enhance has no ceiling and no pity, and it never breaks a piece: a
   failed try up to +enhanceSafeLevel changes nothing, above that the piece drops enhanceFailDrop levels.
   Shards (for synthesis) come from salvaging pieces the child no longer wants. Monster drops come with a random +N
   and extra affixes (dropEquip). */
import { cfg, G } from '../data/content';
import type { Quality, Slot, Stats } from '../data/types';
import { addItem, itemCount, nextUid, type EquipInstance, type SaveData } from '../progress/save';
import type { Rng } from '../rng';
import { SLOTS } from '../stats/stats';

export const QUALITIES: Quality[] = ['white', 'green', 'blue', 'purple', 'orange', 'red'];
const qIndex = (q: Quality) => QUALITIES.indexOf(q);
const qDef = (q: Quality) => G().common.qualities.find(x => x.id === q)!;

export function forgeUnlocked(save: SaveData) {
  return save.adventure.bestLevel >= cfg().forgeUnlockLevel || save.adventure.rebirth > 0 || Object.values(save.regions).some(r => r.flags.forge);
}

/* ---- making a piece ---- */
/** one multiplier per stat key, uniform in [lo, hi], kept to 2 decimals */
export function rollStats(stats: Stats, [lo, hi]: [number, number], rng: Rng) {
  return Object.fromEntries(Object.keys(stats).map(k => [k, Math.round((lo + rng() * (hi - lo)) * 100) / 100]));
}
/** a new piece: its own base-stat roll (cfg.equipRoll) and the quality's number of random affixes */
export function newEquip(save: SaveData, base: string, quality: Quality, rng: Rng): EquipInstance {
  const e: EquipInstance = { uid: nextUid('e'), base, quality, enhance: 0, affixes: [], roll: rollStats(G().common.equipment[base].stats, cfg().equipRoll, rng) };
  e.affixes = rollAffixes(e, rng);
  return e;
}
/** the most extra affixes a dropped piece of this quality can have: cfg.dropAffixCapBase + capStep × quality index */
export const dropAffixCap = (q: Quality) => cfg().dropAffixCapBase + cfg().dropAffixCapStep * qIndex(q);
/** a piece a monster drops (GDD §7.1): a new piece, then a random +N (cfg.dropEnhance weights) and extra affixes —
   each one with cfg.dropAffixChance, rolling again after every hit, up to dropAffixCap; affix attributes never repeat */
export function dropEquip(save: SaveData, base: string, quality: Quality, rng: Rng): EquipInstance {
  const e = newEquip(save, base, quality, rng), c = cfg();
  e.enhance = Number(rng.weighted(Object.entries(c.dropEnhance).map(([lv, weight]) => ({ lv, weight }))).lv);
  const slot = G().common.equipment[base].slot;
  for (let i = 0; i < dropAffixCap(quality) && rng.chance(c.dropAffixChance); i++) {
    const a = rollAffix(slot, quality, rng, e.affixes.map(x => x.attr));
    if (!a) break;
    e.affixes.push(a);
  }
  return e;
}

/* ---- affixes ---- */
export function rollAffix(slot: Slot, quality: Quality, rng: Rng, exclude: string[] = []) {
  const pool = G().common.affixes.filter(a => (a.slots.includes('*') || a.slots.includes(slot)) && !exclude.includes(a.attr));
  if (!pool.length) return null;
  const a = rng.weighted(pool);
  const raw = (a.min + rng() * (a.max - a.min)) * (1 + cfg().affixQualityStep * qIndex(quality));
  const pct = G().common.attributes.find(x => x.id === a.attr)?.kind === 'percent';
  return { attr: a.attr, value: pct ? Math.round(raw * 1000) / 1000 : Math.max(1, Math.round(raw)), locked: false };
}
export function rollAffixes(e: EquipInstance, rng: Rng) {
  const slot = G().common.equipment[e.base].slot, out: EquipInstance['affixes'] = [];
  for (let i = 0; i < qDef(e.quality).affixes; i++) { const a = rollAffix(slot, e.quality, rng, out.map(x => x.attr)); if (a) out.push(a); }
  return out;
}

/* ---- enhance ---- */
export function enhanceRate(target: number) {
  const t = G().common.forgeRates, c = cfg();
  if (t[target] !== undefined) return t[target];
  const last = t.length - 1;
  return Math.max(c.forgeFloor, t[last] - c.forgeStep * (target - last));
}
export function enhanceCost(e: EquipInstance) {
  const target = e.enhance + 1, c = cfg();
  return { gold: Math.round(c.enhanceGold * target * (1 + qIndex(e.quality) * c.enhanceGoldQualityStep)), stones: Math.ceil(target / c.enhanceStoneEvery) };
}
/** the level a failed try leaves the piece at */
export function failLevel(current: number) {
  const c = cfg();
  return current + 1 <= c.enhanceSafeLevel ? current : Math.max(0, current - c.enhanceFailDrop);
}

export type EnhanceResult = { ok: false; why: string } | { ok: true; result: 'success' | 'kept' | 'dropped'; rate: number; level: number };
export function enhance(save: SaveData, uid: string, rng: Rng): EnhanceResult {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (!forgeUnlocked(save)) return { ok: false as const, why: `冒险等级 ${cfg().forgeUnlockLevel} 级开放强化` };
  const cost = enhanceCost(e), target = e.enhance + 1;
  if (save.currencies.gold < cost.gold) return { ok: false as const, why: '金币不够' };
  if (itemCount('forge_stone') < cost.stones) return { ok: false as const, why: '强化石不够' };
  save.currencies.gold -= cost.gold;
  addItem('forge_stone', -cost.stones);
  const rate = enhanceRate(target);
  if (rng.chance(rate)) { e.enhance = target; return { ok: true, result: 'success', rate, level: e.enhance }; }
  const to = failLevel(e.enhance), result = to < e.enhance ? 'dropped' : 'kept';
  e.enhance = to;
  return { ok: true, result, rate, level: e.enhance };
}

/* ---- salvage: a piece the child does not want → shards for synthesis ---- */
/** shards of the piece's own colour: the colour's base (qualities.shards) + one more every cfg.salvageLevelStep
   levels of the piece, so better colours and higher levels give more (GDD §7.5) */
export function shardsFor(e: EquipInstance) {
  return qDef(e.quality).shards + Math.floor(G().common.equipment[e.base].level / cfg().salvageLevelStep);
}
/** shards a synthesis of pieces at these levels needs: cfg.synthShards + one more every cfg.synthLevelStep of their average level */
export function synthShardsFor(levels: number[]) {
  const avg = levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length);
  return cfg().synthShards + Math.floor(avg / cfg().synthLevelStep);
}
export function salvage(save: SaveData, uid: string) {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (Object.values(save.inventory.equipped).includes(uid)) return { ok: false as const, why: '穿在身上的不能分解' };
  const n = shardsFor(e);
  save.inventory.equipment = save.inventory.equipment.filter(x => x.uid !== e.uid);
  for (const s of SLOTS) if (save.inventory.equipped[s] === e.uid) delete save.inventory.equipped[s];
  addItem('shard_' + e.quality, n);
  return { ok: true as const, shards: n, quality: e.quality };
}

/* ---- reroll ---- */
export function rerollCost(e: EquipInstance) {
  const locks = e.affixes.filter(a => a.locked).length, mul = Math.pow(2, locks);
  return { gold: cfg().rerollGold * mul, stones: mul };
}
export function reroll(save: SaveData, uid: string, rng: Rng) {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (!forgeUnlocked(save)) return { ok: false as const, why: `冒险等级 ${cfg().forgeUnlockLevel} 级开放洗练` };
  if (!e.affixes.length) return { ok: false as const, why: '白色装备没有词条' };
  if (e.affixes.every(a => a.locked)) return { ok: false as const, why: '全部锁住了，没有可以洗的词条' };
  const cost = rerollCost(e);
  if (save.currencies.gold < cost.gold) return { ok: false as const, why: '金币不够' };
  if (itemCount('reroll_stone') < cost.stones) return { ok: false as const, why: '洗练石不够' };
  save.currencies.gold -= cost.gold; addItem('reroll_stone', -cost.stones);
  const slot = G().common.equipment[e.base].slot;
  // every affix on a piece is a different attribute: new ones avoid the locked ones and each other
  const taken = e.affixes.filter(x => x.locked).map(x => x.attr);
  e.affixes = e.affixes.map(a => {
    if (a.locked) return a;
    const n = rollAffix(slot, e.quality, rng, taken) ?? a;
    taken.push(n.attr);
    return n;
  });
  return { ok: true as const };
}

/* ---- synthesis: 3 of one slot + quality + cfg.synthShards shards of that colour → 1 item of the next quality,
   its base no better than the three put in (GDD §7.4) ---- */
export function synthCheck(save: SaveData, uids: string[]) {
  const items = uids.map(u => save.inventory.equipment.find(x => x.uid === u)).filter(Boolean) as EquipInstance[];
  if (items.length !== 3 || new Set(uids).size !== 3) return { ok: false as const, why: '要放 3 件装备' };
  const slot = G().common.equipment[items[0].base].slot, q = items[0].quality;
  if (items.some(i => G().common.equipment[i.base].slot !== slot || i.quality !== q)) return { ok: false as const, why: '3 件要同部位、同品质' };
  if (items.some(i => Object.values(save.inventory.equipped).includes(i.uid))) return { ok: false as const, why: '穿在身上的不能合成' };
  const rate = G().common.synthRates[q];
  if (rate === undefined) return { ok: false as const, why: '这个品质已经是最高了' };
  const shards = synthShardsFor(items.map(i => G().common.equipment[i.base].level));
  if (itemCount('shard_' + q) < shards) return { ok: false as const, why: `还要 ${shards} 个${qDef(q).name}色碎片（分解${qDef(q).name}色装备得到）` };
  return { ok: true as const, slot, quality: q, rate, items, shards };
}
/** how many of the three a failed synthesis loses (cfg.synthLoss, at least one) */
export const synthLost = () => Math.max(1, Math.round(3 * cfg().synthLoss));
export function synthesize(save: SaveData, uids: string[], rng: Rng) {
  const chk = synthCheck(save, uids);
  if (!chk.ok) return chk;
  const levels = chk.items.map(i => G().common.equipment[i.base].level);
  return finishSynth(save, synthBasesFor(chk.slot, levels), QUALITIES[qIndex(chk.quality) + 1], chk.rate, rng, () => {
    save.inventory.equipment = save.inventory.equipment.filter(x => !uids.includes(x.uid));
    addItem('shard_' + chk.quality, -chk.shards);
  }, () => {
    addItem('shard_' + chk.quality, -chk.shards); // a failed try takes the shard too
    const lost = rng.shuffle(uids).slice(0, synthLost()); // the rest come back
    save.inventory.equipment = save.inventory.equipment.filter(x => !lost.includes(x.uid));
    return String(lost.length);
  });
}
/** bases synthesis can make: the slot's ordinary pieces (legendaries only ever drop from their boss) that the hero
   can wear now; if none is low enough, the lowest ones */
export function synthBases(slot: Slot, level = Infinity) {
  const all = Object.values(G().common.equipment).filter(e => e.slot === slot && e.quality === 'white' && !Object.keys(e.special ?? {}).length);
  const fit = all.filter(e => e.level <= level);
  if (fit.length) return fit;
  const low = Math.min(...all.map(e => e.level));
  return all.filter(e => e.level === low);
}
/** the bases three pieces of these levels can make: the slot's ordinary pieces from the lowest input level up to the
   inputs' average level (rounded down), so three cheap pieces make a cheap one; the nearest lower ones if none fit */
export function synthBasesFor(slot: Slot, levels: number[]) {
  const lo = Math.min(...levels), hi = Math.floor(levels.reduce((a, b) => a + b, 0) / levels.length);
  const all = synthBases(slot), fit = all.filter(e => e.level >= lo && e.level <= hi);
  if (fit.length) return fit;
  return synthBases(slot, hi);
}
/** q = the quality of the piece made, picked from `bases` */
function finishSynth(save: SaveData, bases: ReturnType<typeof synthBases>, q: Quality, rate: number, rng: Rng, consume: () => void, lose: () => string) {
  if (rng.chance(rate)) {
    consume();
    const base = rng.pick(bases).id;
    const e = newEquip(save, base, q, rng);
    save.inventory.equipment.push(e);
    return { ok: true as const, success: true, rate, item: e };
  }
  return { ok: true as const, success: false, rate, lost: lose() };
}
