/* Ink runtime for region stories. Lines starting "@id " are spoken by that NPC (or "@hero"); others are
   narration. Tags give rewards (# pet / # skill / # give / # equip / # gold), mark the region cleared
   (# clear) or gate the chapter on a battle (# battle: id). Chapter progress lives in the save. */
import { Story } from 'inkjs';
import { G, cfg, region } from '../core/data/content';
import type { ChapterDef, RegionDef, BattleDef } from '../core/data/types';
import { S, regionState, heroAvatar, heroLook, type SaveData } from '../core/progress/save';
import { grant, givePet, type Gains } from '../core/progress/adventure';
import { weaponType } from '../core/stats/stats';

/** the hero's picture id holding the worn weapon (sword / blade / hammer / bow; a staff has no suffix), like the hero page
 *  and battle (2026-12-15 playtest: the story showed a staff for a sword hero). Example: 'boy1@sword' */
export const heroPicId = (save: SaveData) => { const wt = weaponType(save); return heroLook(save) + (wt === 'staff' ? '' : '@' + wt); };
import type { Rng } from '../core/rng';

/** the reason of a wrong turn on this beat, or null */
export const failOf = (b: Beat) => b.tags.find(t => t.tag === 'fail')?.arg ?? null;

export type Beat =
  | { kind: 'line'; speaker: string | null; text: string; tags: Tag[] }
  | { kind: 'choice'; options: string[]; tags: Tag[] };
export interface Tag { tag: string; arg: string }

const parseTags = (raw: string[]): Tag[] => raw.map(t => {
  const m = t.trim().match(/^(\w+)\s*:?\s*(.*)$/);
  return m ? { tag: m[1], arg: m[2].trim() } : { tag: t.trim(), arg: '' };
});

/* Branching stories (GDD §10.5): a line tagged "# fail: why" is a wrong turn — the scene stops and offers to redo the part
   from the last "# checkpoint" (or the chapter from its start). Ink VARs are kept between chapters (regionState.vars),
   so a choice in one chapter can change a later one. */
export class StoryRun {
  private story: Story;
  private startState: string;
  private checkpointState: string;
  private lastChoice: { state: string; index: number } | null = null;
  constructor(private regionId: string, knot: string, heroName: string) {
    this.story = new Story(region(regionId).ink as never);
    try { this.story.variablesState.$('hero', heroName); } catch { /* story has no hero variable */ }
    for (const [k, v] of Object.entries(regionState(regionId).vars ?? {})) {
      if (this.story.variablesState.GlobalVariableExistsWithName(k)) this.story.variablesState.$(k, v);
    }
    this.story.ChoosePathString(knot);
    this.startState = this.checkpointState = this.story.state.ToJson();
  }
  /** back to the last checkpoint ('checkpoint') or the knot's first line ('start') */
  restore(to: 'checkpoint' | 'start') { this.story.state.LoadJson(to === 'start' ? this.startState : this.checkpointState); this.lastChoice = null; }
  /** after a wrong turn while skipping: take the last choice again with its next option (false = none left) */
  retryNextOption(): boolean {
    const c = this.lastChoice;
    if (!c) return false;
    this.story.state.LoadJson(c.state);
    if (c.index + 1 >= this.story.currentChoices.length) return false;
    this.choose(c.index + 1);
    return true;
  }
  /** keep the story's variables for the next chapters (called when a chapter is finished the right way) */
  saveVars() { regionState(this.regionId).vars = this.vars(); }
  /** the story's variables worth keeping (the region's inkVars) */
  vars() {
    const out: Record<string, string | number | boolean> = {};
    for (const k of region(this.regionId).inkVars ?? []) {
      const v = this.story.variablesState.$(k);
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    }
    return out;
  }
  /** next beat, or null when the knot ends */
  next(): Beat | null {
    const s = this.story;
    while (s.canContinue) {
      const before = s.state.ToJson(); // kept for a "# checkpoint" on this line
      const text = s.Continue()!.trim();
      const tags = parseTags(s.currentTags ?? []);
      if (!text && !tags.length) continue;
      if (tags.some(t => t.tag === 'checkpoint')) this.checkpointState = before; // a redo starts again from this line
      if (!text) { // a tag-only line: attach to an empty beat so effects still apply
        return { kind: 'line', speaker: null, text: '', tags };
      }
      const m = text.match(/^@(\w+)\s+([\s\S]*)$/);
      return { kind: 'line', speaker: m ? m[1] : null, text: m ? m[2] : text, tags };
    }
    if (s.currentChoices.length) return { kind: 'choice', options: s.currentChoices.map(c => c.text.replace(/^@\w+\s+/, '')), tags: [] };
    return null;
  }
  choose(i: number) { this.lastChoice = { state: this.story.state.ToJson(), index: i }; this.story.ChooseChoiceIndex(i); }
  /** would option i of the choice on screen lead to a wrong turn (a # fail before the next choice or the knot's end)?
     Reads ahead on a copy of the state and puts everything back (story gold pays a right choice at once, GDD §10.2.1). */
  leadsAstray(i: number): boolean {
    const state = this.story.state.ToJson(), cp = this.checkpointState, last = this.lastChoice;
    let astray = false;
    try {
      this.story.ChooseChoiceIndex(i);
      for (let n = 0; n < 400; n++) {
        const b = this.next();
        if (!b || b.kind === 'choice') break;
        if (failOf(b) !== null) { astray = true; break; }
      }
    } finally {
      this.story.state.LoadJson(state); this.checkpointState = cp; this.lastChoice = last;
    }
    return astray;
  }
}

