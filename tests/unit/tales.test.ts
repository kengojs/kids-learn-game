/* 故事屋 picture books (GDD §10.17, 2026-12-04): books open with their target words, a reading's path is walked by the
   rules, rewards come once per ending, the first reading to an ending gives the book's one title whose skill power bonus grows with the book's
   level, and the story buff lasts 3 won battles. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { dayOf, type SaveData } from '../../src/core/progress/save';
import { runAction, tidySave, ActError, type ActCtx } from '../../src/core/actions';
import {
  tales, tale, taleLock, taleOpen, walkTale, nextPageId, quizFor, starsFor, finishTale, talesToAnnounce, titleBonus, titleBonusOf, TALE_COMMISSION, previewWords, talesOf,
} from '../../src/core/progress/tales';

beforeAll(loadTestContent);

const T0 = Date.UTC(2026, 11, 4, 4);
const ctx = (): ActCtx => ({ rng: makeRng(3), now: T0, day: dayOf(T0), dev: false });
/** the child knows every target word of the books (assumed known: the start band is above them) */
const reader = () => { const s = freshSave(); s.learn.band = 'm'; s.adventure.level = 10; return s; };
/** the choices and right quiz answers that reach an ending (a walk over every branch of the book) */
function pathTo(id: string, ending: string) {
  const t = tale(id)!, byId = new Map(t.pages.map(p => [p.id, p]));
  const find = (pid: string, choices: number[], items: Set<string>): number[] | null => {
    const p = byId.get(pid)!;
    if (p.ending) return p.ending === ending ? choices : null;
    if (p.choices) {
      for (const [k, c] of p.choices.entries()) { const r = find(c.next, [...choices, k], c.gets ? new Set([...items, c.gets]) : items); if (r) return r; }
      return null;
    }
    return find(nextPageId(p, items), choices, items);
  };
  const choices = find(t.pages[0].id, [], new Set())!;
  const w = walkTale(t, choices)!;
  return { choices, answers: quizFor(t, w.pages).map(q => q.answer) };
}

describe('the books', () => {
  it('three books, levels 1–3, each with endings every path can reach and a title', () => {
    expect(tales().map(t => [t.id, t.level])).toEqual([['bk_pipi_apple', 1], ['bk_bobo_hat', 1], ['bk_lost_kite', 2], ['bk_library_mystery', 3]]);
    for (const t of tales()) for (const e of t.endings) expect(pathTo(t.id, e.id).choices, `${t.id} ${e.id}`).toBeTruthy();
  });
  it('a path that stops early, goes on too long or picks a missing option is not a reading', () => {
    const t = tale('bk_pipi_apple')!;
    expect(walkTale(t, [])).toBeNull();
    expect(walkTale(t, [0])).toBeNull();
    expect(walkTale(t, [0, 1, 0])).toBeNull();
    expect(walkTale(t, [0, 2])).toBeNull();
    expect(walkTale(t, [0, 1])).toMatchObject({ ending: 'e_fly', items: ['basket'] });
  });
  it('the thing taken at the first choice decides the later scenes: the same way, a different ending', () => {
    const t = tale('bk_pipi_apple')!;
    expect([[0, 1], [1, 1], [0, 0], [1, 0]].map(c => walkTale(t, c)!.ending)).toEqual(['e_fly', 'e_party', 'e_nearly', 'e_wolf']);
    expect(walkTale(t, [1, 1])!.pages.map(p => p.id)).toContain('wc1');
  });
  it('every book has opposite pairs and related word groups, and its target words are of its own band', () => {
    for (const t of tales()) {
      expect(t.words.pairs.length, t.id).toBeGreaterThan(1);
      expect(t.words.groups.length, t.id).toBeGreaterThan(1);
      for (const w of t.targetWords) expect(G().knowledge.words.find(x => x.id === w)?.band, `${t.id} ${w}`).toBe(t.band);
    }
  });
  it('a reading is long: every path of a book is 20 pages or more', () => {
    for (const t of tales()) for (const e of t.endings) {
      const { choices } = pathTo(t.id, e.id);
      expect(walkTale(t, choices)!.pages.length, `${t.id} ${e.id}`).toBeGreaterThanOrEqual(20);
    }
  });
  it('the quiz asks the questions of the pages on the path; stars: all right 3, half 2, else 1', () => {
    const t = tale('bk_pipi_apple')!;
    expect(quizFor(t, walkTale(t, [0, 1])!.pages).map(q => q.en)).toEqual(['What color is the apple?', 'Is the apple big or small?', 'Which path does the frog like?', 'How many eggs fly in the sky?', 'What can Pipi do now?']);
    expect([starsFor(2, 2), starsFor(1, 2), starsFor(0, 2), starsFor(1, 3)]).toEqual([3, 2, 1, 1]);
  });
});

