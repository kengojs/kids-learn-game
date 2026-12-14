/* PK 挑战榜 (GDD §12.3.3): the child fights a copy of another player's hero and that player's 首发 pet. The copy is run
   by the game, not by its owner: every turn the hero casts its strongest attacking skill and the pet its strongest pet
   skill (a plain attack when it has none), with no mana and no potions to worry about. Both start at full HP.
   The opponent is built on the server from the other player's save (pkFighter) and handed to the device with the
   battle ticket, so the device never sees another child's save. A win adds PK points (pkGain); a loss takes none away.
   No Phaser dependency. */
import { cfg, G } from '../data/content';
import type { BattleDef, Element, Intent, MonsterDef, SkillDef, Stats } from '../data/types';
import { heroStats, petInstStats, weaponType } from '../stats/stats';
import { heroLook, type SaveData } from '../progress/save';
import { petName } from '../progress/pets';
import { featureOpen } from '../progress/features';
import { petSkillIds } from '../progress/classes';
import type { Rng } from '../rng';
import { createBattle, makeParty, ME, hitsFoes, type Battle, type Unit } from './battle';

/** one fighter of the opponent's side, as the server sends it */
export interface PkUnit {
  /** picture id: the hero's look (+ `@weapon`), or the pet's species */
  id: string; name: string; emoji: string; element: Element; level: number; maxHp: number; stats: Stats;
  /** the move it repeats every turn */
  move: Intent;
}
/** the opponent: who it is (for the rank and the result), the hero, and its 首发 pet (none when it has no pets) */
export interface PkFighter { playerId: string; name: string; level: number; score: number; hero: PkUnit; pet: PkUnit | null }
/** a player's PK record (in `online`, written only by the server's actions): points, wins / losses, today's fights */
export interface PkRecord { score: number; wins: number; losses: number; day: number; today: number }

/** the PK numbers (config key `pk`): opening level, fights a day, points for a win */
export const pkCfg = () => ({ unlockLevel: 5, dailyMax: 10, winBase: 10, winMin: 5, winMax: 20, winGap: 0.1, ...(cfg().pk ?? {}) });
/** this save's PK record (zeros when it has never fought one) */
export const pkOf = (s: SaveData): PkRecord => ({ score: 0, wins: 0, losses: 0, day: 0, today: 0, ...(s.online?.pk ?? {}) });
/** PK fights left today */
export const pkLeft = (s: SaveData, day: number) => { const r = pkOf(s); return Math.max(0, pkCfg().dailyMax - (r.day === day ? r.today : 0)); };
/** is the PK board open for this hero: its storybook is finished (GDD §2.4, progress/features.ts) */
export const pkOpen = (s: SaveData) => featureOpen(s, 'pk');

/** points for beating an opponent: winBase + winGap × (their points − mine), kept within winMin..winMax
 *  @example pkGain(100, 200) // 10 + 0.1 × 100 = 20 */
export function pkGain(mine: number, theirs: number) {
  const c = pkCfg();
  return Math.round(Math.max(c.winMin, Math.min(c.winMax, c.winBase + c.winGap * (theirs - mine))));
}

/** the move a skill becomes when the game casts it: power, one or all targets, hits and touches, and its element */
function skillMove(s: SkillDef): Intent {
  const eff = (k: string) => s.effects.find(e => e.kind === k);
  const burn = eff('burn'), stun = eff('stun'), weaken = eff('atkDown'), multi = eff('multi')?.value ?? 1;
  const crit = eff('crit'), combo = eff('combo'), shield = eff('shield');
  return {
    kind: 'skill', name: s.name, power: s.power, weight: 1, all: s.target === 'all', ...(s.target === 'two' || s.target === 'three' ? { two: true } : {}), element: s.element, spell: s.element !== 'none',
    ...(multi > 1 ? { hits: Math.round(multi) } : {}), ...(eff('pierce') ? { pierce: eff('pierce')!.value } : {}),
    ...(burn ? { burn: burn.value, burnTurns: burn.turns ?? 2, chance: burn.chance } : {}),
    ...(stun ? { stun: stun.chance ?? 1 } : {}), ...(weaken ? { weaken: weaken.value, ...(weaken.chance !== undefined ? { weakenChance: weaken.chance } : {}) } : {}),
    ...(crit ? { crit: crit.value } : {}), ...(combo ? { combo: combo.value } : {}), ...(shield ? { shield: shield.value, shieldTurns: shield.turns ?? 2 } : {}),
  };
}
const attacks = (s: SkillDef) => hitsFoes(s) && s.power > 0;
/** the strongest attacking skill: the highest power (a tie: the dearer one) */
const strongest = (list: SkillDef[]) => list.filter(attacks).sort((a, b) => b.power - a.power || b.mpCost - a.mpCost)[0] ?? null;