export function speakerInfo(regionId: string, id: string | null, save: SaveData) {
  if (!id) return null;
  if (id === 'hero') {
    const a = G().common.avatars.find(x => x.id === heroAvatar(save));
    return { id: heroPicId(save), name: save.profile?.heroName ?? '勇者', emoji: a?.emoji ?? '🧒' };
  }
  const n = region(regionId).npcs[id];
  return n ? { id, name: n.name, emoji: n.emoji } : { id, name: id, emoji: '❔' };
}

/** the Kokoro voice a speaker's lines are recorded in (region.xlsx `voice.<id>`; the hero's follows the chosen look,
   common.xlsx avatars.voice), or undefined for the narrator */
export function voiceOf(regionId: string, id: string | null, save: SaveData): string | undefined {
  if (!id) return undefined;
  if (id === 'hero') return G().common.avatars.find(x => x.id === heroAvatar(save))?.voice;
  return region(regionId).voices[id];
}

/** apply a beat's reward tags; returns what was given (for the toast) */
export function applyTags(save: SaveData, regionId: string, tags: Tag[], rng: Rng): Gains | null {
  let g: Gains | null = null;
  const rs = regionState(regionId);
  for (const { tag, arg } of tags) {
    const [a, b] = arg.split(/\s+/);
    const flag = `tag:${tag}:${arg}`;
    if (['pet', 'skill', 'give', 'equip', 'gold'].includes(tag)) {
      if (rs.flags[flag]) continue; // story rewards are given once, even if the knot is replayed
      rs.flags[flag] = true;
    }
    if (tag === 'pet') g = grant(save, { pet: a }, rng, g ?? undefined);
    if (tag === 'skill') {
      // the story's first skill teaches 火克木 with 炎爆弹; a hero who chose a sword / hammer / blade / bow also gets the
      // first skill of their weapon's school then (2026-12-15 playtest: a sword hero was only taught a spell)
      const extra = a === 'm_fire1' ? cfg().weaponStarterSkill?.[weaponType(save)] : undefined;
      g = grant(save, { skill: extra && !save.skills.owned[extra] ? [a, extra] : [a] }, rng, g ?? undefined);
    }
    if (tag === 'give') g = grant(save, { items: { [a]: Number(b ?? 1) } }, rng, g ?? undefined);
    if (tag === 'equip') g = grant(save, { equip: [a] }, rng, g ?? undefined);
    if (tag === 'gold') g = grant(save, { gold: Number(a) }, rng, g ?? undefined);
    if (tag === 'clear') rs.cleared = true;
    if (tag === 'flag') rs.flags[a] = true;
  }
  return g;
}

