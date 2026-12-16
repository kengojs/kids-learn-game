/* Battle state machine (GDD §5), separate from the screen so it can run in tests.
   Team battle: each player brings a party — a hero plus one pet on the field (others wait on the bench).
   A round:
     1. beginRound: statuses tick, then the acting order for this round is rolled
        (speed × a small random wobble, shown to the child before choosing).
     2. The player gives one command to the hero (skill / potion / summon) and one to the pet
        (attack / pet skill / potion / defend / swap in another pet), each with a target. Hero and pet share the bag.
     3. A hero skill or a potion (from the hero or the pet) needs the round's question — one question a round: right =
        everyone does what they were told; wrong = it fizzles (the potions stay in the bag) and that player's hero AND
        pet only defend this round (their other commands are dropped).
     4. runRound: every living unit acts in the rolled order. Defend works from the start of the round.
   Skills have no cooldowns: hero skills cost the hero's MP, pet skills the pet's own MP (both regain mpRegen a round).
   HP and MP come in from the save and go back to it afterwards (progress/vitals.ts).
   Enemies show their next intent and whom they aim at, so the child can answer it.
   Physical and spell (GDD §5.3): the plain attack, counters and weapon skills use the physical crit / combo / pierce (破防:
   ignore part of the defence) / splash (溅射: a single-target hit may also hurt the target's side for 溅射伤害 of the damage);
   element skills use the spell crit / combo and their element's 穿透 (ignore part of that resistance), never pierce or splash.
   Passives from stats: counter (反击, single-target hits only), lifesteal (吸血), streak (答对连击: the hero hits harder for each right answer in a
   row, up to streakMax), turn shield (每回合护盾: a small shield at every round start), all-resist (全抗性: added to every element).
   A weapon's spread (dmg_spread) widens the ±5% wobble into its damage range.
   Damage: power × atk × atk / (atk + def × (1 − pierce)) × counter × (1 + dmg_el) × (1 − res_el × (1 − pen_el)) × crit × 0.95–1.05.
   Parties are keyed by owner, so friends can join later as extra parties without changing the rules. */
import { cfg, G, findBattle, findMonster } from '../data/content';
import type { BattleDef, Element, Intent, MonsterDef, SkillDef, Stats, WeaponType } from '../data/types';
import { floorMonster, scaleMonster } from '../progress/dungeon';
import { challengeMonster, helperMechs, helpersPerCall, enemyCap, callsThisRound, bossCfg, tierOf, MECH_INFO, type Challenge, type MechId } from './challenge';
import { counter, heroStats, monsterStats, petInstStats, setSkillBonus, wornBases, weaponType, setAffixEffects, setAffixProgress, wornPieces } from '../stats/stats';
import { heroAvatar, heroLook, type SaveData } from '../progress/save';
import { heroNow, petMaxMp, petNow, potionOf } from '../progress/vitals';
import type { Rng } from '../rng';
import { petName } from '../progress/pets';
import { petSkillIds, usableClass } from '../progress/classes';
import { titleBonus } from '../progress/titles';
import { supportAmount } from './support';

export interface Unit {
  key: string; id: string; side: 'ally' | 'enemy'; role: 'hero' | 'pet' | 'monster'; owner: string;
  name: string; emoji: string; element: Element; level: number;
  maxHp: number; hp: number; maxMp: number; mp: number; stats: Stats;
  shield: number; shieldTurns: number; stun: number; defUp: number; guard: boolean;
  atkDown: number; atkDownTurns: number; burn: number; burnTurns: number;
  /** 加速 (spdUp): a share added to the speed this unit acts with, for a few rounds */
  spdUp: number; spdUpTurns: number;
  /** 昏睡 / 迷惑（2026-12-12 辅助系）：sleep = 还要睡几回合，睡着时不能行动，受到攻击会提前醒；
   *  confuse 的回合里随机攻击场上的任何人（敌我都不分） */
  sleep: number; confuse: number;
  /** 加防 (defUp, a support pet's order) and 加抗性 (resUp): a raised defence / element resistance for a few rounds;
   *  `defUp` is the defence raise in use (a 防御 command's 1, or the buff); `defBuff` / `defUpTurns` keep the skill's
   *  longer buff apart, so a 防御 command (or a monster's defend) ending puts the buff back instead of wiping it */
  defUpTurns: number; defBuff: number; resUp: number; resUpTurns: number;
  /** 减防 (光 攻破 skills, skills-equipment-v3 §2): a share taken off the defence for a few rounds */
  defDown: number; defDownTurns: number;
  charged: number; intent: Intent | null; aim: string; monster?: MonsterDef; phase: number; shadows?: number; alive: boolean;
  /** a pet's skills: one per form on its evolution path (GDD §8.1); `skill` = the first, kept for old callers */
  skill?: SkillDef; skills?: SkillDef[]; cd: number; uid?: string;
  /** hero look id from the owner's save (`profile.avatar`); used to draw teammates in co-op */
  avatar?: string;
  /** a 陪练勇者 unit (battle/pvp.ts): its moves in a fixed order, repeated; `scriptAt` = the next one */
  script?: Intent[]; scriptAt?: number;
  /** 首领挑战 (battle/challenge.ts): a helper's tricks; `revived` once its 复活 is used, `reviveAt` = the round it stands up */
  mechs?: MechId[]; revived?: boolean; reviveAt?: number;
  /** 铁壁肩甲 (shield_reflect): what the shield up now has soaked so far */
  soak?: number;
}
/** kept for older imports */
export type Fighter = Unit;
export interface Party {
  owner: string; hero: string; pet: string | null;
  pets: Record<string, Unit>; // every pet brought, by uid; hp is kept while it waits on the bench
  bag: string[]; entered: string[]; summons: number;
  /** right answers in a row this battle (答对连击) */
  streak: number;
  skills: SkillDef[]; items: Record<string, number>;
  /** the type of weapon the hero holds: weapon skills (剑技、锤技…) need the matching one */
  weapon: WeaponType;
  /** the worn legendaries' play effects (GDD §7, equipment `effectId` + `effectParams`) */
  legendary: { id: string; params: Record<string, number> }[];
  /** the worn 套装词条 effects (equipment 3.0 §6): 4-piece ctrl_turn, 6-piece effects (element ones as aftershock_<el>),
      with their tier's params (stats.ts setAffixEffects) */
  setFx: Record<string, Record<string, number>>;
  /** 永恒之心 (last_stand) used this fight */
  lastStand?: boolean;
  /** 七彩法珠 (weak_chain): the element that last hit a weak spot; the next skill of another element hits harder */
  weakNext?: Element;
  chime?: Element[];
}
export type BEvent =
  /** combo: 0 = the attack itself (every 多段 hit too), 1, 2 … = which combo attack this blow is */
  | { k: 'hit'; from: string; to: string; amount: number; crit: boolean; combo: number; counter: number; pierce: boolean; absorbed: number; element: Element; skill: string }
  | { k: 'fizzle'; who: string; skill: string; item?: string } | { k: 'shield'; to: string; amount: number } | { k: 'heal'; to: string; amount: number; why?: 'lifesteal' }
  | { k: 'mp'; to: string; amount: number }
  | { k: 'cure'; to: string } | { k: 'revive'; to: string; amount: number }
  | { k: 'status'; to: string; what: 'stun' | 'burn' | 'atkDown' | 'atkUp' | 'spdUp' | 'defUp' | 'resUp' | 'defDown' | 'resDown' | 'sleep' | 'confuse' | 'defend' | 'charge' | 'howl'; turns?: number }
  | { k: 'stunned'; who: string } | { k: 'asleep'; who: string } | { k: 'confused'; who: string }
  /** 负面抵抗 (debuff_res): a bad state did not land on `who` */
  | { k: 'resist'; who: string }
  /** 永恒之心 (last_stand): `who` took a fatal blow and kept 1 HP */
  | { k: 'endure'; who: string }
  | { k: 'burn'; to: string; amount: number } | { k: 'counter'; who: string }
  | { k: 'die'; who: string } | { k: 'summon'; who: string; by: string } | { k: 'phase'; who: string } | { k: 'wave'; n: number }
  | { k: 'enter'; who: string; by: string } | { k: 'retreat'; who: string } | { k: 'turn'; who: string }
  | { k: 'item'; item: string; to: string } | { k: 'end'; result: 'win' | 'lose' }
  /** a move starts: the screen plays effect `fx` from `who` to `targets`, then the hits that follow land */
  /** tier: the skill's level (1–4; the effect grows with it), absent for plain attacks and monster moves */
  /** skill: the skill's id, so the screen can play that skill's own effect (src/ui/skillfx-spec.ts) */
  | { k: 'cast'; who: string; fx: string; element: Element; targets: string[]; heavy?: boolean; tier?: number; skill?: string };

export interface Battle {
  def: BattleDef; regionId: string; round: number; wave: number;
  /** a 地宫 fight (GDD §5.8): its floor and the level every monster is scaled to */
  dungeon?: { floor: number; level: number; /** 无尽 waves cleared (BattleDef.boost) */ boost?: number };
  allies: Unit[]; enemies: Unit[]; parties: Party[]; order: string[];
  result: null | 'win' | 'lose'; kills: Record<string, number>; seq: number;
  answered: number; correct: number;
  /** a real-time PK fight (GDD §12.3.5, battle/pvp.ts): side A (allies) and side B (enemies) are players (B may be a
      陪练勇者); 韧性 / PK 伤害 count, and the fight ends when one side has nobody standing */
  pvp?: { a: string; b: string };
  /** a PK fight where both sides fell at once (result is then 'lose' but nobody won) */
  draw?: boolean;
  /** 首领挑战 (battle/challenge.ts): the tier and players, the boss's monster id, helpers made so far (for their tricks) */
  challenge?: Challenge; bossId?: string; helpers?: number;
}
export type Command =
  | { kind: 'skill'; skill: string; target?: string }
  | { kind: 'attack'; target?: string }
  | { kind: 'petSkill'; target?: string; skill?: string }
  | { kind: 'defend' }
  | { kind: 'item'; item: string; target?: string }
  | { kind: 'summon'; pet: string };
/** commands for this round, by unit key */
export type Commands = Record<string, Command>;

export const ME = 'me';
const SK = (id: string) => G().common.skills[id];
const C = cfg;
const blank = () => ({ shield: 0, shieldTurns: 0, stun: 0, defUp: 0, defUpTurns: 0, defBuff: 0, guard: false, atkDown: 0, atkDownTurns: 0, burn: 0, burnTurns: 0, spdUp: 0, spdUpTurns: 0, resUp: 0, resUpTurns: 0, defDown: 0, defDownTurns: 0, sleep: 0, confuse: 0, charged: 0, intent: null, aim: '', phase: 1, alive: true, cd: 0 });

/** 小怪 tuning (config battleHelpers), with defaults for older tables */
export const helperCfg = () => ({ midFight: false, start: 1, soloMax: 5, partyMul: 0.8, partyMax: 10, supportChance: 0.3, healPower: 0.12, rallyChance: 0.15, rallyValue: 0.2, ...(C().battleHelpers ?? {}) });

/** 首领抗控 (config bossControl, GDD §5.9): a story or dungeon boss hit by a hero / pet skill is stunned at stunChance × the
 *  skill's chance, burns for burnMul × its share and is weakened by atkDownMul × the 降攻; all 1 when the table has no entry */
