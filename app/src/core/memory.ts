/* Word memory with FSRS (ts-fsrs). Each learned word has one card.
   - Clearing a level creates the card, due `firstReviewAfterDays` later (the level itself was the first exposure).
   - Each on-time review grades the card: all answers right = Good, one slip = Hard, more = Again.
   - The "memory level" shown to kids and used by evolution comes from the card's stability (days),
     using the thresholds in the memory sheet. */
import { DefaultScheduler, Rating } from 'ts-fsrs';
import type { Unit } from './types';
import { progress, save, now, DAY, type StoredCard } from './save';

type Scheduler = Awaited<ReturnType<typeof DefaultScheduler>>;
let scheduler: Scheduler;
let unit: Unit;

export async function initMemory(u: Unit) {
  unit = u;
  scheduler = await DefaultScheduler({
    desiredRetention: u.review.desiredRetention,
    maximumInterval: u.review.maximumIntervalDays,
    enableFuzz: false,
  });
}

const toStored = (c: object): StoredCard => JSON.parse(JSON.stringify(c));
// the scheduler's card type is a union over FSRS model versions; stored cards always come from this scheduler
const fromStored = (s: StoredCard) => ({ ...s, dueAt: new Date(s.dueAt), lastReviewAt: s.lastReviewAt ? new Date(s.lastReviewAt) : null }) as never;

export function learned(w: string) { return !!progress.cards[w]; }
export function learnedWords() { return Object.keys(progress.cards).filter(w => unit.words[w]); }

/** first exposure in a level: schedule the first review */
export function learn(w: string) {
  if (progress.cards[w]) return;
  const first = new Date(now().getTime() + unit.review.firstReviewAfterDays * DAY);
  progress.cards[w] = toStored(scheduler.newCard({ now: first }));
}

export function dueAt(w: string) { const c = progress.cards[w]; return c ? new Date(c.dueAt) : null; }
export function isDue(w: string) { const d = dueAt(w); return !!d && d.getTime() <= now().getTime(); }

export function memoryLevel(w: string) {
  const c = progress.cards[w];
  if (!c) return 0;
  let lv = 1;
  for (const m of unit.memory) if (c.stability >= m.minStability) lv = Math.max(lv, m.level);
  return lv;
}
export function memoryLabel(w: string) { return unit.memory.find(m => m.level === memoryLevel(w))?.label ?? '还不认识'; }
export const maxMemoryLevel = () => Math.max(...unit.memory.map(m => m.level));

/** grade one on-time review session for a word */
export function review(w: string, right: number, wrong: number) {
  const c = progress.cards[w];
  if (!c) return;
  const grade = wrong === 0 ? Rating.Good : wrong === 1 && right > 0 ? Rating.Hard : Rating.Again;
  const result = scheduler.review({ card: fromStored(c), grade, now: now() });
  progress.cards[w] = toStored(result.card);
  save();
  return grade;
}

/** "明天" / "3 天后" style text for a due date */
export function whenText(d: Date | null) {
  if (!d) return '—';
  const days = Math.ceil((d.getTime() - now().getTime()) / DAY);
  return days <= 0 ? '现在' : days === 1 ? '明天' : days + ' 天后';
}
export { Rating };
