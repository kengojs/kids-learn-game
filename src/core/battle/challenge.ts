/* 首领挑战 (GDD §10.1.1, design/boss-challenge-spec.md): every storybook boss the child has beaten in the story can be
   fought again from one place, at four difficulties: 普通 (as in the story) → 困难 → 噩梦 → 地狱. A difficulty opens once
   the one before it is won against that boss. Harder tiers lift the boss (level, HP, attack, every resistance), call
   helpers more often, and give the helpers their own tricks (护主 / 治疗 / 鼓舞 / 自爆 / 复活). The boss is the same alone
   or in a party; a party meets more helpers. Rewards and drop rates rise with the tier.
   Pure rules on top of the content tables: no Phaser, no save global (the save is passed in). Numbers live in
   common.xlsx › config › bossChallenge (tools/content/patch-boss-challenge.mjs). */
import { cfg, G } from '../data/content';
import type { BattleDef, MonsterDef, Quality, RegionDef, Reward } from '../data/types';
import type { SaveData } from '../progress/save';

/** a helper's trick: 护主 cuts the boss's damage taken while it stands, 治疗 heals the boss every round, 鼓舞 raises the
    boss's attack every round, 自爆 hits our whole side when it falls, 复活 stands up again once the round after it falls */
export type MechId = 'guard' | 'heal' | 'rally' | 'blast' | 'revive';
export const MECHS: MechId[] = ['guard', 'heal', 'rally', 'blast', 'revive'];
/** how each trick is shown */
export const MECH_INFO: Record<MechId, { emoji: string; name: string }> = {
  guard: { emoji: '🛡️', name: '护主' }, heal: { emoji: '💚', name: '治疗' }, rally: { emoji: '📣', name: '鼓舞' },
  blast: { emoji: '💣', name: '自爆' }, revive: { emoji: '🔁', name: '复活' },
};

/** one difficulty (config bossChallenge.tiers[i]) */
export interface ChallengeTier {
  id: string; name: string; emoji: string;
  /** the boss (and its helpers) this many levels above the story */
  levelAdd: number;
  /** the boss's HP and attack × these */
  hp: number; atk: number;
  /** added to the boss's every element resistance (res_all) */
  res: number;
  /** the boss calls helpers every `every` rounds (0 = only at half HP, as in the story); `open` helpers stand by it from the start */
  every: number; open: number;
  /** below half HP the boss's attack rises by this much more (狂暴, 0 = none) */
  enrage: number;
  /** tricks per helper, and how many different tricks this boss's helpers share (they take turns) */
  mechs: number; mechKinds: number;
  /** added to every helper's resistance */
  minionRes: number;
  /** reward multipliers: exp, gold, every drop rate (legendaries use `legend`) */
  exp: number; gold: number; drop: number; legend: number;
  /** equipment colours of this tier's plain drops (missing = the usual boss colours) */
  quality?: Partial<Record<Quality, number>>;
  /** 保底: a won fight pays at least this many pieces of equipment (missing = 1) */
  equipMin?: number;
  /** the first win of this tier against a boss */
  first: Reward;
}
export interface BossChallengeConfig {
  /** most enemies standing at once: alone, and in a party */
  enemyMax: number; partyEnemyMax: number;
  /** trick strengths: guard = damage cut, heal = share of the boss's max HP a round, rally = attack raise (2 rounds),
      blast = power of the hit on each of ours, revive = share of HP it stands up with */
  mech: Record<MechId, number>;
  tiers: ChallengeTier[];
}
/** a fight's difficulty: tier index (0 = 普通) and the number of players (1 = alone) */
export interface Challenge { tier: number; size: number }

export const bossCfg = (): BossChallengeConfig => cfg().bossChallenge;
export const tierCount = () => bossCfg().tiers.length;
/** the tier's numbers (clamped to the table) */
export const tierOf = (t: number): ChallengeTier => { const ts = bossCfg().tiers; return ts[Math.max(0, Math.min(ts.length - 1, Math.floor(t) || 0))]; };

/** one boss of the list: its book, its story battle, the boss itself and the helper it calls */
export interface ChallengeBoss { region: RegionDef; battle: BattleDef; boss: MonsterDef; helper: string | null }
/** every storybook boss, in book order (the order the regions open) */
export function challengeBosses(): ChallengeBoss[] {
  const out: ChallengeBoss[] = [];
  for (const r of [...G().regions].sort((x, y) => x.order - y.order)) {
    const b = r.battles[r.finalBattle];
    if (!b) continue;
    const boss = b.waves.flat().map(id => r.monsters[id]).find(m => m?.boss);
    if (!boss) continue;
    out.push({ region: r, battle: b, boss, helper: boss.intents.find(i => i.summon)?.summon ?? null });
  }
  return out;
}
/** the list entry of a story boss battle, or null */
export const challengeBoss = (battleId: string) => challengeBosses().find(c => c.battle.id === battleId) ?? null;

