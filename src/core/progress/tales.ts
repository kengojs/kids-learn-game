/* 故事屋 picture books (GDD §10.17): which books are open, walking a reading path, the quiz, and the rewards of an ending.
   No Phaser; the server runs finishTale through the tale.finish action (core/actions/tales.ts).
   - Every book is open at any time (user 2026-12-04: reading is learning, not a reward for it); the reader walks
     the child through the book's new words first and translates any word tapped.
   - Rewards come once per ending: a new ending pays by its type (cfg.tales), opens a magic chest (chestTypes), refreshes
     the story exp buff and pays the pages read aloud; reading it again pays only quiz stars above the best before.
   - The first reading of a book that reaches any ending gives the book's one title (称谓; one per book, user 2026-12-04).
     Every ending of a book read: a big reward (no second title). The worn title adds titleBase +
     titlePerLevel × (book level − 1) to hero skill power, with no cap. */
import { regionTitles } from './titles';
import { G, cfg } from '../data/content';
import type { TaleDef, TaleEndingType, TalePage, TaleQuiz } from '../data/types';
import type { SaveData, TaleSave, EquipInstance } from './save';
import { grant, gainExp, type Gains } from './adventure';
import { itemKnown } from '../learn/engine';
import { openTaleChest } from '../../story/chests';
import type { Rng } from '../rng';

/** the daily 故事屋 commission's id in save.daily.commissions */
export const TALE_COMMISSION = 'c_tale';

/** the save's 故事屋 record, made on first use */
export function talesOf(s: SaveData): TaleSave {
  s.tales ??= { books: {}, titles: [], title: null, buff: 0 };
  s.tales.books ??= {}; s.tales.titles ??= []; s.tales.title ??= null; s.tales.buff ??= 0;
  // a book read to an ending before titles came on the first reading (2026-12-04) still gets its title
  for (const t of G().common.tales ?? []) {
    const id = t.titleReward.id;
    if (Object.keys(s.tales.books[t.id]?.endings ?? {}).length && !s.tales.titles.includes(id)) { s.tales.titles.push(id); s.tales.title ??= id; }
  }
  for (const { regionId, titleReward } of regionTitles()) {
    if (s.regions[regionId]?.cleared && !s.tales.titles.includes(titleReward.id)) { s.tales.titles.push(titleReward.id); s.tales.title ??= titleReward.id; }
  }
  return s.tales;
}
/** every book, in reading order */
export const tales = (): TaleDef[] => G().common.tales ?? [];
export const tale = (id: string) => tales().find(t => t.id === id);

/** the endings of this book already read */
export const endingsRead = (s: SaveData, id: string) => Object.keys(talesOf(s).books[id]?.endings ?? {});

/** target words of the book the child does not know yet */
export const wordsMissing = (s: SaveData, t: TaleDef) => t.targetWords.filter(w => !itemKnown(s, w));

/** why a book is closed ('' = open): every book is open (kept so a later book can have a rule again) */
export function taleLock(_s: SaveData, _t: TaleDef): string {
  return '';
}
/** the book's target words for the preview at the start of a reading: the ones not known yet first */
export const previewWords = (s: SaveData, t: TaleDef) => {
  const miss = new Set(wordsMissing(s, t));
  return [...t.targetWords.filter(w => miss.has(w)), ...t.targetWords.filter(w => !miss.has(w))].map(id => ({ id, isNew: miss.has(id) }));
};
export const taleOpen = (s: SaveData, t: TaleDef) => !taleLock(s, t);
/** is any book open (the daily 故事屋 commission needs one) */
export const anyTaleOpen = (s: SaveData) => tales().some(t => taleOpen(s, t));
/** books open but never read, for the "故事屋来了新书" card (guide id `tale:<id>`) */
export const talesToAnnounce = (s: SaveData, seen: (guide: string) => boolean) =>
  tales().filter(t => taleOpen(s, t) && !endingsRead(s, t.id).length && !seen('tale:' + t.id)).map(t => t.id);

/** the page after `p` that needs no choice: by the items carried on a check page, else its next */
export const nextPageId = (p: TalePage, items: ReadonlySet<string>): string => (p.check ? (items.has(p.check.item) ? p.check.yes : p.check.no) : p.next!);

/** the page a path of choices leads to, and every page on the way. `choices[i]` = the option picked at the i-th choice
    page; an option's item (`gets`) is carried from then on and sends check pages its way. Null when the path is not a
    whole reading (a choice out of range, too many or too few choices). */
export function walkTale(t: TaleDef, choices: number[]): { pages: TalePage[]; ending: string; items: string[] } | null {
  const byId = new Map(t.pages.map(p => [p.id, p]));
  const pages: TalePage[] = [], items = new Set<string>();
  let p = t.pages[0], c = 0;
  for (let guard = 0; p && guard < 500; guard++) {
    pages.push(p);
    if (p.ending) return c === choices.length ? { pages, ending: p.ending, items: [...items] } : null;
    if (p.choices) {
      const k = choices[c++];
      if (!Number.isInteger(k) || k < 0 || k >= p.choices.length) return null;
      if (p.choices[k].gets) items.add(p.choices[k].gets!);
      p = byId.get(p.choices[k].next)!;
    } else p = byId.get(nextPageId(p, items))!;
  }
  return null;
}
/** the quiz questions of a reading: those for every path, and those whose page was on this path */
export const quizFor = (t: TaleDef, pages: TalePage[]): TaleQuiz[] => {
  const on = new Set(pages.map(p => p.id));
  return t.quiz.filter(q => !q.when || on.has(q.when));
};
/** stars for a quiz: all right 3, at least half 2, else 1 */
export const starsFor = (right: number, total: number) => (total === 0 || right === total ? 3 : right * 2 >= total ? 2 : 1);