describe('opening books', () => {
  it('every book is open at any time, also for a new child who knows none of its words', () => {
    const s = freshSave();
    for (const t of tales()) { expect(taleLock(s, t), t.id).toBe(''); expect(taleOpen(s, t)).toBe(true); }
  });
  it('the preview at the start shows the words not known yet first, marked new; a known word is not new', () => {
    const s = freshSave(), t = tale('bk_pipi_apple')!;
    expect(previewWords(s, t).every(w => w.isNew)).toBe(true);
    const known = t.targetWords[3];
    s.knowledge[known] = { stage: 2, stageCorrect: 0, ladderDone: false, firstDay: 0, lastSeen: 0, review: null, mastered: false, masteredDay: null, rusty: false,
      today: { day: 0, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 1, right: 1 };
    const p = previewWords(s, t);
    expect(p.length).toBe(t.targetWords.length);
    expect(p[p.length - 1]).toEqual({ id: known, isNew: false });
    expect(p.slice(0, -1).every(w => w.isNew)).toBe(true);
  });
  it('every word of every page has its Chinese for tap-to-translate', () => {
    for (const t of tales()) for (const p of t.pages) {
      const toks = p.en.split(' ');
      expect(p.gl.length, `${t.id} ${p.id}`).toBe(toks.length);
      toks.forEach((tk, i) => { if (/[A-Za-z]/.test(tk)) expect(p.gl[i], `${t.id} ${p.id} ${tk}`).toBeTruthy(); });
    }
  });
  it('a book not read yet is announced once', () => {
    const s = reader();
    expect(talesToAnnounce(s, () => false)).toEqual(tales().map(t => t.id));
    expect(talesToAnnounce(s, id => id.startsWith('tale:'))).toEqual([]);
  });
});

describe('rewards', () => {
  it('a new ending pays gold and exp by its type, opens a chest, pays read-aloud pages and starts the buff', () => {
    const s = reader(), { choices, answers } = pathTo('bk_pipi_apple', 'e_fly'), gold = s.currencies.gold, points = s.currencies.points;
    const r = finishTale(s, 'bk_pipi_apple', choices, answers, ['s7', 'wb7', 's1'], makeRng(1), 5)!;
    const c = cfg().tales;
    expect(r).toMatchObject({ ending: 'e_fly', type: 'perfect', stars: 3, isNew: true, speakPoints: 2 * c.speakPoints, buff: c.buffBattles });
    expect(r.chest).toBeTruthy();
    expect(r.gains.gold).toBe(Math.round(c.endingGold.perfect * 10));
    expect(s.currencies.gold).toBe(gold + r.gains.gold);
    expect(s.currencies.points).toBe(points + r.starPoints + r.speakPoints);
    expect(s.tales!.books.bk_pipi_apple.endings.e_fly).toEqual({ stars: 3, day: 5 });
  });
  it('reading the same ending again pays only stars above the best before', () => {
    const s = reader(), { choices, answers } = pathTo('bk_pipi_apple', 'e_party');
    const wrong = answers.map(a => a + 1);
    const r1 = finishTale(s, 'bk_pipi_apple', choices, wrong, [], makeRng(1), 5)!;
    expect(r1.stars).toBe(1);
    const gold = s.currencies.gold, equip = s.inventory.equipment.length;
    const r2 = finishTale(s, 'bk_pipi_apple', choices, answers, ['s7'], makeRng(1), 6)!;
    expect(r2).toMatchObject({ isNew: false, stars: 3, starPoints: 2 * cfg().tales.starPoints, speakPoints: 0, chest: null });
    expect(s.currencies.gold).toBe(gold);
    expect(s.inventory.equipment.length).toBe(equip);
    const r3 = finishTale(s, 'bk_pipi_apple', choices, answers, [], makeRng(1), 7)!;
    expect(r3.starPoints + r3.gains.exp + r3.gains.gold).toBe(0);
    expect(s.tales!.books.bk_pipi_apple.endings.e_party.day).toBe(5);
  });
  it('a "nearly" ending pays a little and opens no chest', () => {
    const s = reader();
    const p1 = pathTo('bk_pipi_apple', 'e_fly');
    finishTale(s, 'bk_pipi_apple', p1.choices, p1.answers, [], makeRng(1), 1);
    const { choices, answers } = pathTo('bk_lost_kite', 'e_achoo');
    const r = finishTale(s, 'bk_lost_kite', choices, answers, [], makeRng(1), 1)!;
    expect(r.type).toBe('nearly');
    expect(r.chest).toBeNull();
    expect(r.gains.gold).toBeGreaterThan(0);
  });
  it('the first reading to any ending gives the book title, once; worn at once when none is worn; bonus grows with the book level, uncapped', () => {
    const s = reader();
    const ends = tale('bk_pipi_apple')!.endings.map(x => x.id);
    const got = ends.map(e => { const p = pathTo('bk_pipi_apple', e); return finishTale(s, 'bk_pipi_apple', p.choices, p.answers, [], makeRng(1), 1)!.title?.id ?? null; });
    expect(got).toEqual(['t_apple_helper', null, null, null]);
    expect(s.tales!.titles).toEqual(['t_apple_helper']);
    expect(s.tales!.title).toBe('t_apple_helper');
    expect(titleBonus(s)).toBeCloseTo(0.02);
    expect([titleBonusOf(2), titleBonusOf(3), titleBonusOf(20)].map(x => +x.toFixed(3))).toEqual([0.03, 0.04, 0.21]);
  });
  it('a book read to an ending before the rule change gets its title when the save is next used', () => {
    const s = reader();
    s.tales = { books: { bk_lost_kite: { endings: { e_coat: { stars: 2, day: 1 } } } }, titles: [], title: null, buff: 0 };
    expect(talesOf(s).titles).toEqual(['t_kite_chaser']);
    expect(s.tales.title).toBe('t_kite_chaser');
  });
  it('the worn title raises hero skill power in battle', async () => {
    const { makeParty } = await import('../../src/core/battle/battle');
    const s = reader();
    const before = makeParty(s, 'me').party.skills.map(x => x.power);
    s.tales = { books: {}, titles: ['t_book_detective'], title: 't_book_detective', buff: 0 };
    const after = makeParty(s, 'me').party.skills.map(x => x.power);
    expect(before.length).toBeGreaterThan(0);
    after.forEach((p, i) => expect(p).toBeGreaterThan(before[i]));
  });
});

describe('the story buff and the daily commission', () => {
  it('the next 3 won battles with kills give +20% monster exp, then it is gone', async () => {
    const { battleRewards } = await import('../../src/core/progress/adventure');
    const r = G().regions.find(x => x.id === 'xinxin_meadow')!, def = Object.values(r.battles)[0], m = Object.keys(r.monsters)[0];
    const fake = (k: number) => ({ def, regionId: 'xinxin_meadow', kills: { [m]: k } }) as any;
    // battleRewards keeps region records on the live save: each save is made (and so made live) just before its battles
    const base = battleRewards(freshSave(), fake(5), makeRng(1)).exp;
    const s = freshSave();
    s.tales = { books: {}, titles: [], title: null, buff: 3 };
    expect(battleRewards(s, fake(5), makeRng(1)).exp).toBeGreaterThan(base);
    for (let i = 0; i < 2; i++) battleRewards(s, fake(1), makeRng(i));
    expect(s.tales.buff).toBe(0);
    battleRewards(s, fake(1), makeRng(9));
    expect(s.tales.buff).toBe(0);
  });
  it('a 故事屋 commission joins the day once a book is open; any ending counts; it pays by the hero level', () => {
    const s = reader();
    tidySave(s, { now: T0, day: dayOf(T0) });
    const c = s.daily.commissions.find(x => x.id === TALE_COMMISSION)!;
    expect(c).toMatchObject({ n: 1, done: 0 });
    const { choices, answers } = pathTo('bk_pipi_apple', 'e_fly');
    const { save } = runAction(s, 'tale.finish', { bookId: 'bk_pipi_apple', choices, answers, spoken: [] }, ctx());
    expect(save.daily.commissions.find(x => x.id === TALE_COMMISSION)!.done).toBe(1);
    const out = runAction(save, 'commission.claim', { id: TALE_COMMISSION }, ctx());
    expect((out.result as any).gold).toBe(Math.round(cfg().tales.commissionGold * 10));
  });
  it('a new child gets the 故事屋 commission too (every book is open)', () => {
    const s = freshSave();
    tidySave(s, { now: T0, day: dayOf(T0) });
    expect(s.daily.commissions.some(x => x.id === TALE_COMMISSION)).toBe(true);
  });
});

describe('tale.finish and title.wear actions', () => {
  it('refuse an unknown book, a broken path and a title not earned', () => {
    const s = reader();
    expect(() => runAction(s, 'tale.finish', { bookId: 'bk_none', choices: [0, 1], answers: [] }, ctx())).toThrow(ActError);
    expect(() => runAction(s, 'tale.finish', { bookId: 'bk_pipi_apple', choices: [5], answers: [] }, ctx())).toThrow(ActError);
    expect(() => runAction(s, 'tale.finish', { bookId: 'bk_pipi_apple', choices: [0, 1], answers: [0] }, ctx())).toThrow(/bad_path/);
    expect(() => runAction(s, 'title.wear', { id: 't_apple_helper' }, ctx())).toThrow(/refused/);
  });
  it('wear an earned title, or none', () => {
    const s: SaveData = reader();
    s.tales = { books: {}, titles: ['t_apple_helper'], title: null, buff: 0 };
    const { save } = runAction(s, 'title.wear', { id: 't_apple_helper' }, ctx());
    expect(titleBonus(save)).toBeCloseTo(0.02);
    expect(runAction(save, 'title.wear', { id: null }, ctx()).save.tales!.title).toBeNull();
  });
});