/* ---- story gold (GDD §10.2.1, 2026-12-11) ---- */
/** the main chapter a knot belongs to (its own chapter, or the chapter "ch3" of a knot "ch3_door"), or null */
export function chapterOfKnot(regionId: string, knot: string): { chapter: ChapterDef; index: number } | null {
  const chs = region(regionId).chapters ?? [];
  const index = chs.findIndex(c => c.knot === knot || knot.startsWith(c.knot + '_'));
  return index < 0 ? null : { chapter: chs[index], index };
}
/** a chapter's number counted across every tale in reading order (小红帽 ch1 = 1, its last chapter + 1 = 三只小猪 ch1 …) */
export function chapterNumber(regionId: string, index: number): number {
  const before = G().regions.filter(r => r.order < region(regionId).order).reduce((n, r) => n + (r.chapters?.length ?? 0), 0);
  return before + index + 1;
}
/** the story gold for a chapter: base × (1 + growth × (number − 1)), rounded, at least 1
   (e.g. base 3, growth 0.1: chapter 1 → 3, chapter 11 → 6, chapter 41 → 15) */
export function storyGold(base: number, growth: number, chapterNo: number): number {
  return Math.max(1, Math.round(base * (1 + growth * (chapterNo - 1))));
}

/* ---- chapters ---- */
export function currentChapter(regionId: string): ChapterDef | null {
  return region(regionId).chapters[regionState(regionId).chapter] ?? null;
}
/** 'explore' = the chapter's exploration scene comes first; 'read' = its story still has to be read;
   'battle' = read, its battle is next; 'done' = region story finished. A chapter already read never asks
   for its exploration (saves from before explorations existed). */
export type ChapterStep = 'explore' | 'read' | 'battle' | 'done';
export function chapterStep(regionId: string): ChapterStep {
  const c = currentChapter(regionId);
  if (!c) return 'done';
  const flags = regionState(regionId).flags;
  if (flags['read:' + c.knot]) return 'battle';
  return c.explore && !flags['explored:' + c.explore] ? 'explore' : 'read';
}
/** the story review: for each chapter, whether its story and its exploration can be replayed */
export function reviewable(regionId: string) {
  const r = region(regionId), rs = regionState(regionId);
  return r.chapters.map((c, i) => {
    const passed = rs.cleared || i < rs.chapter, read = passed || !!rs.flags['read:' + c.knot];
    return { chapter: c, index: i, story: read, explore: !!c.explore && (read || !!rs.flags['explored:' + c.explore]) };
  });
}
/** the scene (and its data) that carries on the main story from here */
export function chapterScene(regionId: string): { key: string; data?: object } {
  const step = chapterStep(regionId), c = currentChapter(regionId);
  if (step === 'explore') return { key: 'Explore', data: { id: c!.explore } };
  if (step === 'read') return { key: 'Story' };
  if (step === 'battle') return { key: 'Battle', data: { battle: c!.battle } };
  return { key: 'Hub' };
}
/** the free rest in the village before a chapter's battle (GDD §3.5 战前修整): once per chapter, while that chapter's
   story is read and its battle is next. Example: chapter 2 read, not fought, not rested → true; after resting → false */
export function restOpen(regionId: string): boolean {
  const c = currentChapter(regionId);
  return prepPhase(S()) && !!c && chapterStep(regionId) === 'battle' && !regionState(regionId).flags['rested:' + c.knot];
}
/** 战前修整 starts once the hero has a pet (GDD §3.5): in the first tale the story comes first — its first battle is
   fought straight after chapter 1, and only after the story gives the first pet (小红帽 ch2, 芽芽兔) does the child go
   back to the village to rest and train before a chapter battle */
export const prepPhase = (save: SaveData) => save.pets.length > 0;
/** a story seen for the first time cannot be skipped and waits for its voice (GDD §10.8): a chapter not read yet,
   or a bond scene not seen yet. Replays (再看一遍, 故事回顾) and NPC chats are free. */