export const bossControl = () => ({ stunChance: 1, burnMul: 1, atkDownMul: 1, ...(C().bossControl ?? {}) });

/** the monster as it fights here: in the dungeon lifted to the floor's level (summoned helpers too) */
export const battleMonster = (b: Pick<Battle, 'dungeon' | 'challenge'>, id: string): MonsterDef => (b.dungeon ? floorMonster(id, b.dungeon.floor, b.dungeon.level, b.dungeon.boost ?? 0)
  : b.challenge ? challengeMonster(findMonster(id), b.challenge.tier, scaleMonster) : findMonster(id));
function enemy(b: Battle, id: string, rng: Rng): Unit {
  const m = battleMonster(b, id);
  // monsterStats(m, rng): the table row + the shared base + this fight's random level points (GDD §5.8);
  // the same monster can be attack-heavy one fight and HP-heavy the next, so pass the battle's rng
  const stats = monsterStats(m, () => rng());
  // 首领挑战: a helper gets its tricks, shown after its name
  const mechs = b.challenge && !m.boss && b.bossId ? helperMechs(b.bossId, b.challenge.tier, b.helpers = (b.helpers ?? 0) + 1) : [];
  const name = mechs.length ? `${m.name}${mechs.map(x => MECH_INFO[x].emoji).join('')}` : m.name;
  return { ...blank(), key: `${id}#${b.seq++}`, id, side: 'enemy', role: 'monster', owner: 'enemy', name, emoji: m.emoji, element: m.element, level: m.level,
    maxHp: stats.hp, hp: stats.hp, maxMp: 0, mp: 0, stats, monster: m, ...(mechs.length ? { mechs } : {}) };
}

/** a player's party from their save; `owner` keys it (ME for this device, a friend's id later) */
export function makeParty(save: SaveData, owner: string): { party: Party; hero: Unit; pet: Unit | null } {
  const hs = heroStats(save);
  const avatarId = heroAvatar(save);
  const avatar = G().common.avatars.find(a => a.id === avatarId);
  const hero: Unit = { ...blank(), key: `${owner}:hero`, id: 'hero', side: 'ally', role: 'hero', owner, name: save.profile?.heroName ?? '勇者', emoji: avatar?.emoji ?? '🧒',
    element: 'none', level: save.adventure.level, maxHp: hs.hp, hp: heroNow(save).hp, maxMp: hs.mp, mp: heroNow(save).mp, stats: hs, avatar: heroLook(save) };
  // the active pet first, then up to 3 more from the bag
  const bag = [...save.pets].sort((x, y) => (x.uid === save.activePet ? -1 : y.uid === save.activePet ? 1 : y.level - x.level)).slice(0, 4);
  const pets: Record<string, Unit> = {};
  for (const p of bag) {
    const ps = petInstStats(p), now = petNow(p);
    pets[p.uid] = { ...blank(), key: `${owner}:pet:${p.uid}`, id: p.base, uid: p.uid, side: 'ally', role: 'pet', owner, name: petName(p), emoji: ps.def.emoji,
      element: ps.def.element, level: p.level, maxHp: ps.stats.hp, hp: now.hp, maxMp: petMaxMp(p), mp: now.mp, stats: ps.stats, skill: SK(ps.def.skill), skills: petSkillIds(p.base).map(SK) };
  }
  const first = bag[0] ? pets[bag[0].uid] : null;
  const party: Party = {
    owner, hero: hero.key, pet: first?.key ?? null, pets, bag: bag.map(p => p.uid), entered: first ? [first.uid!] : [], summons: 0, streak: 0,
    // a skill's level (raised with study points) adds cfg.skillLevelPower per level
    skills: save.skills.loadout.map(SK).filter(s => usableClass(save, s)).map(s => {
      const school = setSkillBonus(wornBases(save))[s.school]; // 草原新手套 and PvP sets have no school: nothing
      // + the worn 故事屋 title (GDD §10.17)
      return { ...s, power: s.power * (1 + C().skillLevelPower * ((save.skills.owned[s.id] ?? 1) - 1) + (school?.damage ?? 0) + titleBonus(save)), mpCost: Math.max(0, Math.ceil(s.mpCost * (1 - (school?.manaReduce ?? 0)))) };
    }),
    weapon: weaponType(save),
    legendary: Object.values(save.inventory.equipped).map(uid => save.inventory.equipment.find(e => e.uid === uid)).filter((e): e is NonNullable<typeof e> => !!e).map(e => G().common.equipment[e.base]).filter(e => !!e.effectId).map(e => ({ id: e.effectId!, params: e.effectParams ?? {} })),
    setFx: setAffixEffects(setAffixProgress(wornPieces(save))),
    items: Object.fromEntries(Object.entries(save.inventory.items).filter(([id]) => G().common.items[id]?.kind === 'potion')),
  };
  return { party, hero, pet: first };
}

/** `friends` are extra parties (co-op); the battle itself does not care how many there are.
 *  `hostOwner` defaults to ME (solo); party battles pass the host's playerId so every party is keyed by playerId. */
export function createBattle(save: SaveData, battleId: string, rng: Rng, friends: { save: SaveData; owner: string }[] = [], dungeon?: { def: BattleDef; floor: number }, hostOwner = ME,
  /** 首领挑战: the fight's own BattleDef (challenge.challengeBattle), in place of the table's */ custom?: BattleDef): Battle {
  const found = dungeon ? { battle: dungeon.def, region: { id: save.currentRegion } } : custom ? { battle: custom, region: findBattle(custom.id).region } : findBattle(battleId);
  const { region } = found;
  // every monster of the fight is on the field from the start (2026-12-03, user: no 第 1 波 / 第 2 波): the table's waves
  // are put together into one (at most 3 monsters in today's tables)
  const battle: BattleDef = found.battle.waves.length > 1 ? { ...found.battle, waves: [found.battle.waves.flat()] } : found.battle;
  const b: Battle = { def: battle, regionId: region.id, dungeon: dungeon ? { floor: dungeon.floor, level: battle.recLevel, boost: battle.boost ?? 0 } : undefined, round: 0, wave: 0, allies: [], enemies: [], parties: [], order: [], result: null, kills: {}, seq: 1, answered: 0, correct: 0 };
  for (const p of [{ save, owner: hostOwner }, ...friends]) {
    const { party, hero, pet } = makeParty(p.save, p.owner);
    b.parties.push(party); b.allies.push(hero);
    if (pet) b.allies.push(pet);
  }
  if (battle.challenge) { b.challenge = { ...battle.challenge }; b.bossId = battle.waves[0].find(id => findMonster(id).boss); b.helpers = 0; }
  b.enemies = battle.waves[0].map(id => enemy(b, id, rng));
  addStartHelpers(b, friends.length + 1, rng);
  // 雷鸣靴 (speed_shield): each hero wearing it starts with a shield of mul × its speed
  for (const p of b.parties) {
    const boots = legend(p, 'speed_shield'), u = unit(b, p.hero);
    if (!boots || !u) continue;
    const shield = Math.round((u.stats.spd ?? 0) * Number(boots.params.mul ?? 2));
    u.shield = Math.max(u.shield, shield);
    u.shieldTurns = Math.max(u.shieldTurns, 3);
    const pet = p.pet && unit(b, p.pet);
    if (pet && pet.alive && boots.params.petShare) {
      pet.shield = Math.max(pet.shield, Math.round(shield * boots.params.petShare));
      pet.shieldTurns = Math.max(pet.shieldTurns, boots.params.petTurns);
    }
  }
  b.enemies.forEach(e => rollIntent(b, e, rng));
  return b;
}

/** 2026-12-12 (user: no calling for help mid-fight, more little monsters from the start; a party meets more monsters):
    every monster that could call a helper brings battleHelpers.start of them now (up to soloMax monsters, a boss
    challenge's cap, or partyMax in a party); a party fight outside the dungeon (the dungeon has its own count,
    partyDungeonBattle) also gets partyMul more of each non-boss monster per extra player. The table's monsters stay first. */
function addStartHelpers(b: Battle, players: number, rng: Rng) {
  if (b.dungeon || b.pvp) return;
  const h = helperCfg(), cap = b.challenge ? enemyCap(b.challenge) : players > 1 ? h.partyMax : Math.max(h.soloMax, C().enemyMax);
  const add = (id: string) => { if (b.enemies.length >= cap) return false; b.enemies.push(enemy(b, id, rng)); return true; };
  if (!h.midFight) {
    for (const e of [...b.enemies]) {
      const id = e.monster?.intents.find(x => x.summon)?.summon;
      if (!id) continue;
      // a boss challenge tier that used to call every few rounds brings one more per tier step instead;
      // a story boss fought alone keeps its old balance (it used to call helpers later, so it starts bare)
      const n = b.challenge ? h.start + Math.max(0, b.challenge.tier) : e.monster?.boss && players < 2 ? 0 : h.start;
      for (let i = 0; i < n; i++) if (!add(id)) break;
    }
  }
  if (players > 1) {
    const plain = b.enemies.filter(e => !e.monster?.boss).map(e => e.id);
    const extra = Math.round(plain.length * (players - 1) * h.partyMul);
    for (let i = 0; i < extra && plain.length; i++) if (!add(plain[i % plain.length])) break;
    // a lone boss with nobody beside it: its helper, if it has one
    if (!plain.length) {
      const id = b.enemies.find(e => e.monster?.boss)?.monster?.intents.find(x => x.summon)?.summon;
      if (id) for (let i = 0; i < players - 1; i++) if (!add(id)) break;
    }
  }
}

/* ---- lookups ---- */
export const living = (b: Battle) => b.enemies.filter(e => e.alive);
export const livingAllies = (b: Battle) => b.allies.filter(a => a.alive);
/** does this skill hit enemies (one, two or all of them)? */
export const hitsFoes = (s: { target: string }) => s.target === 'single' || s.target === 'two' || s.target === 'three' || s.target === 'all';
/** a skill that is cast on a teammate the player picks (队友 / 两个队友) */
export const picksAlly = (s: { target: string }) => s.target === 'ally' || s.target === 'ally2';
/** a 打两个 skill's targets: the chosen one, then one other of `pool` at random (just the one when it stands alone) */
const andOne = <T extends { key: string }>(first: T, pool: T[], rng: Rng) => andMore(first, pool, 1, rng);
/** the chosen one, then up to `n` others of `pool` at random (横扫 3 级 hits three) */
const andMore = <T extends { key: string }>(first: T, pool: T[], n: number, rng: Rng) => {
  const rest = pool.filter(u => u.key !== first.key), out = [first];
  while (out.length <= n && rest.length) out.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
  return out;
};
export const unit = (b: Battle, key: string) => b.allies.find(u => u.key === key) ?? b.enemies.find(u => u.key === key);
export const fighter = unit;
export const partyOf = (b: Battle, owner = ME) => b.parties.find(p => p.owner === owner)!;
export const heroOf = (b: Battle, owner = ME) => unit(b, partyOf(b, owner).hero)!;
/** the pet on the field (alive or just fainted), if any */
export const petOf = (b: Battle, owner = ME) => { const p = partyOf(b, owner); return p.pet ? unit(b, p.pet) : undefined; };
/** pets that could be summoned now */
export const bench = (b: Battle, owner = ME) => { const p = partyOf(b, owner); return p.bag.map(uid => p.pets[uid]).filter(u => u.alive && u.key !== p.pet); };
/** this party's pets that fell this battle (the one on the field and any on the bench): what a 复苏铃 can wake */
export const faintedPets = (b: Battle, owner = ME) => { const p = partyOf(b, owner); return p.bag.map(uid => p.pets[uid]).filter(u => !u.alive); };
export const summonsLeft = (b: Battle, owner = ME) => Math.max(0, C().summonMax - partyOf(b, owner).summons);
export const canSummon = (b: Battle, owner = ME) => summonsLeft(b, owner) > 0 && bench(b, owner).length > 0;
/** a weapon skill needs the matching weapon in hand; magic skills ('' weapon) work with any */
export const weaponOk = (b: Battle, s: SkillDef, owner = ME) => !s.weapon || s.weapon === partyOf(b, owner).weapon;
export function canUse(b: Battle, s: SkillDef, owner = ME) { return weaponOk(b, s, owner) && heroOf(b, owner).mp >= s.mpCost; }
/** a pet's skill by id (or its first one) */
export const petSkill = (u: Unit | undefined, id?: string) => (u?.skills ?? (u?.skill ? [u.skill] : [])).find(s => !id || s.id === id);
export const petSkillReady = (u?: Unit, id?: string) => { const s = petSkill(u, id); return !!u && u.alive && !!s && u.mp >= s.mpCost; };
/** hero skills and potions (hero's or pet's) ask the learning question */
export const needsQuestion = (c?: Command) => c?.kind === 'skill' || c?.kind === 'item';
/** does this party's round ask the question? (the hero's command, or a potion for the pet; and while the hero is
   stunned, any pet attack or skill: the pet never acts for free just because the hero cannot — GDD §5.1, 2026-12-12) */