/** has the story boss been beaten (the region's final battle won, or the tale cleared)? */
export function storyBossBeaten(save: SaveData, regionId: string): boolean {
  const r = G().regions.find(x => x.id === regionId), rs = save.regions[regionId];
  return !!r && !!rs && (!!rs.wins[r.finalBattle] || rs.cleared);
}
/** the highest tier won against this boss battle (-1 = none yet) */
export const bestTier = (save: SaveData, battleId: string) => save.bossChallenge?.[battleId] ?? -1;
/** may this tier of this boss be fought: the story boss is beaten, and every tier below it has been won here */
export function tierOpen(save: SaveData, battleId: string, tier: number): boolean {
  const c = challengeBoss(battleId);
  if (!c || tier < 0 || tier >= tierCount() || !Number.isInteger(tier)) return false;
  return storyBossBeaten(save, c.region.id) && bestTier(save, battleId) >= tier - 1;
}
/** after a won fight: record the tier; true when it is the first win of that tier (its first-clear gift is due) */
export function recordTierWin(save: SaveData, battleId: string, tier: number): boolean {
  const first = bestTier(save, battleId) < tier;
  if (first) (save.bossChallenge ??= {})[battleId] = tier;
  return first;
}

/** the fight's battle: the story's boss battle with this tier's name and nothing of the story's own rewards
    (first-clear gifts come from the tier); a party starts with one more helper per extra player */
export function challengeBattle(battleId: string, ch: Challenge): BattleDef {
  const c = challengeBoss(battleId);
  if (!c) throw new Error('not a boss battle ' + battleId);
  const t = tierOf(ch.tier), extra = c.helper ? Math.max(0, ch.size - 1) + t.open : 0;
  const max = ch.size > 1 ? bossCfg().partyEnemyMax : bossCfg().enemyMax;
  const wave = [...c.battle.waves.flat()];
  for (let i = 0; i < extra && wave.length < max; i++) wave.push(c.helper!);
  return { ...c.battle, waves: [wave], name: `👑 ${c.boss.name} · ${t.emoji}${t.name}`, recLevel: c.battle.recLevel + t.levelAdd, firstReward: {}, reward: {}, challenge: { ...ch } };
}

/** the monster as it fights at this tier: the boss lifted by the tier; a helper lifted to the same level, with its
    resistance raise. `lift` scales a monster to a level (dungeon.scaleMonster, passed in to keep imports one-way). */
export function challengeMonster(m: MonsterDef, tier: number, lift: (m: MonsterDef, level: number) => MonsterDef): MonsterDef {
  const t = tierOf(tier);
  if (!t.levelAdd && t.hp === 1 && t.atk === 1 && !t.res && !t.minionRes) return m;
  const up = lift(m, m.level + t.levelAdd);
  const res = { ...up.res, res_all: (up.res.res_all ?? 0) + (m.boss ? t.res : t.minionRes) };
  if (!m.boss) return { ...up, res };
  return { ...up, res, stats: { ...up.stats, hp: Math.round(up.stats.hp * t.hp), atk: Math.round(up.stats.atk * t.atk) } };
}

/** the tricks the n-th helper of this boss gets at this tier (0-based n counts every helper the fight has had): this
    boss's tricks are a fixed turn of the list (starting at the boss's place in the book order), the tier takes
    `mechKinds` of them and each helper `mechs` in turn */
export function helperMechs(bossId: string, tier: number, n: number): MechId[] {
  const t = tierOf(tier);
  if (t.mechs <= 0 || t.mechKinds <= 0) return [];
  const at = Math.max(0, challengeBosses().findIndex(c => c.boss.id === bossId));
  const kinds = Array.from({ length: Math.min(MECHS.length, t.mechKinds) }, (_, i) => MECHS[(at + i) % MECHS.length]);
  const out: MechId[] = [];
  for (let i = 0; i < Math.min(t.mechs, kinds.length); i++) out.push(kinds[(n * t.mechs + i) % kinds.length]);
  return [...new Set(out)];
}
/** helpers the boss calls at once: one, and one more for every extra player */
export const helpersPerCall = (ch: Challenge) => 1 + Math.max(0, ch.size - 1);
/** most enemies standing at once in this fight */
export const enemyCap = (ch: Challenge) => (ch.size > 1 ? bossCfg().partyEnemyMax : bossCfg().enemyMax);
/** does the boss call helpers this round (every `every` rounds, from that round on)? */
export const callsThisRound = (ch: Challenge, round: number) => { const e = tierOf(ch.tier).every; return e > 0 && round > 1 && (round - 1) % e === 0; };
