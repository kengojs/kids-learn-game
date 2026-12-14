/* Magic chests in exploration scenes (GDD §10.4.1): the rules, kept apart from the drawing so they can be tested.
   Each scene has cfg.chestMin–chestMax chests (the count comes from the scene id, so a scene always has the same
   number), set down on free ground by chestSpots. A right answer to a learning question opens one: it gives a piece
   of equipment of a random quality (cfg.chestQuality) for the next slot in cfg.chestSlots (round and round, one
   count for all books: save.chests), at the best level not above this book's top recommended level. Each chest
   opens once (a region flag). */
import { G, cfg, region } from '../core/data/content';
import type { ExploreDef, Quality, Slot } from '../core/data/types';
import { regionState, type SaveData, type EquipInstance } from '../core/progress/save';
import { newEquip, dropSetEquip } from '../core/forge/forge';
import { weaponType } from '../core/stats/stats';
import type { Rng } from '../core/rng';

/** the region flag of one chest, e.g. `chest:dry_hill:0` */
export const chestKey = (exploreId: string, i: number) => `chest:${exploreId}:${i}`;

/** a small stable hash of a string (FNV-1a), so a scene's chest count and spots never change */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** how many chests the scene has: cfg.chestMin–chestMax, picked by the scene id
 *  @example chestCount('dry_hill') // 2 or 3, the same every time */
export function chestCount(exploreId: string) {
  const { chestMin: lo, chestMax: hi } = cfg();
  return lo + (hash(exploreId) % (hi - lo + 1));
}

/** the ground chests may stand on (the scene is 1280 × 800: sky above ~y 380, the step panel from y 620). A choose or
    spell step's buttons may cover a chest for that step; it can be opened in any find step. */
const AREA = { x0: 110, x1: 1170, y0: 400, y1: 570, step: 15 };
/** how far a chest's centre stays from an object's edge, and the chest's own radius */
const CLEAR = 40, CHEST_R = 46;

/** where the scene's `n` chests stand: one at a time, each on the grid point farthest from every object and every
    chest already placed (ties: the first in reading order), so they sit on free ground and spread out */
export function chestSpots(def: ExploreDef, n: number): { x: number; y: number }[] {
  const blocks = def.objects.map(o => ({ x: o.x, y: o.y, r: (o.box ? Math.max(o.box[0], o.box[1]) : (o.size ?? 60) * (o.hidden ? 1.5 : 1)) / 2 }));
  const out: { x: number; y: number }[] = [];
  for (let k = 0; k < n; k++) {
    let best: { x: number; y: number; d: number } | null = null;
    for (let y = AREA.y0; y <= AREA.y1; y += AREA.step) for (let x = AREA.x0; x <= AREA.x1; x += AREA.step) {
      let d = Infinity;
      for (const b of blocks) d = Math.min(d, Math.hypot(x - b.x, y - b.y) - b.r - CLEAR - CHEST_R);
      for (const c of out) d = Math.min(d, (Math.hypot(x - c.x, y - c.y) - 2 * CHEST_R) * 0.5); // chests may stand closer to each other than to objects
      if (!best || d > best.d) best = { x, y, d };
    }
    out.push({ x: best!.x, y: best!.y });
  }
  return out;
}

/** has this chest been opened? */
export const chestOpened = (regionId: string, exploreId: string, i: number) => !!regionState(regionId).flags[chestKey(exploreId, i)];

/** the slot the next chest gives: cfg.chestSlots[save.chests % length] */
export const nextChestSlot = (save: SaveData): Slot => { const o = cfg().chestSlots; return o[(save.chests ?? 0) % o.length]; };

/** the equipment base a chest in this region gives for `slot`: the highest level not above the book's top
    recommended level (legendaries left out); a weapon of the hero's weapon type when there is one, else of any type.
    Nothing low enough: the lowest of the slot. */
export function chestBase(save: SaveData, regionId: string, slot: Slot = nextChestSlot(save)): string {
  const L = region(regionId).recLevel[1];
  const all = Object.values(G().common.equipment).filter(e => e.slot === slot && e.quality === 'white');
  const best = (list: typeof all) => list.filter(e => e.level <= L).sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1))[0];
  const own = slot === 'weapon' ? all.filter(e => e.wtype === weaponType(save)) : all;
  const pick = best(own) ?? best(all) ?? [...all].sort((a, b) => a.level - b.level || (a.id < b.id ? -1 : 1))[0];
  return pick.id;
}

/** a chest never hands over a white copy of a piece the hero already wears: it comes green instead (2026-12-15
 *  playtest: three right answers gave the same white 木剑 that was in hand) */
function notWornWhite(save: SaveData, e: EquipInstance, rng: Rng): EquipInstance {
  if (e.quality !== 'white') return e;
  const worn = Object.values(save.inventory.equipped).some(uid => uid && save.inventory.equipment.find(x => x.uid === uid)?.base === e.base);
  return worn ? newEquip(save, e.base, 'green', rng) : e;
}
/** a chest's quality roll (cfg.chestQuality weights) */
export const chestQuality = (rng: Rng): Quality =>
  rng.weighted(Object.entries(cfg().chestQuality).map(([q, weight]) => ({ q: q as Quality, weight: weight ?? 0 }))).q;

/** open a chest after a right answer: the next slot's piece goes into the bag, the chest is marked open and the
    count moves on. Already open (or not one of the scene's chests): null, nothing changes. A gem that came along
    (cfg.gemDropRate) is put in the bag too and its id written to `out.gem`, so the scene can show it. */
export function openChest(save: SaveData, regionId: string, exploreId: string, i: number, rng: Rng, out: { gem?: string } = {}): EquipInstance | null {
  if (i < 0 || i >= chestCount(exploreId) || chestOpened(regionId, exploreId, i)) return null;
  const L = region(regionId).recLevel[1], slot = nextChestSlot(save);
  const e = notWornWhite(save, dropSetEquip(save, L, slot, rng) ?? newEquip(save, chestBase(save, regionId, slot), chestQuality(rng), rng), rng);
  if (rng.chance(cfg().gemDropRate)) {
    const gems = Object.keys(G().common.gems);
    if (gems.length) { const id = rng.pick(gems); save.inventory.items[id] = (save.inventory.items[id] ?? 0) + 1; out.gem = id; }
  }
  save.inventory.equipment.push(e);
  regionState(regionId).flags[chestKey(exploreId, i)] = true;
  save.chests = (save.chests ?? 0) + 1;
  return e;
}

/** the magic chest of a new 故事屋 ending (GDD §10.17): like a scene chest of the region the hero is in (its next slot,
    quality roll, set and gem chances), but tied to no scene. */
export function openTaleChest(save: SaveData, rng: Rng, out: { gem?: string } = {}): EquipInstance {
  const regionId = G().regions.some(r => r.id === save.currentRegion) ? save.currentRegion : G().regions[0].id;
  const L = region(regionId).recLevel[1], slot = nextChestSlot(save);
  const e = notWornWhite(save, dropSetEquip(save, L, slot, rng) ?? newEquip(save, chestBase(save, regionId, slot), chestQuality(rng), rng), rng);
  if (rng.chance(cfg().gemDropRate)) {
    const gems = Object.keys(G().common.gems);
    if (gems.length) { const id = rng.pick(gems); save.inventory.items[id] = (save.inventory.items[id] ?? 0) + 1; out.gem = id; }
  }
  save.inventory.equipment.push(e);
  save.chests = (save.chests ?? 0) + 1;
  return e;
}