/** the hero's strongest skill it can cast in a fight: its loadout, the class allows it, the weapon fits; skill level
    and school sets counted (makeParty's numbers). null = no attacking skill (it then just attacks) */
export function strongestHeroSkill(save: SaveData): SkillDef | null {
  const { party } = makeParty(save, 'pk');
  return strongest(party.skills.filter(s => !s.weapon || s.weapon === party.weapon));
}
/** the pet a player fights with by default: the 首发 pet, else its highest-level one */
export const defaultPet = (save: SaveData) => save.pets.find(p => p.uid === save.activePet) ?? [...save.pets].sort((a, b) => b.level - a.level)[0] ?? null;

/** the opponent built from another player's save (server side): full HP, the hero's strongest skill, the 首发 pet with
    its strongest pet skill */
export function pkFighter(save: SaveData, playerId: string): PkFighter {
  const hs = heroStats(save), wt = weaponType(save), avatar = G().common.avatars.find(a => a.id === save.profile?.avatar);
  const hk = strongestHeroSkill(save);
  const hero: PkUnit = {
    id: heroLook(save) + (wt === 'staff' ? '' : '@' + wt), name: save.profile?.heroName ?? '勇者', emoji: avatar?.emoji ?? '🧒', element: 'none',
    level: save.adventure.level, maxHp: hs.hp, stats: hs, move: hk ? skillMove(hk) : { kind: 'attack', power: 1, weight: 1 },
  };
  const p = defaultPet(save);
  let pet: PkUnit | null = null;
  if (p) {
    const ps = petInstStats(p), pk = strongest(petSkillIds(p.base).map(id => G().common.skills[id]));
    pet = { id: p.base, name: petName(p), emoji: ps.def.emoji, element: ps.def.element, level: p.level, maxHp: ps.stats.hp, stats: ps.stats,
      move: pk ? skillMove(pk) : { kind: 'attack', power: cfg().petAttackPower, weight: 1 } };
  }
  return { playerId, name: hero.name, level: hero.level, score: pkOf(save).score, hero, pet };
}

/** an opponent unit on the enemy side: a monster to the battle rules, whose only move is `u.move` */
function enemyOf(b: Battle, u: PkUnit, role: 'hero' | 'pet'): Unit {
  const m: MonsterDef = { id: u.id, name: u.name, emoji: u.emoji, element: u.element, level: u.level, stats: { ...u.stats, hp: u.maxHp }, res: {},
    intents: [u.move], drops: [], exp: 0, gold: 0, boss: false, phase2At: 0, desc: role };
  return { key: `pk:${role}#${b.seq++}`, id: u.id, side: 'enemy', role: 'monster', owner: 'enemy', name: u.name, emoji: u.emoji, element: u.element, level: u.level,
    maxHp: u.maxHp, hp: u.maxHp, maxMp: 0, mp: 0, stats: { ...u.stats }, monster: m,
    shield: 0, shieldTurns: 0, stun: 0, defUp: 0, defUpTurns: 0, defBuff: 0, guard: false, atkDown: 0, atkDownTurns: 0, burn: 0, burnTurns: 0, spdUp: 0, spdUpTurns: 0, resUp: 0, resUpTurns: 0, defDown: 0, defDownTurns: 0, sleep: 0, confuse: 0, charged: 0, intent: u.move, aim: '', phase: 1, alive: true, cd: 0 };
}

/** the PK fight: my party at full HP and MP with no potions (both sides fight bare), against the opponent's hero and pet */
export function pkBattle(save: SaveData, f: PkFighter, rng: Rng): Battle {
  const def: BattleDef = { id: 'pk', name: `⚔️ PK：${f.name}`, waves: [[]], recLevel: 0, recRank: '', tutorial: '', firstReward: {}, reward: {}, repeatable: true, field: false };
  const b = createBattle(save, def.id, rng, [], { def, floor: 0 });
  delete b.dungeon; // not a 地宫 fight: no floor scaling, no cave
  for (const a of b.allies) { a.hp = a.maxHp; a.mp = a.maxMp; }
  for (const p of b.parties) { for (const u of Object.values(p.pets)) { u.hp = u.maxHp; u.mp = u.maxMp; u.alive = true; } p.items = {}; }
  b.enemies = [enemyOf(b, f.hero, 'hero'), ...(f.pet ? [enemyOf(b, f.pet, 'pet')] : [])];
  // the first aim, as rollIntent would: a pet now and then, else the hero
  const heroKey = b.allies.find(a => a.role === 'hero')?.key ?? '', pets = b.allies.filter(a => a.role === 'pet');
  for (const e of b.enemies) e.aim = pets.length && rng.chance(cfg().petAimChance) ? rng.pick(pets).key : heroKey;
  return b;
}
export { ME };
