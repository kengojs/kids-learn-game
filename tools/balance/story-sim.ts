/* 剧情战斗通过率模拟（GDD §5.9，2026-12-12 用户要求「15 级后剧情怪物太简单，按满装备满加点模拟各体系的小怪 / 首领通过率」）。
   用真实战斗规则（battle.ts）：每场战斗按它的推荐等级造一个勇者——
   - 满装备：同体系、等级不超过勇者的最高一档系列套装 5 件（套装品质、+0）+ 两件等级最高的童话饰品（橙色，无词条）；
   - 满加点：战士全部加攻击，法师全部加魔力（GDD §5 职业平衡的约定）；
   - 技能：本体系能学的各级（10 / 20 / 30 / 40 级解锁）都学会，技能等级 SIM.skillLevel；
   - 宠物：上一本童话书的伙伴，同等级、点数全加攻击；
   - 背包：回复药 ×3、小魔力水 ×2；
   - 答题正确率 accuracy（默认 0.9）。
   孩子的指挥：血少于 40% 喝药；否则挑一个打得最多的技能（剩 2 只以上时优先打两个 / 全体）；宠物能放技能就放，不然普通攻击。
   结果是「赢的场数 / 总场数」。 */
import { createBattle, beginRound, runRound, canUse, heroOf, petOf, partyOf, living, petSkillReady, petSkill, isSpell, type Battle, type Commands, type Command } from '../../src/core/battle/battle';
import { counter } from '../../src/core/stats/stats';
import { makeRng } from '../../src/core/rng';
import { G } from '../../src/core/data/content';
import { givePet, newEquip } from '../../src/core/progress/adventure';
import { plainBaseFor } from '../../src/core/forge/forge';
import { allocHero, heroPointsFree, allocPet, petPointsFree } from '../../src/core/progress/points';
import { newSave, setSave, skillV3Id, type SaveData } from '../../src/core/progress/save';
import type { BattleDef, Quality } from '../../src/core/data/types';
import { existsSync, readFileSync } from 'node:fs';

/** the nine gear-set schools (the sets are still per old school until equipment 3.0); the hero learns the skills 3.0
    school each grew into (skillV3Id): sword / hammer → 重击, blade → 连击, bow → 横扫, the four damage elements stay;
    earth magic became the 土 抗性 support school, so an earth-set hero casts 雷 spells */
export const SCHOOLS = ['sword', 'blade', 'hammer', 'bow', 'fire', 'water', 'wind', 'earth', 'thunder'] as const;
export type School = typeof SCHOOLS[number];
export const isWarrior = (s: School) => ['sword', 'blade', 'hammer', 'bow'].includes(s);
/** the simulation's fixed assumptions. 2026-12-15 (user, after the playtest): a child's real gear, not full orange —
 *  normal drops are white 55 % / green 28 % / blue 12 % (cfg.dropQuality), story bosses blue / purple; skills at level 2
 *  (between 1 and 3). `gear`: the colour of each worn piece before / from level 16. */
export const SIM = { skillLevel: 2, potions: 3, ethers: 2, maxRounds: 40,
  gear: {
    early: { weapon: 'blue', head: 'green', body: 'green', hands: 'green', feet: 'green', acc1: 'green', acc2: 'green' },
    late: { weapon: 'purple', head: 'blue', body: 'purple', hands: 'blue', feet: 'blue', acc1: 'purple', acc2: 'blue' },
  } as Record<'early' | 'late', Record<string, Quality>>, lateFrom: 16 };

/** the 童话伙伴 of the book before the one this battle belongs to (the pet a child at this point has) */
function storyPetBefore(regionOrder: number) {
  const r = G().regions.filter(x => x.order < regionOrder && x.storyPet).sort((a, b) => b.order - a.order)[0];
  return r?.storyPet ?? 'sprout_bunny';
}

