/* Battle maths, kept apart from the screen: fighters, type matchups, damage, wild encounters and rewards.
   A move only lands when the child answers its English question; see scenes/Battle.ts for the turn flow. */
import { U, petOf, petState, statsAt, movesAt, randInt, addXp, addCoins, addItems, trainerWins, canEvolve, type XpResult } from './rules';
import { memoryLevel, maxMemoryLevel, learnedWords } from './memory';
import { progress, save } from './save';
import type { ItemCount } from './types';

export interface Fighter {
  id: string; level: number; stage: number; type: string; words: string[];
  hp: number; max: number; atk: number; def: number; moves: string[];
  /** next enemy attack is blocked */
  shield: boolean;
  /** next landed hit is multiplied by this */
  boost: number;
}
export function fighter(id: string, level: number, stage = 0): Fighter {
  const s = statsAt(id, level, stage), p = petOf(id);
  return { id, level, stage, type: p.type, words: p.words, hp: s.hp, max: s.hp, atk: s.atk, def: s.def, moves: movesAt(id, level), shield: false, boost: 1 };
}
export const ownFighter = (id: string) => { const st = petState(id)!; return fighter(id, st.level, st.stage); };

/** ×strong, ×weak or ×1 for a move type against a defender type */
export function effectiveness(moveType: string, defType: string) {
  const t = U.types[moveType];
  return t.strong.includes(defType) ? U.growth.strong : t.weak.includes(defType) ? U.growth.weak : 1;
}

export interface Hit { damage: number; eff: number; own: boolean; combo: number }
/** damage of a landed move; streak = right answers in a row (this one included), ownWord = the question was the pet's own word */
export function hit(att: Fighter, def: Fighter, moveId: string, o: { streak?: number; ownWord?: boolean; enemy?: boolean } = {}): Hit {
  const m = U.moves[moveId], g = U.growth;
  const eff = effectiveness(m.type, def.type);
  const combo = Math.min(Math.max(0, (o.streak ?? 1) - 1), g.comboMax);
  let dmg = m.power * (att.atk / def.def) * g.damageScale * eff * (1 + g.comboStep * combo) * (0.9 + Math.random() * 0.2);
  if (o.ownWord) dmg *= g.ownWordBonus;
  if (att.boost !== 1) { dmg *= att.boost; att.boost = 1; }
  if (o.enemy) dmg *= g.enemyDamageScale;
  return { damage: Math.max(1, Math.round(dmg)), eff, own: !!o.ownWord, combo };
}
export const effectText = (eff: number) => (eff > 1 ? '效果拔群！' : eff < 1 ? '效果不太好…' : '');

/** the enemy picks a move: mostly its strongest, sometimes another */
export function enemyMove(f: Fighter) {
  const ms = f.moves.slice().sort((a, b) => U.moves[b].power - U.moves[a].power);
  return Math.random() < 0.6 ? ms[0] : ms[randInt(0, ms.length - 1)];
}

/** a random wild pet for a zone */
export function wildFor(zone: number) {
  const z = U.zones[zone];
  const id = z.wild[randInt(0, z.wild.length - 1)];
  const level = randInt(z.wildLevel[0], z.wildLevel[1]);
  return fighter(id, level, level >= 12 ? 1 : 0);
}

/** question words: learned words, weaker memories more often, never the same word twice in a row */
export function pickWord(last: string | null) {
  const pool = learnedWords(), top = maxMemoryLevel();
  let ws = pool.filter(w => w !== last); if (!ws.length) ws = pool;
  const weights = ws.map(w => top + 1 - memoryLevel(w));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ws.length; i++) { r -= weights[i]; if (r <= 0) return ws[i]; }
  return ws[ws.length - 1];
}

export type Opponent = { kind: 'wild'; zone: number } | { kind: 'trainer'; zone: number; id: string };
export interface Rewards { coins: number; items: ItemCount[]; xp: XpResult[]; firstWin: boolean; evolveReady: string[] }

/** pay out a win: xp for every pet that came, coins, items; a trainer pays in full the first time */
export function payWin(team: string[], beaten: Fighter[], opp: Opponent): Rewards {
  const g = U.growth;
  const xpEach = beaten.reduce((s, f) => s + f.level, 0) * g.xpPerEnemyLevel;
  let coins = 0, items: ItemCount[] = [], firstWin = false;
  if (opp.kind === 'wild') {
    coins = g.wildCoins + g.wildCoinsPerLevel * beaten[0].level;
    if (g.wildDrop && Math.random() < g.wildDropChance) items = [{ id: g.wildDrop, n: 1 }];
  } else {
    const t = U.trainers[opp.id];
    firstWin = trainerWins(opp.id) === 0;
    coins = firstWin ? t.coins : Math.round(t.coins * g.repeatTrainerShare);
    items = firstWin ? t.items : [];
    progress.trainers[opp.id] = trainerWins(opp.id) + 1;
    save();
  }
  addCoins(coins);
  addItems(items);
  const before = team.map(id => ({ id, ready: canEvolve(id) }));
  const xp = team.map(id => addXp(id, xpEach));
  const evolveReady = before.filter(b => !b.ready && canEvolve(b.id)).map(b => b.id);
  return { coins, items, xp, firstWin, evolveReady };
}