export const roundAsks = (b: Battle, cmds: Commands, owner = ME) => {
  const p = partyOf(b, owner), pc = p.pet ? cmds[p.pet] : undefined;
  if (needsQuestion(cmds[p.hero]) || pc?.kind === 'item') return true;
  const h = heroOf(b, owner);
  return h.alive && h.stun > 0 && (pc?.kind === 'attack' || pc?.kind === 'petSkill');
};
/** potions of `id` still free this round: the bag minus one already given to the hero or the pet */
export const potionsLeft = (b: Battle, cmds: Commands, id: string, owner = ME, except?: string) => {
  const p = partyOf(b, owner);
  return (p.items[id] ?? 0) - [p.hero, p.pet].filter(k => k && k !== except && cmds[k]?.kind === 'item' && (cmds[k] as { item: string }).item === id).length;
};

/* ---- intents ---- */
function rollIntent(b: Battle, e: Unit, rng: Rng) {
  const m = e.monster;
  if (!m) return; // a player's unit on the other side of a PK fight: its owner gives its orders
  if (e.script?.length) { e.intent = e.script[(e.scriptAt ?? 0) % e.script.length]; e.scriptAt = (e.scriptAt ?? 0) + 1; }
  if (e.charged) { e.intent = { kind: 'attack', power: e.charged, weight: 1, skill: 'heavy' }; return; } // a charged hit keeps its aim
  const phase2 = m.intents.some(i => i.phase === 2);
  let pool = m.intents.filter(i => (e.phase === 2 && phase2 ? i.phase === 2 : !i.phase || i.phase === 1));
  if (!pool.length) pool = m.intents;
  // no calls for help mid-fight (the helpers came at the start)
  const h = helperCfg();
  if (!h.midFight && pool.some(i => i.kind !== 'summon')) pool = pool.filter(i => i.kind !== 'summon');
  if (!e.script?.length) e.intent = rng.weighted(pool);
  // a helper looks after its team (user, 2026-12-12: little monsters heal more): heal the most hurt one, or rally one
  if (!e.script?.length && !m.boss && !b.pvp) {
    const mates = living(b), hurt = mates.filter(x => x.hp < x.maxHp * 0.75).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
    if (hurt && rng.chance(h.supportChance)) { e.intent = { kind: 'heal', power: h.healPower, weight: 1, ally: true }; e.aim = hurt.key; return; }
    const others = mates.filter(x => x.key !== e.key && x.atkDown >= 0);
    if (others.length && rng.chance(h.rallyChance)) {
      const t = others.find(x => x.monster?.boss) ?? rng.pick(others);
      e.intent = { kind: 'howl', power: 0, weight: 1, ally: true, value: h.rallyValue }; e.aim = t.key; return;
    }
  }
  const allies = livingAllies(b), pets = allies.filter(a => a.role === 'pet'), heroes = allies.filter(a => a.role === 'hero');
  const pick = pets.length && (!heroes.length || rng.chance(C().petAimChance)) ? rng.pick(pets) : heroes.length ? rng.pick(heroes) : undefined;
  e.aim = pick?.key ?? '';
}
export function intentText(i: Intent | null) {
  if (!i) return '';
  switch (i.kind) {
    case 'attack': return i.skill === 'heavy' ? `重击 ×${i.power}` : '攻击';
    case 'charge': return '蓄力（下回合重击）';
    case 'howl': return i.ally ? '鼓舞同伴（攻击提高）' : '嚎叫（下回合重击）';
    case 'defend': return '防御（防御翻倍）';
    case 'status': return '削弱（降低攻击）';
    case 'heal': return i.ally ? '治疗同伴' : '回血';
    case 'summon': return '召唤帮手';
    case 'sweep': return '横扫（打所有人）';
    case 'drain': return '吸血攻击（打一个人，自己回血）';
    case 'skill': return `${i.name ?? '技能'}（${skillWords(i)}）`;
  }
}
/** what a skill attack does, in a few words: who it hits, then its touches */
export function skillWords(i: Intent) {
  const who = i.all ? '打所有人' : i.two ? '打两个人' : (i.hits ?? 1) > 1 ? `连打 ${i.hits} 下` : '打一个人';
  const bits = [who, ...(i.pierce ? ['破甲'] : []), ...(i.crit ? ['易暴击'] : []), ...(i.combo ? ['连击'] : []), ...(i.burn ? ['灼烧'] : []), ...(i.stun ? ['击晕'] : []), ...(i.weaken ? ['削弱'] : []), ...(i.drain ? ['吸血'] : []), ...(i.shield ? ['护盾'] : [])];
  return bits.join(' · ');
}
export const intentEmoji = (i: Intent | null) => !i ? '' : i.kind === 'skill' ? (i.all ? '🌪️' : '💥') : i.kind === 'attack' ? (i.skill === 'heavy' ? '💢' : '⚔️') : ({ charge: '⏫', howl: '📣', defend: '🛡️', status: '🌀', heal: '💚', summon: '📯', sweep: '🌪️', drain: '🩸' } as Record<string, string>)[i.kind];
/** does this intent hit someone on our side? (the screen shows "→ name") */
export const intentAims = (i: Intent | null) => !!i && (!!i.ally || i.kind === 'attack' || i.kind === 'status' || i.kind === 'charge' || i.kind === 'howl' || i.kind === 'drain' || (i.kind === 'skill' && !i.all));
function aimOf(b: Battle, e: Unit, rng: Rng) {
  const a = b.allies.find(u => u.key === e.aim && u.alive);
  if (a) return a;
  const heroes = livingAllies(b).filter(u => u.role === 'hero');
  return heroes.length ? rng.pick(heroes) : livingAllies(b)[0];
}

/* ---- damage ---- */
/** anything that can hit or be hit: a battle unit, or plain stats for the menus' estimates */
export interface Combatant { stats: Stats; element: Element; atkDown?: number; defUp?: number; resUp?: number; defDown?: number }
/** damage before crit, combo and the ±5% wobble. `depth` = how much defence is ignored (0 = no pierce);
 *  `pen` = how much of the target's resistance to this element is ignored (a spell's 穿透; resistance below 0 is kept) */
function damageCore(from: Combatant, to: Combatant, power: number, element: Element, depth: number, pen = 0, spell = false) {
  const s = from.stats, d = to.stats;
  // the hero's points (GDD §6.1): 物理攻击 adds to physical hits, 魔法攻击 to spells; everyone else has neither
  const atk = (s.atk + ((spell ? s.matk : s.patk) ?? 0)) * (1 - (from.atkDown ?? 0));
  const def = (d.def ?? 0) * (1 + (to.defUp ?? 0)) * (1 - Math.min(0.9, to.defDown ?? 0));
  const base = power * atk * atk / (atk + def * (1 - depth));
  const ctr = counter(element, to.element);
  // 加抗性 (resUp) adds to the target's resistance; no cap any more (equipment 3.0 §5): at ≥ 100 % a hit does 1 damage
  // (every hit is at least 1), 全抗 itself stops at 70 % (attributes table cap)
  const res = (d['res_' + element] ?? 0) + (element === 'none' ? 0 : (d.res_all ?? 0) + (to.resUp ?? 0));
  const elem = Math.max(0, ctr * (1 + (s['dmg_' + element] ?? 0)) * (1 - (res > 0 ? res * (1 - Math.min(C().pierceCap, pen)) : res)));
  return { base, ctr, elem };
}
/** how far one hit swings either way: ±cfg.spreadMin (5%), or the weapon's wider damage range */
export const spreadOf = (s: Stats) => Math.max(C().spreadMin, s.dmg_spread ?? 0);
/** what one hit will usually do (no crit, no combo): the range of the wobble, and the crit value */
export function expectedDamage(from: Combatant, to: Combatant, power: number, element: Element, pierce = 0, spell = false) {
  const hs = hitStats(from.stats, spell, element);
  const { base, ctr, elem } = damageCore(from, to, power, element, Math.min(C().pierceCap, pierce), hs.pen, spell);
  const v = base * elem, w = spreadOf(from.stats);
  return { lo: Math.max(1, Math.round(v * (1 - w))), hi: Math.max(1, Math.round(v * (1 + w))), crit: Math.max(1, Math.round(v * hs.critDmg)), ctr };
}
/** physical or spell (GDD §5.3): a skill with an element is a spell; the plain attack, counters and weapon skills are physical */
export const isSpell = (skill: { element: Element } | undefined) => !!skill && skill.element !== 'none';
/** the crit, combo and pierce numbers a hit uses: the physical set, or the spell set (spells pierce resistance with
 *  their element's 穿透, never defence, and never splash) */
export function hitStats(s: Stats, spell: boolean, element: Element) {
  return spell
    ? { critRate: s.spell_crit_rate ?? 0, critDmg: s.spell_crit_dmg ?? 1.5, comboRate: s.spell_combo_rate ?? 0, comboCount: s.spell_combo_count ?? 1, pierceRate: 0, pierceDepth: 0, pen: s['pen_' + element] ?? 0, splash: 0 }
    : { critRate: s.crit_rate ?? 0, critDmg: s.crit_dmg ?? 1.5, comboRate: s.combo_rate ?? 0, comboCount: s.combo_count ?? 1, pierceRate: s.pierce_rate ?? 0, pierceDepth: s.pierce_depth ?? 0, pen: 0, splash: s.splash_rate ?? 0 };
}
/** the hero's 答对连击 bonus right now */
export function streakMul(b: Battle, u: Unit) {
  if (u.role !== 'hero') return 1;
  const p = b.parties.find(x => x.owner === u.owner);
  return 1 + (u.stats.streak_dmg ?? 0) * Math.min(p?.streak ?? 0, cfg().streakMax ?? 5);
}
/** opt: pierce = forced defence ignore; crit / combo = extra chance for this hit; multi = split into that many hits;
 *  spell = an element skill: it uses the spell crit / combo and its element's 穿透, never physical pierce or splash */
