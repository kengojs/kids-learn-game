/* Placement (GDD §4.8): the child picks a grade, then a short test moves the start band up or down.
   Each band asks cfg.placementPer core words ("what does it mean?", with an "I don't know" option); cfg.placementPass right = the band is known.
   - first band passed → try the next band up, until one is failed (start there) or the top is passed;
   - first band failed → try the band below, until one is passed (start just above it) or the bottom is reached.
   At most ~4 bands × placementPer questions. The test only sets the start band; it writes nothing into the knowledge. */
import { G, cfg } from '../data/content';
import type { WordDef } from '../data/types';
import type { Rng } from '../rng';
import type { Question } from './questions';

/** questions per band, and right answers that pass the band (common.xlsx › config) */
export const placementPer = () => cfg().placementPer;
const placementPass = () => cfg().placementPass;
export const DONT_KNOW = '🤔 不认识';
/** the grades offered at the start, and the band each one starts testing at */
export const GRADES: { id: string; label: string; band: string; desc?: string }[] = [
  { id: 'g12', label: '一、二年级', band: 'p1' },
  { id: 'g34', label: '三、四年级', band: 'p2' },
  { id: 'g56', label: '五、六年级', band: 'p3' },
  { id: 'mid', label: '初中', band: 'm' },
  { id: 'high', label: '高中', band: 'h' },
  { id: 'uni', label: '大学', band: 'c4' },
  { id: 'ielts', label: '备考雅思', band: 'c6', desc: '雅思学术词汇（从六级测起）' },
];

export interface Placement { band: number; dir: 0 | 1 | -1; right: number; n: number; asked: string[]; done: boolean; start: number; tested: { band: number; right: number }[] }

const bands = () => G().knowledge.bands;
export function startPlacement(bandId: string): Placement {
  const band = Math.max(0, bands().findIndex(b => b.id === bandId));
  return { band, dir: 0, right: 0, n: 0, asked: [], done: false, start: band, tested: [] };
}

/** the next word to ask in the current band (core words first) */
export function placementQuestion(p: Placement, rng: Rng): Question | null {
  if (p.done) return null;
  const id = bands()[p.band].id;
  const inBand = G().knowledge.words.filter(w => w.band === id && w.pos !== 'func' && !p.asked.includes(w.id));
  const core = inBand.filter(w => w.core);
  const w: WordDef | undefined = rng.pick(core.length ? core : inBand);
  if (!w) return null;
  p.asked.push(w.id);
  const sense = (z: string) => z.split('；')[0];
  const pool = G().knowledge.words.filter(x => x.id !== w.id && x.pos !== 'func' && Math.abs(bands().findIndex(b => b.id === x.band) - p.band) <= 1).map(x => sense(x.zh));
  const decoys = rng.shuffle([...new Set(pool)].filter(z => z !== sense(w.zh))).slice(0, 3);
  return { itemId: w.id, kind: 'word', stage: 2, source: 'check', type: 'place', mode: 'choice', title: '这个词是什么意思？',
    prompt: { en: w.en, speak: w.en }, options: [...rng.shuffle([sense(w.zh), ...decoys]), DONT_KNOW], answer: sense(w.zh), reveal: `${w.en} · ${w.zh}`, say: w.en };
}

/** records one answer; moves between bands when a band's placementPer questions are done */
export function placementAnswer(p: Placement, correct: boolean) {
  if (p.done) return;
  p.n++; if (correct) p.right++;
  if (p.n < placementPer()) return;
  const passed = p.right >= placementPass(), top = bands().length - 1;
  p.tested.push({ band: p.band, right: p.right });
  const finish = (start: number) => { p.done = true; p.start = Math.max(0, Math.min(top, start)); };
  if (p.dir === 0) p.dir = passed ? 1 : -1;
  if (p.dir === 1) { if (!passed) finish(p.band); else if (p.band >= top) finish(top); else p.band++; }
  else { if (passed) finish(p.band + 1); else if (p.band <= 0) finish(0); else p.band--; }
  p.right = 0; p.n = 0;
}
