/* Shops, the bag and the hero sheet: buying with gold or study points, selling, equipping, using
   items outside battle, skill loadout, pets (GDD §7–§9). Nothing here is sold for real money. */
import { cfg, G } from '../data/content';
import type { EquipSlot } from '../data/types';
import { addItem, itemCount, type SaveData } from './save';
import { baseSlot, SLOTS } from '../stats/stats';
import { equipLevel, givePet, newEquip } from './adventure';
import { makeRng } from '../rng';
import { gateMet, rankIdx } from '../learn/engine';
import { drinkOutside } from './vitals';
import type { Rng } from '../rng';

export type Currency = 'gold' | 'points';
export function priceOf(entry: string): { gold: number; points: number } {
  if (entry.startsWith('equip:')) return { gold: G().common.equipment[entry.slice(6)].price, points: 0 };
  const it = G().common.items[entry];
  return { gold: it.price, points: it.points };
}
export function buy(save: SaveData, entry: string, cur: Currency, rng: Rng, n = 1) {
  const p = priceOf(entry), cost = p[cur] * n;
  if (!p[cur]) return { ok: false as const, why: cur === 'gold' ? '这个不能用金币买' : '这个不能用学识积分买' };
  if (save.currencies[cur] < cost) return { ok: false as const, why: cur === 'gold' ? '金币不够' : '学识积分不够' };
  save.currencies[cur] -= cost;
  if (entry.startsWith('equip:')) { const e = newEquip(save, entry.slice(6), 'white', rng); save.inventory.equipment.push(e); return { ok: true as const, equip: e }; }
  addItem(entry, n);
  return { ok: true as const };
}
export const sellPrice = (save: SaveData, uid: string) => {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return 0;
  const q = G().common.qualities.findIndex(x => x.id === e.quality);
  return Math.round(G().common.equipment[e.base].price * 0.3 * (1 + q) * (1 + e.enhance * 0.2));
};
export function sell(save: SaveData, uid: string) {
  if (Object.values(save.inventory.equipped).includes(uid)) return 0;
  const g = sellPrice(save, uid);
  save.inventory.equipment = save.inventory.equipment.filter(x => x.uid !== uid);
  save.currencies.gold += g;
  return g;
}

/* ---- equipment ---- */
export function equipCheck(save: SaveData, uid: string) {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false, why: '找不到' };
  const need = equipLevel(e.base);
  if (save.adventure.level < need) return { ok: false, why: `要冒险等级 ${need} 级才能穿（你现在 ${save.adventure.level} 级）` };
  return { ok: true, why: '' };
}
export function equip(save: SaveData, uid: string) {
  const chk = equipCheck(save, uid);
  if (!chk.ok) return chk;
  const e = save.inventory.equipment.find(x => x.uid === uid)!;
  const slot = G().common.equipment[e.base].slot;
  const slots = SLOTS.filter(s => baseSlot(s) === slot);
  const target: EquipSlot = slots.find(s => !save.inventory.equipped[s]) ?? slots[0];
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
    if (save.skills.owned[skill]) return { ok: false, why: '已经学会了' };
    const sk = G().common.skills[skill];
    if (save.rank < rankIdx(sk.unlockRank)) return { ok: false, why: `需要魔法阶位「${G().common.ranks[rankIdx(sk.unlockRank)].name}」` };
    addItem(id, -1); save.skills.owned[skill] = 1;
    return { ok: true, why: `学会了「${sk.name}」` };
  }
  if (it.kind === 'egg') {
    const pet = G().common.pets[String(it.value.pet)];
    if (!gateMet(save, pet.require)) return { ok: false, why: '还孵不出来：' + (pet.require ? `需要掌握 ${pet.require.mastered} 个相关知识` : '') };
    if (save.pets.some(p => p.base === pet.id)) return { ok: false, why: '已经有这只宠物了' };
    addItem(id, -1); givePet(save, pet.id, undefined, rng); // a hatched pet gets its own random aptitude
    return { ok: true, why: `${pet.name} 孵出来了！` };
  }
  if (it.kind === 'potion' || it.kind === 'refill') { addItem(id, -1); return { ok: true, why: drinkOutside(save, id) }; }
  return { ok: false, why: '这个物品不能直接用' };
}

/* ---- skills ---- */
export const loadoutMax = (save: SaveData) => Math.min(cfg().loadoutMax, save.skills.slots);
export function toggleLoadout(save: SaveData, skill: string) {
  const l = save.skills.loadout;
  if (l.includes(skill)) { if (l.length > 1) l.splice(l.indexOf(skill), 1); return true; }
  if (l.length >= loadoutMax(save) || !save.skills.owned[skill]) return false;
  l.push(skill); return true;
}
export const skillUpCost = (save: SaveData, skill: string) => G().common.skills[skill].pointsPerLevel * (save.skills.owned[skill] ?? 1);
/** skill levels: +8% power each (applied in battle via skillPower) */
export function upgradeSkill(save: SaveData, skill: string) {
  const cost = skillUpCost(save, skill);
  if (!save.skills.owned[skill] || save.currencies.points < cost) return false;
  save.currencies.points -= cost; save.skills.owned[skill]++;
  return true;
}
export const skillPowerMul = (level: number) => 1 + 0.08 * (level - 1);

/* ---- pets ---- */
export function evolveCheck(save: SaveData, uid: string) {
  const p = save.pets.find(x => x.uid === uid);
  if (!p) return { ok: false, why: '' };
  const d = G().common.pets[p.base];
  if (!d.evolvesTo) return { ok: false, why: '已经是最终形态' };
  if (p.level < d.evolveLevel) return { ok: false, why: `需要宠物 ${d.evolveLevel} 级` };
  if (!gateMet(save, d.require)) return { ok: false, why: '学识不够' };
  return { ok: true, why: '' };
}
export function evolve(save: SaveData, uid: string) {
  if (!evolveCheck(save, uid).ok) return false;
  const p = save.pets.find(x => x.uid === uid)!;
  p.base = G().common.pets[p.base].evolvesTo;
  return true;
}