function hit(b: Battle, from: Unit, to: Unit, power: number, element: Element, skill: string, rng: Rng, opt: { pierce?: number; canCounter?: boolean; crit?: number; combo?: number; multi?: number; spell?: boolean; noChase?: boolean } = {}): BEvent[] {
  const s = from.stats, forcePierce = opt.pierce ?? 0, w = spreadOf(s), sm = streakMul(b, from), hs = hitStats(s, !!opt.spell, element);
  const depth = Math.min(C().pierceCap, Math.max(forcePierce, hs.pierceDepth));
  /** one attack's own rolls: 破防 (each attack, a combo attack too, rolls it again) and the damage it gives */
  const swing = () => {
    const pierce = forcePierce > 0 || rng.chance(hs.pierceRate);
    return { pierce, ...damageCore(from, to, power, element, pierce ? depth : 0, hs.pen, !!opt.spell) };
  };
  const out: BEvent[] = [];
  // 多段 skills split the damage into equal hits. After them a combo may follow: one more attack (a comboHitMul share
  // of one hit), and after each combo attack the combo is rolled again, up to 连击次数 (comboCount) extra attacks
  // (2026-12-11: chained one by one, each attack rolling its own crit / 破防; 2026-12-04: a 多段 skill combos too)
  const multi = Math.max(1, Math.round(opt.multi ?? 1));
  const comboChance = Math.min(1, hs.comboRate + (opt.combo ?? 0)), maxCombo = Math.max(1, Math.round(hs.comboCount));
  // a real-time PK fight (GDD §12.3.5): PK 伤害 lifts the blow, 韧性 lowers it and cuts the crit's extra part again
  const pv = b.pvp ? pvpMods(b, from, to) : null;
  const pvMul = pv ? (1 + pv.dmg) * (1 - pv.resil) : 1, critDmg = pv ? 1 + (hs.critDmg - 1) * (1 - pv.resil) : hs.critDmg;
  // the attacker's worn gear effects (a hero's 套装词条 and legendaries); the target's (永恒之心, 铁壁肩甲)
  const fp = from.role === 'hero' ? partyOf(b, from.owner) : undefined, fx = fp?.setFx ?? {};
  const tp = to.role === 'hero' ? partyOf(b, to.owner) : undefined;
  // 千刃护手 (combo_cap): one more combo attack at most, and the last one always crits
  const cap = fp ? legend(fp, 'combo_cap') : undefined;
  const comboMax = maxCombo + (cap ? Number(cap.params.add ?? 1) : 0);
  // 迷梦 6 件 (control_dmg): an enemy you keep asleep, confused or stunned takes more
  const held = (to.sleep > 0 || to.confuse > 0 || to.stun > 0) && to.side !== from.side ? 1 + (fx.control_dmg?.bonus ?? 0) : 1;
  let dealt = 0, combo = 0, atk = swing(), ctrHit = 1;
  for (let h = 0; to.alive; h++) {
    if (h >= multi) { // the skill's own hits are done: chain a combo attack, or stop
      if (combo >= comboMax || !rng.chance(comboChance)) break;
      combo++; atk = swing();
    }
    const { pierce, base, ctr, elem } = atk;
    ctrHit = ctr;
    const crit = (cap && combo > 0 && combo === comboMax) || rng.chance(Math.min(1, hs.critRate + (opt.crit ?? 0)));
    // 疾风 6 件 (combo_ramp): each combo attack hits a step harder than the one before
    const part = (combo ? cfg().comboHitMul * (1 + (fx.combo_ramp?.step ?? 0) * combo) : 1) / multi;
    // 裂锋 6 件 (crit_burst): a crit adds a share of itself once more
    const burst = crit ? 1 + (fx.crit_burst?.ratio ?? 0) : 1;
    let amount = Math.max(1, Math.round(base * elem * (crit ? critDmg : 1) * burst * held * (1 - w + rng() * 2 * w) * sm * part * pvMul));
    // 受伤减免 (GDD §8): a defensive pet takes a smaller share before the shield soaks it
    const dr = Math.min(0.8, to.stats.dmg_reduce ?? 0);
    if (dr > 0) amount = Math.max(1, Math.round(amount * (1 - dr)));
    // 首领挑战 护主: while a guarding helper stands, the boss takes less
    if (to.monster?.boss && b.challenge && b.enemies.some(e => e.alive && e.mechs?.includes('guard'))) amount = Math.max(1, Math.round(amount * (1 - bossCfg().mech.guard)));
    // Each shadow catches part of one hit. A correct answer disperses the whole veil.
    if (to.shadows && b.def.fox) {
      to.shadows--;
      amount = Math.max(1, Math.round(amount * (1 - b.def.fox.reduction)));
    }
    let absorbed = 0;
    if (to.shield > 0) { absorbed = Math.min(to.shield, amount); to.shield -= absorbed; amount -= absorbed; }
    to.hp = Math.max(0, to.hp - amount); dealt += amount;
    // 永恒之心 (last_stand): once a fight, a fatal blow leaves the hero 1 HP
    const endured = to.hp <= 0 && !!tp && !tp.lastStand && !!legend(tp, 'last_stand');
    if (endured) { to.hp = 1; tp!.lastStand = true; }
    // 昏睡: a hit wakes the sleeper up
    if (to.sleep > 0) to.sleep = 0;
    out.push({ k: 'hit', from: from.key, to: to.key, amount, crit, combo, counter: ctr, pierce, absorbed, element, skill });
    if (endured) out.push({ k: 'endure', who: to.key });
    // 铁壁肩甲 (shield_reflect): when the shield breaks, half of what it soaked goes back at whoever broke it
    if (absorbed > 0) {
      to.soak = (to.soak ?? 0) + absorbed;
      const wall = to.shield <= 0 && tp ? legend(tp, 'shield_reflect') : undefined;
      if (to.shield <= 0) {
        const back = wall ? Math.round(to.soak * Number(wall.params.ratio ?? 0.5)) : 0;
        to.soak = 0;
        if (back > 0 && from.alive && from.key !== to.key) {
          from.hp = Math.max(0, from.hp - back);
          out.push({ k: 'hit', from: to.key, to: from.key, amount: back, crit: false, combo: 0, counter: 1, pierce: false, absorbed: 0, element: 'none', skill: 'legend_reflect' });
          if (from.hp <= 0) out.push(...kill(b, from));
        }
      }
    }
    // 反震: a thorny pet hurts whoever hit it, for a share of the damage that went through
    const th = to.stats.thorns ?? 0;
    if (th > 0 && amount > 0 && from.alive && from.key !== to.key) {
      const back = Math.max(1, Math.round(amount * th));
      from.hp = Math.max(0, from.hp - back);
      out.push({ k: 'hit', from: to.key, to: from.key, amount: back, crit: false, combo: 0, counter: 1, pierce: false, absorbed: 0, element: 'none', skill: 'thorns' });
      if (from.hp <= 0) out.push(...kill(b, from));
    }
    if (to.hp <= 0) {
      out.push(...kill(b, to));
      // 月影戒 (kill_mp): bringing an enemy down gives the hero mana back
      const moon = fp ? legend(fp, 'kill_mp') : undefined;
      if (moon?.params.healRatio && from.alive && from.hp < from.maxHp) {
        const amount = Math.min(from.maxHp - from.hp, Math.round(from.maxHp * moon.params.healRatio));
        from.hp += amount; out.push({ k: 'heal', to: from.key, amount });
      }
      if (moon && from.alive && from.mp < from.maxMp) { const add = Math.min(from.maxMp - from.mp, Math.round(from.maxMp * Number(moon.params.ratio ?? 0.1))); from.mp += add; out.push({ k: 'mp', to: from.key, amount: add }); }
    }
    else if (!from.alive) break; // 反震 brought the attacker down: no more combo attacks from it
    else if (to.monster?.boss && to.phase === 1 && to.monster.phase2At && to.hp <= to.maxHp * to.monster.phase2At) {
      if (b.def.fox?.shadows) to.shadows = b.def.fox.shadows;
      to.phase = 2; out.push({ k: 'phase', who: to.key });
      if (helperCfg().midFight) out.push(...callHelpers(b, to, rng)); // a hurt boss called a helper straight away (off since 2026-12-12)
      // 首领挑战 狂暴: past half HP the boss hits harder at the top tiers
      const rage = b.challenge ? tierOf(b.challenge.tier).enrage : 0;
      if (rage > 0) { to.stats = { ...to.stats, atk: Math.round(to.stats.atk * (1 + rage)) }; out.push({ k: 'status', to: to.key, what: 'atkUp' }); }
      if (!to.charged) rollIntent(b, to, rng);
    }
  }
  // 吸血: heal part of the damage dealt
  const ls = s.lifesteal ?? 0;
  if (ls > 0 && dealt > 0 && from.alive && from.hp < from.maxHp) {
    const amt = Math.min(from.maxHp - from.hp, Math.max(1, Math.round(dealt * ls)));
    from.hp += amt; out.push({ k: 'heal', to: from.key, amount: amt, why: 'lifesteal' });
  }
  // 溅射: a single-target physical hit may splash onto the target's other living side-mates for 溅射伤害 of the damage
  // (no crit, no splash of the splash; spells never splash: hitStats gives them 0)
  if (opt.canCounter && dealt > 0 && rng.chance(hs.splash)) {
    const others = (to.side === 'enemy' ? living(b) : livingAllies(b)).filter(x => x.key !== to.key);
    for (const o of others) {
      // 溅射 6 件 (splash_crit): a splash may crit too
      const sc = !!fx.splash_crit && rng.chance(Math.min(1, hs.critRate));
      let amount = Math.max(1, Math.round(dealt * (s.splash_dmg ?? cfg().splashMul ?? 0.5) * (sc ? critDmg : 1))), absorbed = 0;
      if (o.shield > 0) { absorbed = Math.min(o.shield, amount); o.shield -= absorbed; amount -= absorbed; }
      o.hp = Math.max(0, o.hp - amount); o.sleep = 0; // a splash is an attack too: it wakes a sleeper
      out.push({ k: 'hit', from: from.key, to: o.key, amount, crit: sc, combo: 0, counter: 1, pierce: false, absorbed, element, skill: 'splash_hit' });
      if (o.hp <= 0) out.push(...kill(b, o));
    }
  }
  // 元素 6 件 (aftershock_<element>): a spell of the set's element that hits a weak spot shakes the target's side-mates
  const shock = opt.spell ? fx['aftershock_' + element] : undefined;
  if (shock && dealt > 0 && ctrHit > 1 && skill !== 'aftershock') {
    for (const o of (to.side === 'enemy' ? living(b) : livingAllies(b)).filter(x => x.key !== to.key)) {
      let amount = Math.max(1, Math.round(dealt * (shock.ratio ?? 0.25))), absorbed = 0;
      if (o.shield > 0) { absorbed = Math.min(o.shield, amount); o.shield -= absorbed; amount -= absorbed; }
      o.hp = Math.max(0, o.hp - amount); o.sleep = 0;
      out.push({ k: 'hit', from: from.key, to: o.key, amount, crit: false, combo: 0, counter: 1, pierce: false, absorbed, element, skill: 'aftershock' });
      if (o.hp <= 0) out.push(...kill(b, o));
    }
  }
  // 击杀追击 (GDD §8): a chase pet that brings someone down runs on and hits another one once at 70%; a chase never
  // starts another chase (noChase), so the chain stops after one extra blow. The next target is random: one of the
  // enemies, or — when the kill came from 迷惑 (skill 'confused') — anyone still standing on the field, a teammate too
  if (!opt.noChase && from.role === 'pet' && (s.kill_chase ?? 0) > 0 && to.hp <= 0 && from.alive && !b.result) {
    const pool = (skill === 'confused' ? [...livingAllies(b), ...living(b)] : living(b)).filter(x => x.key !== to.key && x.key !== from.key);
    const next = pool.length ? rng.pick(pool) : undefined;
    if (next) {
      out.push({ k: 'cast', who: from.key, fx: 'pounce', element, targets: [next.key] });
      out.push(...hit(b, from, next, power * 0.7, element, 'chase', rng, { canCounter: false, noChase: true }));
    }
  }
  // 反击: the target strikes back once (a counter never triggers another counter)
  if (opt.canCounter && to.alive && from.alive && to.stun <= 0 && rng.chance(to.stats.counter_rate ?? 0)) {
    out.push({ k: 'counter', who: to.key });
    out.push({ k: 'cast', who: to.key, fx: 'counter', element: to.element, targets: [from.key] });
    out.push(...hit(b, to, from, C().counterPower, to.element, 'counter', rng));
  }
  return out;
}
/** a PK unit's 韧性 / PK 伤害: its own, or for a pet its hero's (PvP gear is worn by the hero and guards the pet too) */
export function pvpStat(b: Battle, u: Unit, k: 'resil' | 'pvp_dmg' | 'pvp_shield') {
  if (u.role === 'monster') return u.stats[k] ?? 0;
  const hero = u.role === 'hero' ? u : unit(b, partyOf(b, u.owner)?.hero ?? '');
  return hero?.stats[k] ?? 0;
}
/** what PK changes about one blow from `from` to `to`: the attacker's PK 伤害 and the target's 韧性 (capped) */
function pvpMods(b: Battle, from: Unit, to: Unit) {
  return { dmg: pvpStat(b, from, 'pvp_dmg'), resil: Math.min(cfg().pvp?.resilCap ?? 0.4, pvpStat(b, to, 'resil')) };
}
/** side B of a PK fight takes its turn as if it were side A: the two sides change places (and back again) */
export function swapSides(b: Battle) {
  [b.allies, b.enemies] = [b.enemies, b.allies];
  for (const u of [...b.allies, ...b.enemies]) u.side = u.side === 'ally' ? 'enemy' : 'ally';
  for (const p of b.parties) for (const u of Object.values(p.pets)) if (!b.allies.includes(u) && !b.enemies.includes(u)) u.side = u.side === 'ally' ? 'enemy' : 'ally';
}
/** the player units on side B of a PK fight (its pets on the bench are not on the field) */
const sideB = (b: Battle) => (b.pvp ? b.enemies.filter(u => u.role !== 'monster') : []);
function kill(b: Battle, f: Unit): BEvent[] {
  f.alive = false; f.hp = 0; f.shield = 0; f.stun = 0; f.sleep = 0; f.confuse = 0; f.charged = 0;
  if (f.side === 'enemy') b.kills[f.id] = (b.kills[f.id] ?? 0) + 1;
  const out: BEvent[] = [{ k: 'die', who: f.key }];
  // 首领挑战 helpers: 复活 stands up again next round (once); 自爆 hits everyone of ours as it falls
  if (f.mechs?.includes('revive') && !f.revived) f.reviveAt = b.round + 1;
  if (f.mechs?.includes('blast')) {
    for (const a of livingAllies(b)) {
      const { base, elem } = damageCore(f, a, bossCfg().mech.blast, f.element, 0);
      let amount = Math.max(1, Math.round(base * elem)), absorbed = 0;
      if (a.shield > 0) { absorbed = Math.min(a.shield, amount); a.shield -= absorbed; amount -= absorbed; }
      a.hp = Math.max(0, a.hp - amount);
      out.push({ k: 'hit', from: f.key, to: a.key, amount, crit: false, combo: 0, counter: 1, pierce: false, absorbed, element: f.element, skill: 'blast' });
      if (a.hp <= 0) out.push(...kill(b, a));
    }
  }
  return out;
}
/** 首领挑战, round start: helpers due stand up (复活), healers heal the boss (治疗), rallies raise its attack (鼓舞), and
    on its rounds the boss calls more helpers */
