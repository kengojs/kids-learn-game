/* Long-term review for mastered items (GDD §4.3, after mastery): one ts-fsrs card per item. */
import { DefaultScheduler, Rating } from 'ts-fsrs';
import { cfg } from '../data/content';

type Scheduler = Awaited<ReturnType<typeof DefaultScheduler>>;
let scheduler: Scheduler | null = null;

/** call once after the content is loaded: retention and the longest gap come from cfg (fsrsRetention, fsrsMaxDays) */
export async function initFsrs() {
  scheduler ??= await DefaultScheduler({ desiredRetention: cfg().fsrsRetention, maximumInterval: cfg().fsrsMaxDays, enableFuzz: false });
}
export interface StoredCard { dueAt: string; stability: number; [k: string]: unknown }
const toStored = (c: object): StoredCard => JSON.parse(JSON.stringify(c));
const fromStored = (s: StoredCard) => ({ ...s, dueAt: new Date(s.dueAt), lastReviewAt: s.lastReviewAt ? new Date(s.lastReviewAt as string) : null }) as never;

function need() { if (!scheduler) throw new Error('call initFsrs() first'); return scheduler; }

/** the day an item is mastered counts as its first long-term review, graded Good */
export function startCard(nowMs: number): StoredCard {
  const s = need();
  const card = s.newCard({ now: new Date(nowMs) }) as never;
  return toStored(s.review({ card, grade: Rating.Good, now: new Date(nowMs) }).card);
}
export function reviewCard(c: StoredCard, correct: boolean, nowMs: number): StoredCard {
  return toStored(need().review({ card: fromStored(c), grade: correct ? Rating.Good : Rating.Again, now: new Date(nowMs) }).card);
}
export const cardDueMs = (c: StoredCard) => new Date(c.dueAt).getTime();