/** a fully geared, fully pointed hero of `level` in `school`, with the story pet of the book before */
export function simHero(level: number, school: School, regionOrder: number): SaveData {
  const s = newSave(0);
  s.profile = { heroName: '模拟', avatar: 'avatar_01', createdAt: 0, playerId: 'p_sim' };
  setSave(s);
  const rng = makeRng(level * 31 + school.length);
  s.adventure.level = level;
  const cls = isWarrior(school) ? 'w' : 'm';
  const skills = [1, 2, 3, 4].filter(t => level >= t * 10).map(t => skillV3Id(school === 'earth' ? `m_thunder${t}` : `${cls}_${school}${t}`));
  for (const k of skills) s.skills.owned[k] = SIM.skillLevel;
  s.skills.owned.strike = 1;
  s.skills.loadout = [...skills, 'strike'];
  // a child's gear (2026-12-15): ordinary drops of the hero's level in SIM.gear's colours, with their 方向线 and 词条
  const wear = (id: string, slot: string, quality: Quality, lv?: number) => {
    const e = newEquip(s, id, quality, rng, { level: lv }); s.inventory.equipment.push(e); s.inventory.equipped[slot as 'weapon'] = e.uid;
  };
  const colours = SIM.gear[level >= SIM.lateFrom ? 'late' : 'early'];
  // the weapon is of the hero's own type (a 法杖 for the magic schools): since 2026-12-15 a weapon's 主属性 follow its type
  wear(weaponBaseFor(school, level), 'weapon', colours.weapon, level);
  for (const sl of ['head', 'body', 'hands', 'feet'] as const) wear(plainBaseFor(sl, level)!, sl, colours[sl], level);
  for (const sl of ['acc1', 'acc2'] as const) wear(plainBaseFor('acc', level)!, sl, colours[sl], level);
  allocHero(s, isWarrior(school) ? 'atk' : 'mp', heroPointsFree(s));
  s.pets = []; s.activePet = null;
  const p = givePet(s, storyPetBefore(regionOrder), level);
  if (p) { p.level = level; allocPet(p, 'atk', petPointsFree(p)); }
  s.inventory.items = { potion_m: SIM.potions, ether: SIM.ethers };
  return s;
}

/** the highest plain weapon base not above `level` of the school's weapon type (warriors their own, mages a 法杖) */
export function weaponBaseFor(school: School, level: number): string {
  const wt = isWarrior(school) ? school : 'staff';
  const all = Object.values(G().common.equipment).filter(d => d.slot === 'weapon' && d.wtype === wt && d.quality === 'white' && !d.effectId && !d.pvp && !d.setId && !Object.keys(d.special ?? {}).length)
    .sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1));
  return (all.find(d => d.level <= level) ?? all[all.length - 1]).id;
}
/** a careful child's orders for this round */
export function policy(b: Battle): Commands {
  const h = heroOf(b), pet = petOf(b), party = partyOf(b), foes = living(b), out: Commands = {};
  const byHp = [...foes].sort((x, y) => x.hp - y.hp);
  const target = byHp[0];
  let hc: Command | undefined;
  if (h.alive && h.hp < h.maxHp * 0.4 && (party.items.potion_m ?? 0) > 0) hc = { kind: 'item', item: 'potion_m', target: h.key };
  else if (h.alive) {
    let best: Command = { kind: 'attack', target: target.key }, bestV = h.stats.atk + (h.stats.patk ?? 0);
    const cheapest = party.skills.filter(s => s.power > 0 && s.id !== 'strike').reduce((m, s) => Math.min(m, s.mpCost), 99);
    if (h.mp < cheapest && (party.items.ether ?? 0) > 0) best = { kind: 'item', item: 'ether', target: h.key };
    else for (const s of party.skills) {
      if (!canUse(b, s) || s.power <= 0) continue;
      const n = s.target === 'all' ? foes.length : s.target === 'two' ? Math.min(2, foes.length) : 1;
      const atkOf = h.stats.atk + ((isSpell(s) ? h.stats.matk : h.stats.patk) ?? 0);
      const v = atkOf * s.power * n * counter(s.element, target.element);
      if (v > bestV) { bestV = v; best = { kind: 'skill', skill: s.id, target: target.key }; }
    }
    hc = best;
  }
  if (hc) out[h.key] = hc;
  if (pet?.alive) {
    const ps = petSkill(pet);
    out[pet.key] = ps && petSkillReady(pet) ? { kind: 'petSkill', target: ps.target === 'ally' ? h.key : target.key } : { kind: 'attack', target: target.key };
  }
  return out;
}