function challengeRound(b: Battle, rng: Rng): BEvent[] {
  const ch = b.challenge, ev: BEvent[] = [];
  if (!ch) return ev;
  for (const e of b.enemies) if (!e.alive && e.reviveAt !== undefined && e.reviveAt <= b.round && living(b).length < enemyCap(ch)) {
    e.alive = true; e.revived = true; e.reviveAt = undefined; e.hp = Math.max(1, Math.round(e.maxHp * bossCfg().mech.revive));
    rollIntent(b, e, rng); ev.push({ k: 'revive', to: e.key, amount: e.hp });
  }
  const boss = b.enemies.find(e => e.alive && e.monster?.boss);
  if (!boss) return ev;
  for (const h of living(b)) {
    if (h.mechs?.includes('heal') && boss.hp < boss.maxHp) {
      const amt = Math.min(boss.maxHp - boss.hp, Math.max(1, Math.round(boss.maxHp * bossCfg().mech.heal)));
      boss.hp += amt; ev.push({ k: 'heal', to: boss.key, amount: amt });
    }
    if (h.mechs?.includes('rally')) { boss.atkDown = Math.min(boss.atkDown, -bossCfg().mech.rally); boss.atkDownTurns = 2; ev.push({ k: 'status', to: boss.key, what: 'atkUp', turns: 2 }); }
  }
  if (helperCfg().midFight && callsThisRound(ch, b.round)) ev.push(...callHelpers(b, boss, rng));
  return ev;
}

/* ---- round ---- */
/** round start: statuses tick, then this round's acting order is rolled */
export function beginRound(b: Battle, rng: Rng): BEvent[] {
  if (b.result) return [];
  b.round++;
  const ev: BEvent[] = [];
  if (b.round > 1) {
    for (const p of b.parties) {
      // the hero and the pet on the field regain a little MP each round
      for (const u of [heroOf(b, p.owner), petOf(b, p.owner)]) {
        if (!u?.alive || u.mp >= u.maxMp) continue;
        const add = Math.min(Math.round(cfg().mpRegen + (u.stats.mp_regen ?? 0)), u.maxMp - u.mp);
        u.mp += add; ev.push({ k: 'mp', to: u.key, amount: add });
      }
    }
    for (const a of b.allies) {
      if (a.shieldTurns > 0 && --a.shieldTurns === 0) a.shield = 0;
      if (a.atkDownTurns > 0 && --a.atkDownTurns === 0) a.atkDown = 0;
      if (a.spdUpTurns > 0 && --a.spdUpTurns === 0) a.spdUp = 0;
      if (a.defUpTurns > 0 && --a.defUpTurns === 0) { a.defBuff = 0; if (!a.guard) a.defUp = 0; } // 加防 ends; a 防御 keeps its own
      if (a.resUpTurns > 0 && --a.resUpTurns === 0) a.resUp = 0;
      if (a.defDownTurns > 0 && --a.defDownTurns === 0) a.defDown = 0;
    }
    for (const e of b.enemies) {
      if (e.atkDownTurns > 0 && --e.atkDownTurns === 0) e.atkDown = 0; // 潮汐 skills' 降攻
      if (e.shieldTurns > 0 && --e.shieldTurns === 0) e.shield = 0; // a PK copy's 大地 shield
      if (e.spdUpTurns > 0 && --e.spdUpTurns === 0) e.spdUp = 0; // 加速 from a PK copy's pet
      if (e.defUpTurns > 0 && --e.defUpTurns === 0) { e.defBuff = 0; if (!e.guard) e.defUp = 0; } // 加防 from a PK copy's pet
      if (e.resUpTurns > 0 && --e.resUpTurns === 0) e.resUp = 0;
      if (e.defDownTurns > 0 && --e.defDownTurns === 0) e.defDown = 0; // 光 攻破's 减防
    }
    for (const u of [...living(b), ...livingAllies(b)]) if (u.burnTurns > 0) {
      const amount = Math.max(1, Math.round(u.maxHp * u.burn));
      u.hp = Math.max(0, u.hp - amount); u.burnTurns--;
      ev.push({ k: 'burn', to: u.key, amount });
      if (u.hp <= 0) ev.push(...kill(b, u));
    }
    ev.push(...challengeRound(b, rng));
    // 再生 (GDD §8): a health-type pet gets a share of its max HP back every round
    for (const u of [...livingAllies(b), ...sideB(b).filter(x => x.alive)]) {
      const rg = u.stats.regen ?? 0;
      if (rg <= 0 || u.hp >= u.maxHp) continue;
      const amt = Math.min(u.maxHp - u.hp, Math.max(1, Math.round(u.maxHp * rg)));
      u.hp += amt; ev.push({ k: 'heal', to: u.key, amount: amt });
    }
    // 草环 (regen legendary): the hero gets a share of its max HP back every round
    for (const p of b.parties) {
      const ring = legend(p, 'regen'), u = unit(b, p.hero);
      if (!ring || !u?.alive) continue;
      const pet = p.pet && unit(b, p.pet);
      if (pet && pet.alive && pet.hp < pet.maxHp && ring.params.petRatio) {
        const amount = Math.min(pet.maxHp - pet.hp, Math.max(1, Math.round(pet.maxHp * ring.params.petRatio)));
        pet.hp += amount; ev.push({ k: 'heal', to: pet.key, amount });
      }
      if (u.hp >= u.maxHp) continue;
      const amt = Math.min(u.maxHp - u.hp, Math.max(1, Math.round(u.maxHp * Number(ring.params.ratio ?? 0.03))));
      u.hp += amt; ev.push({ k: 'heal', to: u.key, amount: amt });
    }
    ev.push(...checkEnd(b, rng));
  }
  // 每回合护盾: a small shield at the start of every round (keeps a bigger one that is already there)
  for (const a of [...livingAllies(b), ...sideB(b).filter(u => u.alive)]) {
    const ts = a.stats.turn_shield ?? 0;
    if (ts <= 0) continue;
    const amt = Math.round(a.maxHp * ts);
    if (a.shield < amt) { a.shield = amt; a.shieldTurns = Math.max(a.shieldTurns, 1); ev.push({ k: 'shield', to: a.key, amount: amt }); }
  }
  rollOrder(b, rng);
  return ev;
}
function rollOrder(b: Battle, rng: Rng) {
  const w = C().spdWobble;
  b.order = [...livingAllies(b), ...living(b)]
    .map((u, i) => ({ k: u.key, v: u.stats.spd * (1 + (u.spdUp ?? 0)) * (1 + (rng() * 2 - 1) * w), i }))
    .sort((x, y) => y.v - x.v || x.i - y.i).map(x => x.k);
}

