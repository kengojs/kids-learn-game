/* Forge (GDD §7): enhance, reroll and synthesis. Probabilities come from the tables and the Rng is
   injected, so tests can check the rates. Enhance has no ceiling and no pity: failure breaks the item
   into shards unless a guard gem covers the target level. */
import { cfg, G } from '../data/content';
import type { Quality, Slot } from '../data/types';
import { addItem, itemCount, nextUid, type EquipInstance, type SaveData } from '../progress/save';
import type { Rng } from '../rng';
import { SLOTS } from '../stats/stats';

export const QUALITIES: Quality[] = ['white', 'green', 'blue', 'purple', 'orange', 'red'];
const qIndex = (q: Quality) => QUALITIES.indexOf(q);
const qDef = (q: Quality) => G().common.qualities.find(x => x.id === q)!;

export function forgeUnlocked(save: SaveData) {
  return save.adventure.bestLevel >= cfg().forgeUnlockLevel || save.adventure.rebirth > 0 || Object.values(save.regions).some(r => r.flags.forge);
}

/* ---- affixes ---- */
export function rollAffix(slot: Slot, quality: Quality, rng: Rng, exclude: string[] = []) {
  const pool = G().common.affixes.filter(a => (a.slots.includes('*') || a.slots.includes(slot)) && !exclude.includes(a.attr));
  if (!pool.length) return null;
  const a = rng.weighted(pool);
  const raw = (a.min + rng() * (a.max - a.min)) * (1 + 0.3 * qIndex(quality));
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
  const target = e.enhance + 1;
  return { gold: Math.round(cfg().enhanceGold * target * (1 + qIndex(e.quality) * 0.5)), stones: Math.ceil(target / 3) };
}
export const gemCovers = (gemId: string | null, target: number) => !!gemId && (G().common.gems.find(g => g.id === gemId)?.protectTo ?? 0) >= target;
export function shardsFor(e: EquipInstance) { return qDef(e.quality).shards + Math.floor(e.enhance / 3); }

export type EnhanceResult = { ok: false; why: string } | { ok: true; result: 'success' | 'protected' | 'broken'; rate: number; level: number; shards?: number };
export function enhance(save: SaveData, uid: string, gemId: string | null, rng: Rng): EnhanceResult {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (!forgeUnlocked(save)) return { ok: false as const, why: `冒险等级 ${cfg().forgeUnlockLevel} 级开放强化` };
  const cost = enhanceCost(e), target = e.enhance + 1;
  if (save.currencies.gold < cost.gold) return { ok: false as const, why: '金币不够' };
  if (itemCount('forge_stone') < cost.stones) return { ok: false as const, why: '强化石不够' };
  if (gemId && itemCount(gemId) < 1) return { ok: false as const, why: '没有这颗保护宝石' };
  save.currencies.gold -= cost.gold;
  addItem('forge_stone', -cost.stones);
  const rate = enhanceRate(target);
  // a guard gem is only used up when it saves the item; on success it stays in the bag
  if (rng.chance(rate)) { e.enhance = target; return { ok: true, result: 'success', rate, level: e.enhance }; }
  if (gemCovers(gemId, target)) { addItem(gemId!, -1); return { ok: true, result: 'protected', rate, level: e.enhance }; }
  const shards = shardsFor(e);
  breakItem(save, e);
  addItem('shard_' + e.quality, shards);
  return { ok: true, result: 'broken', rate, level: e.enhance, shards };
}
function breakItem(save: SaveData, e: EquipInstance) {
  save.inventory.equipment = save.inventory.equipment.filter(x => x.uid !== e.uid);
  for (const s of SLOTS) if (save.inventory.equipped[s] === e.uid) delete save.inventory.equipped[s];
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
  e.affixes = e.affixes.map(a => a.locked ? a : (rollAffix(slot, e.quality, rng, e.affixes.filter(x => x.locked).map(x => x.attr)) ?? a));
  return { ok: true as const };
}

/* ---- synthesis: 3 of one slot + quality → 1 random item of the next quality ---- */
export function synthCheck(save: SaveData, uids: string[]) {
  const items = uids.map(u => save.inventory.equipment.find(x => x.uid === u)).filter(Boolean) as EquipInstance[];
  if (items.length !== 3 || new Set(uids).size !== 3) return { ok: false as const, why: '要放 3 件装备' };
  const slot = G().common.equipment[items[0].base].slot, q = items[0].quality;
  if (items.some(i => G().common.equipment[i.base].slot !== slot || i.quality !== q)) return { ok: false as const, why: '3 件要同部位、同品质' };
  if (items.some(i => Object.values(save.inventory.equipped).includes(i.uid))) return { ok: false as const, why: '穿在身上的不能合成' };
  const rate = G().common.synthRates[q];
  if (rate === undefined) return { ok: false as const, why: '这个品质已经是最高了' };
  return { ok: true as const, slot, quality: q, rate, items };
}
export function synthesize(save: SaveData, uids: string[], rng: Rng) {
  const chk = synthCheck(save, uids);
  if (!chk.ok) return chk;
  return finishSynth(save, chk.slot, chk.quality, chk.rate, rng, () => {
    save.inventory.equipment = save.inventory.equipment.filter(x => !uids.includes(x.uid));
  }, () => {
    const lost = rng.pick(uids); // one of the three (1/3) is lost, the rest come back
    save.inventory.equipment = save.inventory.equipment.filter(x => x.uid !== lost);
    return lost;
  });
}
/** shards stand in for the three items: 3 × the quality's shard value */
export const shardSynthCost = (q: Quality) => 3 * qDef(q).shards;
export function synthesizeShards(save: SaveData, quality: Quality, slot: Slot, rng: Rng) {
  const cost = shardSynthCost(quality), rate = G().common.synthRates[quality];
  if (rate === undefined) return { ok: false as const, why: '这个品质已经是最高了' };
  if (itemCount('shard_' + quality) < cost) return { ok: false as const, why: '碎片不够' };
  return finishSynth(save, slot, quality, rate!, rng, () => addItem('shard_' + quality, -cost), () => {
    const lost = Math.round(cost * cfg().synthLoss);
    addItem('shard_' + quality, -lost);
    return String(lost);
  });
}
function finishSynth(save: SaveData, slot: Slot, q: Quality, rate: number, rng: Rng, consume: () => void, lose: () => string) {
  if (rng.chance(rate)) {
    consume();
    const bases = Object.values(G().common.equipment).filter(e => e.slot === slot);
    const base = rng.pick(bases).id, next = QUALITIES[qIndex(q) + 1];
    const e: EquipInstance = { uid: nextUid('e'), base, quality: next, enhance: 0, affixes: [] };
    e.affixes = rollAffixes(e, rng);
    save.inventory.equipment.push(e);
    return { ok: true as const, success: true, rate, item: e };
  }
  return { ok: true as const, success: false, rate, lost: lose() };
}