/** one fight: 'win' or 'lose', and how many rounds it took */
export function runOne(save: SaveData, battleId: string, seed: number, accuracy: number) {
  const rng = makeRng(seed), kid = makeRng(seed * 7 + 1);
  const b = createBattle(save, battleId, rng);
  while (!b.result && b.round < SIM.maxRounds) {
    beginRound(b, rng);
    if (b.result) break;
    runRound(b, policy(b), { me: kid.chance(accuracy) }, rng);
  }
  const h = heroOf(b);
  return { win: b.result === 'win', rounds: b.round, hpLeft: h.alive ? h.hp / h.maxHp : 0 };
}

export interface BattleRow { region: string; order: number; id: string; level: number; boss: boolean; school: School; win: number; rounds: number; hpLeft: number }
/** every story battle (chapter and field fights) whose recommended level is ≥ `minLevel`, for every school */
export function storyBattles(minLevel: number): { region: string; order: number; def: BattleDef; boss: boolean }[] {
  const out: { region: string; order: number; def: BattleDef; boss: boolean }[] = [];
  for (const r of [...G().regions].sort((a, b) => a.order - b.order))
    for (const d of Object.values(r.battles)) if (d.recLevel >= minLevel && !d.challenge)
      out.push({ region: r.id, order: r.order, def: d, boss: d.waves.flat().some(id => r.monsters[id]?.boss) });
  return out;
}
/** pass rates of every story battle from `minLevel` on, per school; `n` fights each */
export function simulate(minLevel = 15, n = 200, accuracy = 0.9, schools: readonly School[] = SCHOOLS): BattleRow[] {
  const rows: BattleRow[] = [];
  for (const sb of storyBattles(minLevel)) for (const school of schools) {
    let win = 0, rounds = 0, hp = 0;
    for (let i = 0; i < n; i++) {
      const r = runOne(simHero(sb.def.recLevel, school, sb.order), sb.def.id, i + 1, accuracy);
      if (r.win) win++; rounds += r.rounds; hp += r.hpLeft;
    }
    rows.push({ region: sb.region, order: sb.order, id: sb.def.id, level: sb.def.recLevel, boss: sb.boss, school, win: win / n, rounds: rounds / n, hpLeft: hp / n });
  }
  return rows;
}
/** how much a group of monsters is lifted: hp, atk and def multipliers */
export interface Mul { hp: number; atk: number; def: number }
const ORIGINAL = new Map<string, Record<string, number>>();
/** the stats before the story balance pass (tools/content/story-balance.json `base`), when it has run */
const BASE: Record<string, Record<string, number>> = existsSync('tools/content/story-balance.json') ? JSON.parse(readFileSync('tools/content/story-balance.json', 'utf8')).base ?? {} : {};
/** multiplies the table stats of one book's plain monsters (boss = false) or its boss (boss = true), from the original
 *  stats (before patch-story-balance.mjs; calling it again replaces the earlier multiplier) */
export function scaleGroup(regionId: string, boss: boolean, mul: Mul) {
  const r = G().regions.find(x => x.id === regionId)!;
  for (const m of Object.values(r.monsters)) {
    if (!!m.boss !== boss) continue;
    const key = `${regionId}/${m.id}`;
    if (!ORIGINAL.has(key)) ORIGINAL.set(key, { ...(BASE[key] ?? m.stats) });
    const o = ORIGINAL.get(key)!;
    m.stats = { ...o, hp: Math.round(o.hp * mul.hp), atk: Math.round(o.atk * mul.atk), def: Math.round(o.def * mul.def) };
  }
}
/** pass rate of one book's plain fights or its boss fight, every school, `n` fights each */
export function groupRate(regionId: string, boss: boolean, n: number, accuracy: number, schools: readonly School[] = SCHOOLS) {
  const sbs = storyBattles(0).filter(x => x.region === regionId && x.boss === boss);
  let win = 0, total = 0;
  const per: Record<string, number> = {};
  for (const school of schools) {
    let w = 0, t = 0;
    for (const sb of sbs) for (let i = 0; i < n; i++) { if (runOne(simHero(sb.def.recLevel, school, sb.order), sb.def.id, i + 1, accuracy).win) w++; t++; }
    per[school] = w / t; win += w; total += t;
  }
  return { win: win / total, per };
}
/** average pass rate of the rows that match */
export const meanWin = (rows: BattleRow[], f: (r: BattleRow) => boolean) => { const x = rows.filter(f); return x.reduce((s, r) => s + r.win, 0) / Math.max(1, x.length); };