/** everyone acts in this round's order. `correct[owner]` = that player's answer to the round's question */
export function runRound(b: Battle, cmds: Commands, correct: Record<string, boolean>, rng: Rng): BEvent[] {
  if (b.result) return [];
  const ev: BEvent[] = [];
  cmds = { ...cmds };
  for (const p of b.parties) {
    const hc = cmds[p.hero], pc = p.pet ? cmds[p.pet] : undefined;
    if (!roundAsks(b, cmds, p.owner)) continue;
    b.answered++;
    if (correct[p.owner] ?? true) {
      b.correct++; p.streak++;
      const fox = b.def.fox, hero = fox && heroOf(b, p.owner);
      if (fox && hero?.alive) {
        const friend = livingAllies(b).filter(a => a.owner === p.owner).sort((a, z) => a.hp / a.maxHp - z.hp / z.maxHp)[0];
        friend.shield = Math.max(friend.shield, Math.round(friend.maxHp * fox.shield));
        friend.shieldTurns = Math.max(friend.shieldTurns, fox.turns);
        ev.push({ k: 'shield', to: friend.key, amount: friend.shield });
        const foe = living(b).find(e => e.monster?.boss) ?? living(b)[0];
        if (foe) {
          foe.shadows = 0;
          ev.push({ k: 'cast', who: hero.key, fx: 'fireball', element: 'fire', targets: [foe.key], skill: 'fox_fire' },
            ...hit(b, hero, foe, fox.fire, 'fire', 'fox_fire', rng, { spell: true, noChase: true }));
        }
      }
      continue;
    }
    p.streak = 0;
    // wrong answer: the spell / potion fizzles and the whole party falls back to guarding
    if (needsQuestion(hc)) ev.push({ k: 'fizzle', who: p.hero, skill: hc!.kind === 'skill' ? hc!.skill : '', item: hc!.kind === 'item' ? hc!.item : undefined });
    if (pc?.kind === 'item') ev.push({ k: 'fizzle', who: p.pet!, skill: '', item: pc.item });
    cmds[p.hero] = { kind: 'defend' };
    if (p.pet) cmds[p.pet] = { kind: 'defend' };
  }
  if (b.def.fox && !living(b).length) return [...ev, ...checkEnd(b, rng)];
  // defend works from the start of the round (both sides of a PK fight; a 陪练勇者 when its script says defend)
  for (const a of [...livingAllies(b), ...sideB(b).filter(u => u.alive)]) if (cmds[a.key]?.kind === 'defend' && a.stun <= 0) {
    a.guard = true; a.defUp = Math.max(1, a.defBuff); ev.push({ k: 'status', to: a.key, what: 'defend' });
  }
  if (b.pvp) for (const e of living(b)) if (e.script && e.intent?.kind === 'defend' && e.stun <= 0) { e.guard = true; e.defUp = Math.max(1, e.defBuff); ev.push({ k: 'status', to: e.key, what: 'defend' }); }
  for (const key of b.order) {
    if (b.result) break;
    const u = unit(b, key);
    if (!u || !u.alive) continue; // fainted, or a pet that left the field
    if (u.side === 'enemy' && u.role !== 'monster') { swapSides(b); try { ev.push(...allyAct(b, u, cmds[key], correct[u.owner] ?? true, rng)); } finally { swapSides(b); } }
    else if (u.side === 'enemy') ev.push(...enemyAct(b, u, rng));
    else ev.push(...allyAct(b, u, cmds[key], correct[u.owner] ?? true, rng));
    ev.push(...checkEnd(b, rng));
  }
  for (const a of [...b.allies, ...(b.pvp ? b.enemies : [])]) if (a.guard) { a.guard = false; a.defUp = a.defBuff; }
  ev.push(...checkEnd(b, rng));
  return ev;
}

/** 迷惑（2026-12-12 辅助系）：本回合随机攻击场上的任何一个人（敌我不分），目标不经过玩家选择 */
function confusedAct(b: Battle, u: Unit, rng: Rng): BEvent[] {
  const ev: BEvent[] = [{ k: 'confused', who: u.key }];
  const pool = [...livingAllies(b), ...living(b)].filter(x => x.alive && x.key !== u.key);
  const t = pool.length ? rng.pick(pool) : undefined;
  if (t) {
    ev.push({ k: 'cast', who: u.key, fx: 'claw', element: u.element, targets: [t.key] });
    ev.push(...hit(b, u, t, 1, u.element, 'confused', rng));
  }
  return ev;
}

function allyAct(b: Battle, u: Unit, cmd: Command | undefined, correct: boolean, rng: Rng): BEvent[] {
  const ev: BEvent[] = [];
  if (u.stun > 0) { u.stun--; return [{ k: 'stunned', who: u.key }]; }
  if (u.sleep > 0) { u.sleep--; return [{ k: 'asleep', who: u.key }]; } // a hit wakes it up early
  if (u.confuse > 0) { u.confuse--; return confusedAct(b, u, rng); }
  const p = partyOf(b, u.owner);
  if (u.role === 'pet' && (!cmd || cmd.kind === 'skill')) cmd = { kind: 'attack' };
  if (!cmd || cmd.kind === 'defend') return ev;
  ev.push({ k: 'turn', who: u.key });
  switch (cmd.kind) {
    case 'skill': {
      const s = p.skills.find(x => x.id === cmd.skill);
      if (!s || u.role !== 'hero' || !canUse(b, s, u.owner)) return [];
      if (!correct) { ev.push({ k: 'fizzle', who: u.key, skill: s.id }); break; }
      u.mp -= s.mpCost;
      ev.push(...useSkill(b, u, s, cmd.target, rng, p));
      break;
    }
    case 'attack': {
      const t = enemyTarget(b, cmd.target);
      const element = u.element;
      if (t) ev.push({ k: 'cast', who: u.key, fx: u.role === 'pet' ? 'pounce' : 'slash', element, targets: [t.key] });
      if (t) ev.push(...hit(b, u, t, u.role === 'pet' ? C().petAttackPower : 1, element, 'attack', rng, { canCounter: true }));
      // 晨风分光弓 (sun_split): the hero's plain attack splits a wind arrow onto another enemy too (its skills: useSkill)
      const split = u.role === 'hero' ? legend(p, 'sun_split') : undefined, extra = t && split ? living(b).find(x => x.key !== t.key) : undefined;
      if (split && extra) ev.push(...hit(b, u, extra, Number(split.params.ratio ?? 0.4), 'wind', 'legendary_split', rng)); // a wind arrow
      break;
    }
    case 'petSkill': {
      const ps = petSkill(u, cmd.skill);
      if (!ps || !petSkillReady(u, ps.id)) { const t = enemyTarget(b, cmd.target); if (t) ev.push({ k: 'cast', who: u.key, fx: 'pounce', element: u.element, targets: [t.key] }, ...hit(b, u, t, C().petAttackPower, u.element, 'attack', rng, { canCounter: true })); break; }
      u.mp -= ps.mpCost;
      ev.push(...useSkill(b, u, ps, cmd.target, rng));
      break;
    }
    case 'item': {
      const it = G().common.items[cmd.item];
      if (!it || !(p.items[cmd.item] > 0)) return [];
      if (!correct) { ev.push({ k: 'fizzle', who: u.key, skill: '', item: cmd.item }); break; }
      const v = potionOf(cmd.item);
      // a fallen hero can be brought back by the pet with any 回复药 (heal), at that share of max HP; a fallen pet
      // never comes back in the fight: the hero summons another one (2026-12-04)
      const fallenHero = heroOf(b, u.owner);
      if (!fallenHero.alive && cmd.target === fallenHero.key) {
        if (u.role !== 'pet' || !v.heal) break;
        p.items[cmd.item]--;
        fallenHero.alive = true; fallenHero.hp = Math.max(1, Math.round(fallenHero.maxHp * Math.min(1, v.heal)));
        ev.push({ k: 'item', item: cmd.item, to: fallenHero.key }, { k: 'revive', to: fallenHero.key, amount: fallenHero.hp });
        if (v.mp) { const amt = Math.min(fallenHero.maxMp - fallenHero.mp, Math.round(fallenHero.maxMp * v.mp)); fallenHero.mp += amt; ev.push({ k: 'mp', to: fallenHero.key, amount: amt }); }
        break;
      }
      const t = allyTarget(b, u, cmd.target);
      if (!t) break;
      p.items[cmd.item]--;
      ev.push({ k: 'item', item: cmd.item, to: t.key });
      if (v.cure) {
        t.stun = 0; t.sleep = 0; t.confuse = 0; t.burn = 0; t.burnTurns = 0; t.defDown = 0; t.defDownTurns = 0; if (t.atkDown > 0) { t.atkDown = 0; t.atkDownTurns = 0; }
        ev.push({ k: 'cure', to: t.key });
      }
      if (v.heal) { const amt = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * v.heal)); t.hp += amt; ev.push({ k: 'heal', to: t.key, amount: amt }); }
      // mp = a share of max MP; a unit with no MP pool passes it to the hero
      if (v.mp) { const m = t.maxMp ? t : heroOf(b, u.owner); const amt = Math.min(m.maxMp - m.mp, Math.round(m.maxMp * v.mp)); m.mp += amt; ev.push({ k: 'mp', to: m.key, amount: amt }); }
      break;
    }
    case 'summon': ev.push(...summon(b, p, cmd.pet, u.key, rng)); break;
  }
  return ev;
}

const enemyTarget = (b: Battle, key?: string) => living(b).find(e => e.key === key) ?? living(b)[0];
const allyTarget = (b: Battle, self: Unit, key?: string) => livingAllies(b).find(a => a.key === key) ?? self;

/** a pet comes onto the field: the one there goes back to the bench (a fainted one just leaves) */
function summon(b: Battle, p: Party, uid: string, by: string, rng: Rng): BEvent[] {
  const next = p.pets[uid];
  if (!next || !next.alive || next.key === p.pet || p.summons >= C().summonMax) return [];
  const ev: BEvent[] = [];
  const cur = p.pet ? b.allies.find(a => a.key === p.pet) : undefined;
  if (cur) {
    b.allies = b.allies.filter(a => a !== cur);
    if (cur.alive) { cur.shield = 0; cur.shieldTurns = 0; cur.stun = 0; cur.burnTurns = 0; cur.atkDown = 0; cur.atkDownTurns = 0; ev.push({ k: 'retreat', who: cur.key }); }
  }
  b.allies.push(next); p.pet = next.key; p.summons++;
  if (!p.entered.includes(uid)) p.entered.push(uid);
  ev.push({ k: 'enter', who: next.key, by });
  // enemies that aimed at the pet that left look for a new target
  for (const e of living(b)) if (cur && e.aim === cur.key && !e.charged && !e.script) rollIntent(b, e, rng); // a 陪练勇者 finds a new aim when it acts (aimOf)
  return ev;
}

/** the effects that land on the enemies a skill picks (the rest land on the caster's side) */
const FOE_EFFECTS = new Set(['sleep', 'confuse', 'stun', 'atkDown', 'defDown', 'resDown', 'burn']);
/** the control effects 控制命中 (ctrl_hit) adds to: its value goes onto the effect's own chance (§5, §6) */
const CONTROL = new Set(['sleep', 'confuse', 'stun']);
/** 负面抵抗 (debuff_res, equipment 3.0 §5; capped at 80 % by the attribute): `t` shakes the bad state off. No draw when
 *  it has none, so a battle without the attribute plays exactly as before. */
