/* 故事屋 actions (GDD §10.17): tale.finish (a reading's path, quiz answers and pages read aloud → its rewards) and
   title.wear. The server walks the book itself, so a device cannot claim an ending its choices do not lead to. */
import type { SaveData } from '../progress/save';
import { finishTale, tale, taleOpen, wearTitle } from '../progress/tales';
import { argsOf, need, str, type ActCtx } from './core';

const ints = (v: unknown, name: string, max: number) => {
  need(Array.isArray(v) && v.length <= max && v.every(x => Number.isInteger(x) && x >= 0 && x < 10), 'bad_args', name);
  return v as number[];
};

export function taleFinish(s: SaveData, raw: unknown, ctx: ActCtx) {
  const a = argsOf(raw), id = str(a.bookId, 'bookId', 60), t = tale(id);
  need(t, 'bad_book');
  need(taleOpen(s, t), 'book_locked', '这本书还没开放');
  const choices = ints(a.choices, 'choices', 50), answers = ints(a.answers ?? [], 'answers', 50);
  need(Array.isArray(a.spoken ?? []) && ((a.spoken ?? []) as unknown[]).length <= 100 && ((a.spoken ?? []) as unknown[]).every(x => typeof x === 'string' && x.length <= 40), 'bad_args', 'spoken');
  const r = finishTale(s, id, choices, answers, (a.spoken ?? []) as string[], ctx.rng, ctx.day);
  need(r, 'bad_path', '这条路线读不通');
  return r;
}

export function titleWear(s: SaveData, raw: unknown) {
  const a = argsOf(raw), id = a.id === null ? null : str(a.id, 'id', 60);
  need(wearTitle(s, id), 'refused', '还没有得到这个称谓');
  return { title: id };
}
