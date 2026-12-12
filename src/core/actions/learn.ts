/* learn.answer (online-server-spec §2.2): one answered question, credited with the learning engine's answer().
   The question is asked on the device; the server checks it was not too fast, keeps to the per-minute limit, and
   takes the item's source from its own queue (a device cannot claim "new" points for an item that is not new). */
import { cfg, knowledgeItem } from '../data/content';
import type { SaveData } from '../progress/save';
import { answer, queue, type AnswerResult, type Source } from '../learn/engine';
import type { Question } from '../learn/questions';
import { markTypeRight } from '../learn/qtypes';
import { argsOf, bool, need, num, oneOf, onlineOf, str, type ActCtx } from './core';

const SOURCES: Source[] = ['review', 'longterm', 'learning', 'check', 'new', 'practice', 'extra', 'drill'];
/** answers further back than this are forgotten (the hatch check looks this far) */
export const ANSWER_MEMORY_MS = 5 * 60000;

export function learnAnswer(s: SaveData, raw: unknown, ctx: ActCtx): AnswerResult {
  const a = argsOf(raw), c = cfg();
  const itemId = str(a.itemId, 'itemId'), claimed = oneOf(a.source, 'source', SOURCES);
  const questionType = str(a.questionType, 'questionType', 60), correct = bool(a.correct, 'correct');
  const ms = Math.round(num(a.ms, 'ms', 0, 3600000));
  need(knowledgeItem(itemId), 'bad_item');
  need(ms >= c.actMinAnswerMs, 'too_fast', '答得太快了');
  const on = onlineOf(s), recent = (on.answers ?? []).filter(x => ctx.now - x.at < ANSWER_MEMORY_MS);
  need(recent.filter(x => ctx.now - x.at < 60000).length < c.actMaxAnswersPerMin, 'too_many', '答题太频繁了，休息一下');
  const source: Source = claimed === 'extra' ? 'extra' : queue(s, ctx.day, ctx.now).find(p => p.item.id === itemId)?.source ?? 'extra';
  const r = answer(s, { itemId, source, type: questionType } as Question, correct, ctx.day, ctx.now);
  // 学识喷泉 (GDD §4): the first right answer to a question type is celebrated, no extra reward (checked before this answer is logged)
  if (correct && markTypeRight(s, questionType, knowledgeItem(itemId)!.kind)) { r.firstType = questionType; r.events.push('firstType'); }
  s.stats.learnMs += ms;
  s.stats.events.push({ itemId, questionType, correct, ms, at: ctx.now });
  if (s.stats.events.length > 300) s.stats.events.splice(0, s.stats.events.length - 300);
  if (!s.stats.days.includes(ctx.day)) s.stats.days.push(ctx.day);
  on.answers = [...recent, { at: ctx.now, correct }].slice(-100);
  return r;
}

/** were the last `n` answers (within the memory, after `since`) all right? */
export function lastAnswersRight(s: SaveData, n: number, now: number, since = 0) {
  const last = (s.online?.answers ?? []).filter(x => now - x.at < ANSWER_MEMORY_MS && x.at > since).slice(-n);
  return last.length >= n && last.every(x => x.correct);
}