function shrugs(t: Unit, rng: Rng, ev: BEvent[]) {
  const r = t.stats.debuff_res ?? 0;
  if (!(r > 0) || !rng.chance(r)) return false;
  ev.push({ k: 'resist', who: t.key });
  return true;
}
/** a skill with no power that still goes at the enemies: 暗 控制, 土 减攻, 光 减防 (skills-equipment-v3 §2) */
export const debuffsFoes = (s: { power: number; effects: { kind: string }[] }) => s.power <= 0 && s.effects.some(e => FOE_EFFECTS.has(e.kind));

function useSkill(b: Battle, from: Unit, s: SkillDef, target: string | undefined, rng: Rng, party?: Party): BEvent[] {
  const ev: BEvent[] = [];
  const eff = (k: string) => s.effects.find(e => e.kind === k)?.value ?? 0;
  const pierce = eff('pierce');
  // a control or debuff skill (暗 睡 / 乱 / 晕, 土 减攻, 光 减防) has power 0 but still picks enemies, so its effect lands
  const control = debuffsFoes(s);
  const attacks = hitsFoes(s) && (s.power > 0 || control);
  const one = enemyTarget(b, target);
  const targets = !attacks ? [] : s.target === 'all' ? living(b) : !one ? [] : s.target === 'two' ? andOne(one, living(b), rng) : s.target === 'three' ? andMore(one, living(b), 2, rng) : [one];
  const friend = picksAlly(s) ? allyTarget(b, from, target) : from;
  // an 'all' skill with no power is a team support (白羽守护): its shield and heal land on every living teammate
  const friends = s.target === 'all' && !attacks ? livingAllies(b) : s.target === 'ally2' ? andOne(friend, livingAllies(b), rng) : [friend];
  ev.push({ k: 'cast', who: from.key, fx: s.fx || 'slash', element: s.element, targets: (attacks ? targets : friends).map(t => t.key), tier: s.tier || undefined, skill: s.id });
  // 七彩法珠 (weak_chain): after a weak-spot hit, the next skill of another element hits harder (used up by it)
  const chain = party && from.role === 'hero' ? legend(party, 'weak_chain') : undefined;
  let powerMul = 1, weakHit = false;
  if (chain && attacks && s.power > 0 && party!.weakNext && party!.weakNext !== s.element) { powerMul = 1 + Number(chain.params.bonus ?? 0.3); party!.weakNext = undefined; }
  if (attacks) {
    for (const t of targets) {
      if (s.power > 0) {
        const got = hit(b, from, t, s.power * powerMul, s.element, s.id, rng, { pierce, canCounter: s.target === 'single', crit: eff('crit'), combo: eff('combo'), multi: eff('multi'), spell: isSpell(s) });
        ev.push(...got);
        if (got.some(x => x.k === 'hit' && x.from === from.key && x.counter > 1)) weakHit = true;
        // 晨风分光弓 (sun_split): 普通攻击, 重击, 连击 — single-target physical skills (2026-12-14, the 弓 school is gone):
        // a wind arrow jumps to another enemy
        const split = party && !isSpell(s) && s.target === 'single' && from.role === 'hero' ? legend(party, 'sun_split') : undefined;
        if (split) {
          const extra = living(b).find(x => x.key !== t.key);
          if (extra) ev.push(...hit(b, from, extra, s.power * Number(split.params.ratio ?? 0.4), 'wind', 'legendary_split', rng));
        }
        if (!t.alive) continue;
      }
      for (const fx of s.effects) {
        // 首领抗控 (GDD §5.9, 2026-12-12 体系平衡): a boss is stunned less often, burns for less and is weakened less (config bossControl)
        const bc = t.monster?.boss ? bossControl() : null;
        // 控制命中 (ctrl_hit) adds to a sleep / confuse / stun chance before a boss's own resistance
        const own = fx.chance !== undefined && CONTROL.has(fx.kind) ? Math.min(1, fx.chance + (from.stats.ctrl_hit ?? 0)) : fx.chance;
        const chance = own !== undefined && fx.kind === 'stun' && bc ? own * bc.stunChance : own;
        if (chance !== undefined && !rng.chance(chance)) continue;
        if (FOE_EFFECTS.has(fx.kind) && shrugs(t, rng, ev)) continue;
        // 迷梦 4 件 (ctrl_turn): a control lasts a round longer, but not on a boss
        const ctrlAdd = party?.setFx.ctrl_turn && !t.monster?.boss ? party.setFx.ctrl_turn.add ?? 1 : 0;
        if (fx.kind === 'stun') { t.stun = (fx.turns ?? 1) + ctrlAdd; ev.push({ k: 'status', to: t.key, what: 'stun', turns: t.stun }); }
        if (fx.kind === 'burn') { t.burn = fx.value * (bc ? bc.burnMul : 1); t.burnTurns = fx.turns ?? 2; ev.push({ k: 'status', to: t.key, what: 'burn', turns: t.burnTurns }); }
        // 减抗 (破甲): kept as a negative resUp, so it ticks with it and lowers the element resistance
        if (fx.kind === 'resDown') { t.resUp = Math.min(t.resUp, -fx.value * (bc ? bc.atkDownMul : 1)); t.resUpTurns = (fx.turns ?? 2) + 1; ev.push({ k: 'status', to: t.key, what: 'resDown', turns: fx.turns ?? 2 }); }
        // 攻破 6 件 (break_boost): your 减防 is stronger; 坚守 6 件 (weaken_turn): your 减攻 lasts longer
        const bb = 1 + (party?.setFx.break_boost?.mul ?? 0), wt = fx.kind === 'atkDown' ? party?.setFx.weaken_turn?.add ?? 0 : 0;
        if (fx.kind === 'defDown') { t.defDown = Math.max(t.defDown, fx.value * bb * (bc ? bc.atkDownMul : 1)); t.defDownTurns = (fx.turns ?? 2) + 1; ev.push({ k: 'status', to: t.key, what: 'defDown', turns: fx.turns ?? 2 }); }
        if (fx.kind === 'atkDown') { t.atkDown = fx.value * (bc ? bc.atkDownMul : 1); t.atkDownTurns = (fx.turns ?? 2) + wt + 1; ev.push({ k: 'status', to: t.key, what: 'atkDown', turns: (fx.turns ?? 2) + wt }); }
        // 昏睡: the target sleeps a few of its turns (a hit wakes it early); 迷惑: for a few turns it attacks anyone on the field
        if (fx.kind === 'sleep') { t.sleep = Math.max(t.sleep, (fx.turns ?? 1) + ctrlAdd); ev.push({ k: 'status', to: t.key, what: 'sleep', turns: t.sleep }); }
        if (fx.kind === 'confuse') { t.confuse = Math.max(t.confuse, (fx.turns ?? 1) + ctrlAdd); ev.push({ k: 'status', to: t.key, what: 'confuse', turns: t.confuse }); }
      }
    }
  }
  if (chain && weakHit) party!.weakNext = s.element;
  const bell = party && from.role === 'hero' && attacks && s.power > 0 && s.element !== 'none' ? legend(party, 'rainbow_chime') : undefined;
  if (party && bell && from.alive) {
    const colors = party.chime ??= [];
    if (!colors.includes(s.element)) colors.push(s.element);
    if (colors.length >= bell.params.colors) {
      party.chime = [];
      const foes = living(b);
      if (foes.length) ev.push({ k: 'cast', who: from.key, fx: 'beam', element: 'light', targets: foes.map(t => t.key) });
      for (const foe of foes) if (foe.alive && from.alive)
        ev.push(...hit(b, from, foe, bell.params.power, 'light', 'rainbow_chime', rng, { spell: true, noChase: true }));
      for (const mate of livingAllies(b)) {
        const amount = Math.min(mate.maxHp - mate.hp, Math.round(mate.maxHp * bell.params.heal));
        if (amount > 0) { mate.hp += amount; ev.push({ k: 'heal', to: mate.key, amount }); }
      }
    }
  }
  // 回声法杖 (echo_cast): a spell now and then goes off again at a share of its power on the targets still standing
  const echo = party && from.role === 'hero' && attacks && s.power > 0 && isSpell(s) ? legend(party, 'echo_cast') : undefined;
  if (echo && rng.chance(Number(echo.params.chance ?? 0.2))) {
    const left = targets.filter(t => t.alive);
    if (left.length) ev.push({ k: 'cast', who: from.key, fx: s.fx || 'slash', element: s.element, targets: left.map(t => t.key), tier: s.tier || undefined, skill: s.id });
    for (const t of left) if (t.alive) ev.push(...hit(b, from, t, s.power * Number(echo.params.ratio ?? 0.5), s.element, 'legend_echo', rng, { spell: true }));
  }
  // support effects land on the caster, on the chosen teammate for 'ally' skills, or on the whole team (see `friends`)
  for (const fx of s.effects) for (const friend of friends) {
    // a new shield never stacks: the bigger of it and the one still up stays (2026-12-04 balance)
    // pet skills (fx.stat): a fixed amount from the caster's level and stat; hero skills: a share of the receiver's max HP
    if (fx.kind === 'shield') { friend.shield = Math.max(friend.shield, supportAmount(fx, from, friend.maxHp)); friend.shieldTurns = (fx.turns ?? 2) + 1; ev.push({ k: 'shield', to: friend.key, amount: friend.shield }); }
    if (fx.kind === 'heal') {
      const full = supportAmount(fx, from, friend.maxHp), amt = Math.min(friend.maxHp - friend.hp, full);
      friend.hp += amt; ev.push({ k: 'heal', to: friend.key, amount: amt });
      // 治护 6 件 (heal_shield): a shield of a share of the heal; 群星冠 (overheal_shield): what the heal could not fill
      const hs6 = from.role === 'hero' ? party?.setFx.heal_shield : undefined, over = party && from.role === 'hero' ? legend(party, 'overheal_shield') : undefined;
      const extra = Math.round(full * (hs6?.ratio ?? 0)) + (over ? full - amt : 0);
      if (extra > 0) { friend.shield += extra; friend.shieldTurns = Math.max(friend.shieldTurns, 3); ev.push({ k: 'shield', to: friend.key, amount: friend.shield }); }
    }
    // 良心提醒: clear the bad states (as a cure tea does), then a raised attack, kept as a negative atkDown so it ticks the same way
    if (fx.kind === 'cleanse') { friend.stun = 0; friend.sleep = 0; friend.confuse = 0; friend.burn = 0; friend.burnTurns = 0; friend.defDown = 0; friend.defDownTurns = 0; if (friend.atkDown > 0) { friend.atkDown = 0; friend.atkDownTurns = 0; } ev.push({ k: 'cure', to: friend.key }); }
    if (fx.kind === 'atkUp') { friend.atkDown = -fx.value; friend.atkDownTurns = (fx.turns ?? 2) + 1; ev.push({ k: 'status', to: friend.key, what: 'atkUp', turns: fx.turns ?? 2 }); }
    // 加速 (GDD §8): a share added to the speed the teammate acts with, for a few rounds (the bigger one stays)
    if (fx.kind === 'spdUp') { friend.spdUp = Math.max(friend.spdUp, fx.value); friend.spdUpTurns = (fx.turns ?? 2) + 1; ev.push({ k: 'status', to: friend.key, what: 'spdUp', turns: fx.turns ?? 2 }); }
    // 加防 / 加抗性 (GDD §8 辅助): a longer buff than the one-round 防御 command, kept in its own turn counter
    if (fx.kind === 'defUp') { friend.defBuff = Math.max(friend.defBuff, fx.value); friend.defUp = Math.max(friend.defUp, friend.defBuff); friend.defUpTurns = (fx.turns ?? 2) + 1; ev.push({ k: 'status', to: friend.key, what: 'defUp', turns: fx.turns ?? 2 }); }
    if (fx.kind === 'resUp') { friend.resUp = Math.max(friend.resUp, fx.value); friend.resUpTurns = (fx.turns ?? 2) + 1; ev.push({ k: 'status', to: friend.key, what: 'resUp', turns: fx.turns ?? 2 }); }
  }
  return ev;
}

