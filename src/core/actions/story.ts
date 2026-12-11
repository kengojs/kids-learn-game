/* Story, exploration, quests and village actions (online-server-spec §2.2): story.tags, story.finish, story.moment, village.rest, storyPet.claim,
   explore.chest, explore.finish, quest.accept, quest.turnIn, commission.claim, checkin.claim / makeup / chest. */
import { G } from '../data/content';
import type { RegionDef } from '../data/types';
import { regionState, type SaveData } from '../progress/save';
import { acceptQuest, turnIn, claimCommission, regionOpen, bondSceneSeen, bondLevel, bond } from '../progress/quests';
import { canCheckIn, checkIn, makeUp, makeupProblem, openChest as openCheckinChest, chestState, checkinChests } from '../progress/checkin';
import { applyTags, chapterNumber, chapterOfKnot, currentChapter, finishReading, grantStoryPet, restOpen, storyGold, type Tag } from '../../story/story';
import { grant, type Gains } from '../progress/adventure';
import { fillAll } from '../progress/vitals';
import { finishExplore } from '../../story/explore';
import { chestCount, chestOpened, openChest } from '../../story/chests';
import { knotMoments, knotTags, tagKey } from './ink';
import { argsOf, int, isObj, need, str, type ActCtx } from './core';

/** the tags that change the save (story.ts applyTags); the device sends only these */
export const SAVE_TAGS = ['pet', 'skill', 'give', 'equip', 'gold', 'clear', 'flag'];

/** an open region by id */
function openRegion(s: SaveData, v: unknown): RegionDef {
  const id = str(v, 'regionId');
  const r = G().regions.find(x => x.id === id);
  need(r, 'bad_region');
  need(regionOpen(s, id), 'region_locked', '这个故事还没开放');
  return r;
}

/** may this knot be played now: a chapter already reached, a bond scene whose bond level is reached, an NPC's chat */
function knotReachable(r: RegionDef, knot: string) {
  const rs = regionState(r.id);
  const ch = r.chapters.findIndex(c => c.knot === knot || knot.startsWith(c.knot + '_'));
  if (ch >= 0) return rs.cleared || ch <= rs.chapter;
  const bs = (r.bondScenes ?? []).find(b => b.knot === knot);
  if (bs) return bondLevel(bond(r.id, bs.npc)) >= bs.level;
  return Object.values(r.npcs).some(n => n.knot === knot);
}

export function storyTags(s: SaveData, raw: unknown, ctx: ActCtx) {
  const a = argsOf(raw), r = openRegion(s, a.regionId), knot = str(a.knot, 'knot');
  const known = knotTags(r.id, knot);
  need(known, 'bad_knot');
  need(knotReachable(r, knot), 'knot_locked');
  need(Array.isArray(a.tags) && a.tags.length > 0 && a.tags.length <= 50, 'bad_args', 'tags');
  const tags: Tag[] = (a.tags as unknown[]).map(t => {
    need(isObj(t), 'bad_args', 'tags');
    const tag = str(t.tag, 'tag', 40), arg = typeof t.arg === 'string' ? t.arg.trim() : '';
    need(known.has(tagKey(`${tag}: ${arg}`)) || (!arg && known.has(tagKey(tag))), 'bad_tag');
    return { tag, arg };
  });
  return applyTags(s, r.id, tags, ctx.rng);
}

export function storyFinish(s: SaveData, raw: unknown) {
  const a = argsOf(raw), r = openRegion(s, a.regionId), knot = str(a.knot, 'knot');
  need(knotTags(r.id, knot), 'bad_knot');
  const rs = regionState(r.id);
  const bs = (r.bondScenes ?? []).find(b => b.knot === knot);
  if (bs) {
    need(bondLevel(bond(r.id, bs.npc)) >= bs.level, 'knot_locked');
    bondSceneSeen(r.id, knot);
    return { chapter: rs.chapter, cleared: rs.cleared };
  }
  // a chapter is finished in order: only the current one
  need(currentChapter(r.id)?.knot === knot, 'chapter_skip', '要按顺序读故事');
  if (a.vars !== undefined) {
    need(isObj(a.vars), 'bad_args', 'vars');
    const keep = new Set(r.inkVars ?? []), vars: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(a.vars)) if (keep.has(k) && (typeof v === 'string' ? v.length <= 200 : typeof v === 'number' ? Number.isFinite(v) : typeof v === 'boolean')) vars[k] = v as string | number | boolean;
    rs.vars = vars;
  }
  // story gold (GDD §10.2.1): reading a main chapter to the end, once per chapter
  let gold = 0;
  const flag = 'gold:read:' + knot;
  if (!rs.flags[flag]) {
    const c = G().common.config, at = chapterOfKnot(r.id, knot)!;
    gold = storyGold(c.storyReadGold, c.storyGoldGrowth, chapterNumber(r.id, at.index));
    rs.flags[flag] = true;
    s.currencies.gold += gold;
  }
  finishReading(r.id);
  return { chapter: rs.chapter, cleared: rs.cleared, gold };
}

/** story gold (GDD §10.2.1): a right choice, a hands-on moment or a filled word gap in a main chapter (or a knot of it).
   args { regionId, knot, n }: n numbers the moments of one reading in order (0, 1, 2 …); each (knot, n) pays once
   ever, and n stays under the knot's count of choices and hands-on tags, so a replay or a forged call cannot farm. */
