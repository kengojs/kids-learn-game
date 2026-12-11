/* HP and MP that last between battles (GDD §5.6).
   A battle starts with what the hero and the pets had when the last one ended; nothing refills by itself, except:
     - a level-up fills that one (the hero, or the pet that levelled);
     - below hero level `blessLevel` the 新手祝福 fills everyone after every battle;
     - from then on the 回春葫芦 does: drinking one stores `pool` points, and after each battle the store fills
       the hero, then the pets, HP before MP (HP and MP share the store) until it runs dry.
   A unit that fell in battle wakes up afterwards with `faintHp` of its HP, so nobody starts a fight at 0. */
import { cfg, G } from '../data/content';
import { heroStats, petInstStats } from '../stats/stats';
import type { PetInstance, SaveData } from './save';
import type { Battle } from '../battle/battle';

export interface Vit { hp: number; mp: number }
/** a pet's max MP: its own 魔力 from the table (every pet now has one; 魔法 and 辅助 pets have more than the old
 *  cfg.petMpBase + petMpPerLevel × (level − 1) formula, which is kept only as a floor for a table without 魔力) */
export const petMaxMp = (p: PetInstance) => Math.max(
  Math.round(cfg().petMpBase + cfg().petMpPerLevel * (p.level - 1)),
  Math.round(petInstStats(p).stats.mp ?? 0),
);
export const heroMax = (save: SaveData): Vit => { const s = heroStats(save); return { hp: s.hp, mp: s.mp }; };
export const petMax = (p: PetInstance): Vit => ({ hp: petInstStats(p).stats.hp, mp: petMaxMp(p) });

const fit = (v: Vit | null | undefined, max: Vit): Vit =>
  v ? { hp: Math.max(1, Math.min(max.hp, Math.round(v.hp))), mp: Math.max(0, Math.min(max.mp, Math.round(v.mp))) } : { ...max };
/** HP/MP right now (a missing record = full) */
export const heroNow = (save: SaveData) => fit(save.adventure.vit, heroMax(save));
export const petNow = (p: PetInstance) => fit(p.vit, petMax(p));

export const blessed = (save: SaveData) => save.adventure.level < cfg().blessLevel;
export function fillAll(save: SaveData) { save.adventure.vit = null; for (const p of save.pets) delete p.vit; }

export interface AfterBattle { blessed: boolean; poolUsed: number; poolLeft: number; hero: Vit; pets: { uid: string; vit: Vit }[] }

/** writes this player's HP/MP back into the save when a battle ends (won, lost or fled), then refills */
export function afterBattle(save: SaveData, b: Battle, owner = 'me'): AfterBattle {
  const party = b.parties.find(p => p.owner === owner);
  const keep = (hp: number, mp: number, alive: boolean, max: Vit): Vit =>
    ({ hp: alive && hp > 0 ? hp : Math.max(1, Math.round(max.hp * cfg().faintHp)), mp });
  if (party) {
    const h = b.allies.find(u => u.key === party.hero);
    if (h) save.adventure.vit = keep(h.hp, h.mp, h.alive, { hp: h.maxHp, mp: h.maxMp });
    for (const uid of party.bag) {
      const u = party.pets[uid], p = save.pets.find(x => x.uid === uid);
      if (u && p) p.vit = keep(u.hp, u.mp, u.alive, { hp: u.maxHp, mp: u.maxMp });
    }
  }
  const res: AfterBattle = { blessed: blessed(save), poolUsed: 0, poolLeft: save.adventure.pool, hero: heroNow(save), pets: [] };
  if (res.blessed) fillAll(save);
  else {
    // the gourd's store: hero first, then the active pet, then the rest
    const order = [...save.pets].sort((x, y) => (x.uid === save.activePet ? -1 : y.uid === save.activePet ? 1 : 0));
    const draw = (now: Vit, max: Vit): Vit => {
      const out = { ...now };
      for (const k of ['hp', 'mp'] as const) {
        const add = Math.min(max[k] - out[k], save.adventure.pool);
        if (add > 0) { out[k] += add; save.adventure.pool -= add; res.poolUsed += add; }
      }
      return out;
    };
    save.adventure.vit = draw(heroNow(save), heroMax(save));
    for (const p of order) p.vit = draw(petNow(p), petMax(p));
    res.poolLeft = save.adventure.pool;
  }
  res.hero = heroNow(save);
  res.pets = save.pets.map(p => ({ uid: p.uid, vit: petNow(p) }));
  return res;
}

/** the short status line shown around the village: HP/MP now, and the blessing or the gourd's store */
export function vitLine(save: SaveData) {
  const n = heroNow(save), m = heroMax(save);
  const tail = blessed(save) ? `🌟新手祝福（${cfg().blessLevel}级前战后回满）` : save.adventure.pool > 0 ? `🍯恢复力 ${save.adventure.pool}` : '🍯回春葫芦用完了';
  return `❤️ ${n.hp}/${m.hp}　🔷 ${n.mp}/${m.mp}　${tail}`;
}

/** what a potion does (items `value{}`, GDD §6.4): heal / mp = the share of max HP / MP it gives back, cure = clears
   点燃、眩晕、攻击降低, pool = the 回春葫芦's store. In a fight a pet's heal potion also wakes a fallen hero (battle.ts) */
export interface PotionEffect { heal?: number; mp?: number; cure?: number; pool?: number }
/** the effect of item `id` (empty for anything that is not a potion) */
export const potionOf = (id: string): PotionEffect => (G().common.items[id]?.value ?? {}) as PotionEffect;
/** a cure only does something in a battle, so the bag will not use it */
export const battleOnly = (id: string) => !!potionOf(id).cure;

/** a potion drunk from the bag: heals the hero and the active pet */
export function drinkOutside(save: SaveData, id: string) {
  const v = potionOf(id);
  if (v.pool) { save.adventure.pool += v.pool; return `恢复力 +${v.pool}（现在共 ${save.adventure.pool}）`; }
  const pet = save.pets.find(p => p.uid === save.activePet);
  const heal = (now: Vit, max: Vit): Vit => ({ hp: Math.min(max.hp, now.hp + Math.round(max.hp * (v.heal ?? 0))), mp: Math.min(max.mp, now.mp + Math.round(max.mp * (v.mp ?? 0))) });
  save.adventure.vit = heal(heroNow(save), heroMax(save));
  if (pet) pet.vit = heal(petNow(pet), petMax(pet));
  return v.heal && v.mp ? '体力和魔力都回复了' : v.heal ? '体力回复了' : '魔力回复了';
}
