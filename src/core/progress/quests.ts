/* Quests, daily commissions and bonds (GDD §3.3–3.4). Main quests are the region's chapters;
   side quests come from NPCs; commissions are rolled from templates each day. */
import { G, cfg, region } from '../data/content';
import type { QuestDef, RegionDef } from '../data/types';
import { addItem, itemCount, regionState, today, type SaveData } from './save';
import { gainExp, grant, type Gains } from './adventure';
import { hash, makeRng, type Rng } from '../rng';
import type { Battle } from '../battle/battle';
import { anyTaleOpen, taleCommissionReward, TALE_COMMISSION } from './tales';

export type QuestStatus = 'locked' | 'available' | 'active' | 'ready' | 'done';

function requirementMet(save: SaveData, r: RegionDef, q: QuestDef) {
  if (!q.requires) return true;
  const rs = regionState(r.id);
  if (q.requires.startsWith('chapter:')) return rs.chapter >= Number(q.requires.slice(8));
  return rs.quests[q.requires] === 'done';
}
export function questProgress(save: SaveData, regionId: string, q: QuestDef) {
  const rs = regionState(regionId);
  switch (q.goal.kind) {
    case 'collect': return Math.min(q.goal.n, itemCount(q.goal.target));
    case 'level': return Math.min(q.goal.n, save.adventure.bestLevel);
    default: return Math.min(q.goal.n, rs.questProgress[q.id] ?? 0);
  }
}
export function questStatus(save: SaveData, regionId: string, q: QuestDef): QuestStatus {
  const r = region(regionId), rs = regionState(regionId), st = rs.quests[q.id];
  if (st === 'done') return 'done';
  if (st === 'active' || st === 'ready') return questProgress(save, regionId, q) >= q.goal.n ? 'ready' : 'active';
  return requirementMet(save, r, q) ? 'available' : 'locked';
}
export function acceptQuest(save: SaveData, regionId: string, id: string) {
  const rs = regionState(regionId);
  if (questStatus(save, regionId, region(regionId).quests[id]) !== 'available') return false;
  rs.quests[id] = 'active';
  rs.questProgress[id] = 0;
  return true;
}
export function turnIn(save: SaveData, regionId: string, id: string, rng: Rng): Gains | null {
  const q = region(regionId).quests[id], rs = regionState(regionId);
  if (questStatus(save, regionId, q) !== 'ready') return null;
  if (q.goal.kind === 'collect') addItem(q.goal.target, -q.goal.n);
  rs.quests[id] = 'done';
  for (const [npc, n] of Object.entries(q.bond)) rs.bond[npc] = (rs.bond[npc] ?? 0) + n;
  const g = grant(save, q.reward, rng);
  g.levelUp = gainExp(save, g.exp);
  return g;
}

/** a won battle advances kill/win quests and commissions */
export function recordBattle(save: SaveData, b: Battle) {
  const r = region(b.regionId), rs = regionState(r.id);
  for (const q of Object.values(r.quests)) {
    if (rs.quests[q.id] !== 'active') continue;
    if (q.goal.kind === 'kill') rs.questProgress[q.id] = (rs.questProgress[q.id] ?? 0) + (b.kills[q.goal.target] ?? 0);
    if (q.goal.kind === 'win' && (q.goal.target !== 'field' || b.def.field)) rs.questProgress[q.id] = (rs.questProgress[q.id] ?? 0) + 1;
  }
  rollCommissions(save);
  for (const c of save.daily.commissions) if (!c.claimed) c.done = Math.min(c.n, c.done + (b.kills[c.target] ?? 0));
}

/* ---- daily commissions ---- */
export function rollCommissions(save: SaveData, day = today()) {
  if (save.daily.day === day) {
    // a book opened later in the day brings the 故事屋 commission at once (GDD §10.17)
    if (anyTaleOpen(save) && !save.daily.commissions.some(c => c.id === TALE_COMMISSION)) save.daily.commissions.push({ id: TALE_COMMISSION, target: 'tale', n: 1, done: 0, claimed: false });
    return save.daily.commissions;
  }
  const rng = makeRng(hash(`${day}:${save.profile?.createdAt ?? 0}`));
  // templates from every region the hero has reached
  const pool = G().regions.filter(r => regionOpen(save, r.id)).flatMap(r => r.commissions);
  const picks = rng.shuffle(pool).slice(0, 3);
  save.daily = { day, commissions: picks.map(c => ({ id: c.id, target: c.target, n: rng.int(c.min, c.max), done: 0, claimed: false })) };
  // the 故事屋 commission (GDD §10.17): read any ending, once a book is open
  if (anyTaleOpen(save)) save.daily.commissions.push({ id: TALE_COMMISSION, target: 'tale', n: 1, done: 0, claimed: false });
  return save.daily.commissions;
}
export function claimCommission(save: SaveData, id: string, rng: Rng) {
  const c = save.daily.commissions.find(x => x.id === id);
  if (!c || c.claimed || c.done < c.n) return null;
  const reward = id === TALE_COMMISSION ? taleCommissionReward(save) : G().regions.flatMap(r => r.commissions).find(x => x.id === id)!.reward;
  c.claimed = true;
  const g = grant(save, reward, rng);
  g.levelUp = gainExp(save, g.exp);
  return g;
}

/* ---- regions ---- */
export function regionOpen(save: SaveData, id: string) {
  const r = region(id);
  return !r.unlockAfter || regionState(r.unlockAfter).cleared;
}
export const bond = (regionId: string, npc: string) => regionState(regionId).bond[npc] ?? 0;
/** bond level for v bond points: how many of cfg.bondLevels (10 / 30 / 60 / 100) are reached */
export const bondLevel = (v: number) => cfg().bondLevels.filter(t => v >= t).length;
/** The bond scene (GDD §10.8) this NPC has waiting: the lowest-level unseen bond_<npc>_<n> knot whose level the bond has
   reached, or null. Example: 皮皮 at bond 25 (Lv 1) with bond_pipi_1 unseen → 'bond_pipi_1'. */
export function dueBondScene(regionId: string, npc: string): string | null {
  const rs = regionState(regionId), lv = bondLevel(bond(regionId, npc));
  const due = (region(regionId).bondScenes ?? []).filter(b => b.npc === npc && b.level <= lv && !rs.flags['seen:' + b.knot]);
  return due.sort((a, b) => a.level - b.level)[0]?.knot ?? null;
}
/** a bond scene was watched to its end: it is not offered again */
export function bondSceneSeen(regionId: string, knot: string) { regionState(regionId).flags['seen:' + knot] = true; }