export function storyMoment(s: SaveData, raw: unknown, ctx: ActCtx): Gains | null {
  const a = argsOf(raw), r = openRegion(s, a.regionId), knot = str(a.knot, 'knot');
  const max = knotMoments(r.id, knot);
  need(max !== null, 'bad_knot');
  need(knotReachable(r, knot), 'knot_locked');
  const at = chapterOfKnot(r.id, knot);
  need(at, 'refused', '只有主线故事有金币');
  need(max > 0, 'refused');
  const n = int(a.n, 'n', 0, max - 1);
  const rs = regionState(r.id), flag = `gold:m:${knot}:${n}`;
  if (rs.flags[flag]) return null; // already paid: not an error, the device just shows no coins
  rs.flags[flag] = true;
  const c = G().common.config;
  return grant(s, { gold: storyGold(c.storyMomentGold, c.storyGoldGrowth, chapterNumber(r.id, at.index)) }, ctx.rng);
}

/** 战前修整 (GDD §3.5): the free rest in the village before the chapter's battle fills the hero and every pet, once
   per chapter */
export function villageRest(s: SaveData, raw: unknown) {
  const a = argsOf(raw), r = openRegion(s, a.regionId);
  need(restOpen(r.id), 'refused', '现在不用休息（每章首领战前可以休息一次）');
  regionState(r.id).flags['rested:' + currentChapter(r.id)!.knot] = true;
  fillAll(s);
  return { ok: true };
}

export function storyPetClaim(s: SaveData, raw: unknown) {
  const a = argsOf(raw), r = openRegion(s, a.regionId);
  need(regionState(r.id).cleared, 'not_cleared', '故事还没讲完');
  const p = grantStoryPet(s, r.id);
  need(p, 'already_claimed', '已经有这个伙伴了');
  return p;
}

/** an exploration scene of an open region, reached by the story (its chapter is reached, or it belongs to none) */
function exploreOf(s: SaveData, a: Record<string, unknown>) {
  const r = openRegion(s, a.regionId), id = str(a.exploreId, 'exploreId'), def = r.explores?.[id];
  need(def, 'bad_explore');
  const rs = regionState(r.id), ch = r.chapters.findIndex(c => c.explore === id);
  need(ch < 0 || rs.cleared || ch <= rs.chapter, 'explore_locked');
  return { r, def };
}
export function exploreChest(s: SaveData, raw: unknown, ctx: ActCtx) {
  const a = argsOf(raw), { r, def } = exploreOf(s, a);
  const i = int(a.index, 'index', 0, chestCount(def.id) - 1);
  need(!chestOpened(r.id, def.id, i), 'already_claimed', '这个宝箱已经打开过了');
  const extra: { gem?: string } = {};
  const equip = openChest(s, r.id, def.id, i, ctx.rng, extra);
  need(equip, 'already_claimed');
  return { equip, gem: extra.gem ?? null };
}
export function exploreFinish(s: SaveData, raw: unknown, ctx: ActCtx) {
  const a = argsOf(raw), { r, def } = exploreOf(s, a);
  const g = finishExplore(s, r.id, def, ctx.rng);
  need(g, 'already_claimed', '奖励已经领过了');
  return g;
}

function questOf(s: SaveData, raw: unknown) {
  const a = argsOf(raw), r = openRegion(s, a.regionId), id = str(a.questId, 'questId');
  need(r.quests[id], 'bad_quest');
  return { r, id };
}
export function questAccept(s: SaveData, raw: unknown) {
  const { r, id } = questOf(s, raw);
  need(acceptQuest(s, r.id, id), 'bad_state', '现在不能接这个任务');
  return { ok: true };
}
export function questTurnIn(s: SaveData, raw: unknown, ctx: ActCtx) {
  const { r, id } = questOf(s, raw);
  need(regionState(r.id).quests[id] !== 'done', 'already_claimed', '这个任务已经交过了');
  const g = turnIn(s, r.id, id, ctx.rng);
  need(g, 'bad_state', '任务还没完成');
  return g;
}
export function commissionClaim(s: SaveData, raw: unknown, ctx: ActCtx) {
  const a = argsOf(raw), id = str(a.id, 'id'), c = s.daily.commissions.find(x => x.id === id);
  need(c, 'bad_commission');
  need(!c.claimed, 'already_claimed', '已经领过了');
  const g = claimCommission(s, id, ctx.rng);
  need(g, 'bad_state', '委托还没完成');
  return g;
}
export function checkinClaim(s: SaveData, _raw: unknown, ctx: ActCtx) {
  need(canCheckIn(s, ctx.day), 'already_claimed', '今天已经签到过了');
  return checkIn(s, ctx.rng, ctx.day)!;
}
/** 补签 (GDD §9): a missed earlier date of this month, for gold — args { date } */
export function checkinMakeup(s: SaveData, raw: unknown, ctx: ActCtx) {
  const date = int(argsOf(raw).date, 'date', 1, 31);
  const why = makeupProblem(s, date, ctx.day);
  need(!why, 'refused', why);
  return makeUp(s, date, ctx.rng, ctx.day)!;
}
/** open one of the month's sign-in chests — args { need } (the chest's day count, 0 = the full month) */
export function checkinChest(s: SaveData, raw: unknown, ctx: ActCtx) {
  const n = int(argsOf(raw).need, 'need', 0, 31);
  need(checkinChests().some(c => c.need === n), 'bad_args', 'need');
  const st = chestState(s, n, ctx.day);
  need(st !== 'open', 'already_claimed', '这个宝箱已经领过了');
  need(st === 'ready', 'refused', '签到天数还不够');
  return openCheckinChest(s, n, ctx.rng, ctx.day)!;
}