export { titleBonus, titleBonusOf, titleName } from './titles';

/** wear an earned title, or none (null) */
export function wearTitle(s: SaveData, id: string | null): boolean {
  const ts = talesOf(s);
  if (id !== null && !ts.titles.includes(id)) return false;
  ts.title = id;
  return true;
}

/** the story exp buff's multiplier for the next won battle's monster exp (1 = none) */
export const storyBuffMul = (s: SaveData) => (s.tales?.buff ? 1 + cfg().tales.buffExp : 1);
/** a won battle used one battle of the buff */
export function useStoryBuff(s: SaveData) { if (s.tales?.buff) s.tales.buff--; }

export interface TaleResult {
  ending: string; type: TaleEndingType; stars: number; right: number; total: number;
  /** first time this ending was read */
  isNew: boolean;
  gains: Gains; chest: EquipInstance | null; gem: string | null;
  /** 学识积分 from quiz stars, and from pages read aloud */
  starPoints: number; speakPoints: number;
  /** battles the story exp buff now lasts */
  buff: number;
  /** the book's title, given on the first reading that reaches an ending (null after that) */
  title: { id: string; name: string } | null;
  read: number; of: number;
}

/** finish a reading: the path of choices, the quiz answers (option index per question of quizFor, in order) and the
    pages read aloud. Null when the book is closed or the path or answers do not fit the book. */
export function finishTale(s: SaveData, id: string, choices: number[], answers: number[], spoken: string[], rng: Rng, day: number): TaleResult | null {
  const t = tale(id);
  if (!t || !taleOpen(s, t)) return null;
  const walk = walkTale(t, choices);
  if (!walk) return null;
  const qs = quizFor(t, walk.pages);
  if (answers.length !== qs.length) return null;
  const right = qs.filter((q, i) => answers[i] === q.answer).length, stars = starsFor(right, qs.length);
  const c = cfg().tales, ts = talesOf(s), rec = (ts.books[id] ??= { endings: {} });
  const end = t.endings.find(e => e.id === walk.ending)!, old = rec.endings[end.id], isNew = !old;
  const L = s.adventure.level, bookMul = 1 + c.levelStep * (t.level - 1);
  const reward = { gold: 0, exp: 0, points: 0 };
  let chest: EquipInstance | null = null, gem: string | null = null, starPoints = 0, speakPoints = 0, title: TaleResult['title'] = null;
  if (isNew) {
    reward.gold += Math.round(c.endingGold[end.type] * L * bookMul);
    reward.exp += Math.round(c.endingExp[end.type] * L * L * bookMul);
    const said = new Set(spoken);
    speakPoints = walk.pages.filter(p => p.speak && said.has(p.id)).length * c.speakPoints;
    if (c.chestTypes.includes(end.type)) { const out: { gem?: string } = {}; chest = openTaleChest(s, rng, out); gem = out.gem ?? null; }
    ts.buff = Math.max(ts.buff, c.buffBattles);
  }
  const before = old?.stars ?? 0;
  if (stars > before) starPoints = (stars - before) * c.starPoints * t.level;
  rec.endings[end.id] = { stars: Math.max(stars, before), day: old?.day ?? day };
  const read = Object.keys(rec.endings).length;
  if (!rec.done && read === t.endings.length) {
    rec.done = true;
    reward.gold += Math.round(c.completeGold * L * bookMul);
    reward.exp += Math.round(c.completeExp * L * L * bookMul);
    reward.points += c.completePoints * t.level;
  }
  // one title per book: the first reading that reaches any ending gives it
  if (!ts.titles.includes(t.titleReward.id)) {
    ts.titles.push(t.titleReward.id);
    ts.title ??= t.titleReward.id;
    title = t.titleReward;
  }
  reward.points += starPoints + speakPoints;
  const gains = grant(s, reward, rng);
  gains.levelUp = gainExp(s, gains.exp);
  // the daily 故事屋 commission: any ending counts
  for (const x of s.daily.commissions) if (x.id === TALE_COMMISSION && !x.claimed) x.done = Math.min(x.n, x.done + 1);
  return { ending: end.id, type: end.type, stars, right, total: qs.length, isNew, gains, chest, gem, starPoints, speakPoints, buff: ts.buff, title, read, of: t.endings.length };
}

/** the daily 故事屋 commission's reward at the hero's level */
export const taleCommissionReward = (s: SaveData) => {
  const c = cfg().tales, L = s.adventure.level;
  return { gold: Math.round(c.commissionGold * L), exp: Math.round(c.commissionExp * L * L) };
};