/* ---- legendary play effects (GDD §7: equipment effectId + effectParams) ---- */
/** the first worn legendary with this effect id, if any */
const legend = (p: Party, id: string) => p.legendary.find(x => x.id === id);
function enemyAct(b: Battle, e: Unit, rng: Rng): BEvent[] {
  if (!e.alive || b.result) return [];
  const ev: BEvent[] = [];
  e.defUp = e.defBuff; // a defend lasts until the enemy's next action (a 加防 buff stays)
  if (e.stun > 0) { e.stun--; ev.push({ k: 'stunned', who: e.key }); rollIntent(b, e, rng); return ev; }
  if (e.sleep > 0) { e.sleep--; ev.push({ k: 'asleep', who: e.key }); rollIntent(b, e, rng); return ev; } // a hit wakes it up early
  if (e.confuse > 0) { e.confuse--; ev.push(...confusedAct(b, e, rng)); if (e.alive) rollIntent(b, e, rng); return ev; }
  const i = e.intent ?? { kind: 'attack', power: 1, weight: 1 };
  if (i.ally) {
    // a helper's support move: its aim is a teammate (the most hurt one when it chose; itself if that one fell)
    const mate = b.enemies.find(x => x.key === e.aim && x.alive) ?? e;
    ev.push({ k: 'turn', who: e.key });
    if (i.kind === 'heal') {
      ev.push({ k: 'cast', who: e.key, fx: 'heal', element: e.element, targets: [mate.key] });
      const amt = Math.min(mate.maxHp - mate.hp, Math.max(1, Math.round(mate.maxHp * i.power)));
      mate.hp += amt; ev.push({ k: 'heal', to: mate.key, amount: amt });
    } else if (mate.atkDown <= 0) {
      // a rally lifts a mate's attack, but does not wipe a weakening a player put on it this round
      mate.atkDown = Math.min(mate.atkDown, -(i.value ?? 0.2)); mate.atkDownTurns = 2;
      ev.push({ k: 'status', to: mate.key, what: 'atkUp', turns: 2 });
    }
    if (e.alive) rollIntent(b, e, rng);
    return ev;
  }
  const t = aimOf(b, e, rng);
  if (!t) return ev;
  ev.push({ k: 'turn', who: e.key });
  if (i.kind === 'attack' || i.kind === 'status') ev.push({ k: 'cast', who: e.key, fx: i.kind === 'status' ? 'curse' : i.skill === 'heavy' ? 'heavy' : 'claw', element: e.element, targets: [t.key], heavy: i.skill === 'heavy' });
  if (i.kind === 'heal') ev.push({ k: 'cast', who: e.key, fx: 'heal', element: e.element, targets: [e.key] });
  if (i.kind === 'drain') ev.push({ k: 'cast', who: e.key, fx: 'claw', element: e.element, targets: [t.key] });
  switch (i.kind) {
    case 'attack': ev.push(...hit(b, e, t, i.power, e.element, i.skill ?? 'attack', rng, { canCounter: true })); e.charged = 0; break;
    case 'charge': case 'howl': e.charged = i.power; ev.push({ k: 'status', to: e.key, what: i.kind }); break;
    case 'defend': e.defUp = Math.max(i.value ?? 1, e.defBuff); if (!e.script) ev.push({ k: 'status', to: e.key, what: 'defend' }); break;
    case 'status':
      ev.push(...hit(b, e, t, i.power, e.element, 'weaken', rng));
      if (t.alive && !shrugs(t, rng, ev)) { t.atkDown = i.value ?? C().atkDownDefault; t.atkDownTurns = C().atkDownTurns; ev.push({ k: 'status', to: t.key, what: 'atkDown', turns: C().atkDownTurns }); }
      break;
    case 'heal': { const amt = Math.min(e.maxHp - e.hp, Math.round(e.maxHp * i.power)); e.hp += amt; ev.push({ k: 'heal', to: e.key, amount: amt }); break; }
    case 'sweep': {
      const all = livingAllies(b);
      ev.push({ k: 'cast', who: e.key, fx: 'crack', element: e.element, targets: all.map(a => a.key) });
      for (const a of all) if (a.alive && !b.result) ev.push(...hit(b, e, a, i.power, e.element, 'sweep', rng));
      e.charged = 0; break;
    }
    case 'drain': {
      const before = t.hp;
      ev.push(...hit(b, e, t, i.power, e.element, 'drain', rng, { canCounter: true }));
      const amt = Math.min(e.maxHp - e.hp, Math.round((before - t.hp) * (i.value ?? C().drainDefault)));
      if (e.alive && amt > 0) { e.hp += amt; ev.push({ k: 'heal', to: e.key, amount: amt }); }
      e.charged = 0; break;
    }
    case 'skill': {
      // a named skill attack (GDD §5.8): on one target or everyone, maybe several hits, then its touches
      const targets = i.all ? livingAllies(b) : i.two ? andOne(t, livingAllies(b), rng) : [t], el = i.element ?? e.element;
      ev.push({ k: 'cast', who: e.key, fx: i.all ? 'crack' : (i.hits ?? 1) > 1 ? 'claw' : 'heavy', element: el, targets: targets.map(a => a.key), heavy: !i.all && (i.hits ?? 1) <= 1 });
      let dealt = 0;
      for (const a of targets) {
        if (!a.alive || b.result) continue;
        const before = a.hp;
        ev.push(...hit(b, e, a, i.power, el, i.name ?? 'skill', rng, { canCounter: !i.all && !i.two, pierce: i.pierce ?? 0, multi: i.hits ?? 1, spell: !!i.spell, crit: i.crit ?? 0, combo: i.combo ?? 0 }));
        dealt += Math.max(0, before - a.hp);
        if (!a.alive) continue;
        if (i.burn && (i.chance === undefined || rng.chance(i.chance)) && !shrugs(a, rng, ev)) { a.burn = i.burn; a.burnTurns = i.burnTurns ?? 2; ev.push({ k: 'status', to: a.key, what: 'burn', turns: a.burnTurns }); }
        if (i.stun && rng.chance(i.stun) && !shrugs(a, rng, ev)) { a.stun = 1; ev.push({ k: 'status', to: a.key, what: 'stun', turns: 1 }); }
        if (i.weaken && (i.weakenChance === undefined || rng.chance(i.weakenChance)) && !shrugs(a, rng, ev)) { a.atkDown = i.weaken; a.atkDownTurns = C().atkDownTurns; ev.push({ k: 'status', to: a.key, what: 'atkDown', turns: C().atkDownTurns }); }
      }
      // a PK copy's 大地 skill: a shield of that share of its max HP (the bigger one stays)
      if (i.shield && e.alive) { e.shield = Math.max(e.shield, Math.round(e.maxHp * i.shield)); e.shieldTurns = (i.shieldTurns ?? 2) + 1; ev.push({ k: 'shield', to: e.key, amount: e.shield }); }
      if (i.drain && e.alive && dealt > 0) { const amt = Math.min(e.maxHp - e.hp, Math.round(dealt * i.drain)); if (amt > 0) { e.hp += amt; ev.push({ k: 'heal', to: e.key, amount: amt }); } }
      e.charged = 0; break;
    }
    case 'summon':
      if (living(b).length < capOf(b) && i.summon) ev.push(...callHelpers(b, e, rng, i.summon));
      else ev.push({ k: 'cast', who: e.key, fx: 'claw', element: e.element, targets: [t.key] }, ...hit(b, e, t, 1, e.element, 'attack', rng, { canCounter: true }));
      break;
  }
  if (e.alive) rollIntent(b, e, rng);
  return ev;
}

/** a monster calls a helper (its own `summon`, or the first move that names one: a boss's phase-2 helper) while fewer than cfg.enemyMax enemies stand */
function callHelper(b: Battle, e: Unit, rng: Rng, id = e.monster?.intents.find(x => x.summon)?.summon): BEvent[] {
  if (!id || living(b).length >= capOf(b)) return [];
  const n = enemy(b, id, rng); rollIntent(b, n, rng); b.enemies.push(n);
  return [{ k: 'summon', who: n.key, by: e.key }];
}
/** most enemies standing at once: cfg.enemyMax, or the 首领挑战 cap */
const capOf = (b: Battle) => (b.challenge ? enemyCap(b.challenge) : C().enemyMax);
/** a call for help: one helper, or in a 首领挑战 party one more for every extra player */
function callHelpers(b: Battle, e: Unit, rng: Rng, id?: string): BEvent[] {
  const n = b.challenge ? helpersPerCall(b.challenge) : 1, ev: BEvent[] = [];
  for (let i = 0; i < n; i++) ev.push(...callHelper(b, e, rng, id ?? e.monster?.intents.find(x => x.summon)?.summon));
  return ev;
}

/** 无尽 (地宫): the next wave joins the same fight at once — the won fight goes on with `def` (battle.next's stronger
    line-up): the allies keep their HP, MP, shields and items, the enemies are the new wave. Returns the 'wave' event. */
export function nextEndlessWave(b: Battle, def: BattleDef, rng: Rng): BEvent[] {
  if (!b.dungeon) return [];
  b.def = def; b.result = null; b.wave = 0;
  b.dungeon = { ...b.dungeon, level: def.recLevel, boost: def.boost ?? 0 };
  b.enemies = def.waves[0].map(id => enemy(b, id, rng));
  b.enemies.forEach(e => rollIntent(b, e, rng));
  return [{ k: 'wave', n: (def.boost ?? 0) + 1 }];
}

function checkEnd(b: Battle, rng: Rng): BEvent[] {
  if (b.result) return [];
  if (b.pvp) { // a PK fight: a side is down when nobody of it stands on the field ('win' = side A won)
    const aDown = !livingAllies(b).length, bDown = !living(b).length;
    if (!aDown && !bDown) return [];
    b.result = aDown ? 'lose' : 'win';
    if (aDown && bDown) b.draw = true;
    return [{ k: 'end', result: b.result }];
  }
  // lost only when nobody of ours still stands on the field: a fallen hero's pet fights on (GDD §5.1)
  if (!b.parties.some(p => heroOf(b, p.owner).alive || !!(p.pet && unit(b, p.pet)?.alive))) { b.result = 'lose'; return [{ k: 'end', result: 'lose' }]; }
  if (living(b).length) return [];
  if (b.wave + 1 < b.def.waves.length) {
    b.wave++;
    b.enemies = b.def.waves[b.wave].map(id => enemy(b, id, rng));
    b.enemies.forEach(e => rollIntent(b, e, rng));
    return [{ k: 'wave', n: b.wave + 1 }];
  }
  b.result = 'win';
  return [{ k: 'end', result: 'win' }];
}