export function firstViewing(regionId: string, knot: string, isChapter: boolean): boolean {
  const r = region(regionId), rs = regionState(regionId);
  if (isChapter) {
    const i = r.chapters.findIndex(c => c.knot === knot);
    return !rs.cleared && i >= rs.chapter && !rs.flags['read:' + knot];
  }
  return knot.startsWith('bond_') && !rs.flags['seen:' + knot];
}
export function finishReading(regionId: string) {
  const c = currentChapter(regionId);
  if (!c) return;
  const rs = regionState(regionId);
  rs.flags['read:' + c.knot] = true;
  if (!c.battle) rs.chapter++;
  if (rs.chapter >= region(regionId).chapters.length) rs.cleared = true; // safety net next to the # clear tag
}
/** a won battle: moves the chapter on if it was this chapter's gate */
/** The chapter a field battle opens with: its `opensAt` chapter if set, else the first chapter whose recommended level reaches the field's (the last
   chapter for a field above them all). GDD §10.1: fields open with the story, not just by level. */
export function fieldUnlockChapter(r: Pick<RegionDef, 'chapters'>, b: Pick<BattleDef, 'recLevel' | 'opensAt'>): ChapterDef | null {
  const named = b.opensAt ? r.chapters.find(c => c.knot === b.opensAt) : undefined;
  if (named) return named;
  return r.chapters.find(c => c.recLevel >= b.recLevel) ?? r.chapters[r.chapters.length - 1] ?? null;
}
/** true when the field can be fought: the region is cleared, or its chapter is passed or its story has been read */
export function fieldOpen(regionId: string, battleId: string): boolean {
  const r = region(regionId), b = r.battles[battleId], rs = regionState(regionId);
  if (!b || rs.cleared) return !!b;
  const c = fieldUnlockChapter(r, b);
  if (!c) return true;
  return r.chapters.indexOf(c) < rs.chapter || !!rs.flags['read:' + c.knot];
}
/** the boss battle the village offers again and again (GDD §10.1): the region's final battle, once it has been won
   (or the tale is cleared); null before that */
export function bossRematch(regionId: string): BattleDef | null {
  const r = region(regionId), b = r.battles[r.finalBattle], rs = regionState(regionId);
  return b && (rs.wins[b.id] || rs.cleared) ? b : null;
}
export function storyBattleWon(regionId: string, battleId: string) {
  const r = region(regionId), rs = regionState(regionId), c = currentChapter(regionId);
  let advanced = false;
  if (c && c.battle === battleId && rs.flags['read:' + c.knot]) { rs.chapter++; advanced = true; }
  if (battleId === r.finalBattle && !r.chapters.slice(rs.chapter).length) rs.cleared = true;
  return advanced;
}

/** A finished fairy tale gives its own pet (the region's storyPet), once. Asked every time the village opens, so a
   save that finished the tale before story pets existed gets it too. The pet starts at level 1 (2026-12-12, user:
   a new friend grows up with the child, like every other pet). Returns the new pet, or null. */
export function grantStoryPet(save: SaveData, regionId: string) {
  const r = region(regionId);
  if (!r.storyPet || !regionState(regionId).cleared) return null;
  return givePet(save, r.storyPet, 1);
}
/** who stands on the stage of a region's clear animation (GDD §10.7): the hero, the region's companion NPCs, then its
   story pet. Example: clearCast('xinxin_meadow', save) → hero, lulu, pipi, red_hood */
export function clearCast(regionId: string, save: SaveData): { id: string; emoji: string; name: string }[] {
  const r = region(regionId);
  const a = G().common.avatars.find(x => x.id === heroAvatar(save));
  const cast = [{ id: heroPicId(save), emoji: a?.emoji ?? '🧒', name: save.profile?.heroName ?? '勇者' }];
  for (const n of Object.values(r.npcs)) if (n.companion) cast.push({ id: n.id, emoji: n.emoji, name: n.name });
  const p = r.storyPet ? G().common.pets[r.storyPet] : undefined;
  if (p) cast.push({ id: r.storyPet, emoji: p.emoji, name: p.name });
  return cast;
}
/** the region whose tale gives this pet, if it is a story pet */
export const storyPetRegion = (petId: string) => G().regions.find(r => r.storyPet === petId) ?? null;
