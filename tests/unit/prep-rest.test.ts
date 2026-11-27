/* GDD §3.5 战前修整 and §10.8 first viewing (2026-11-26): after a chapter's story the child goes back to the village,
   may rest once (everyone full) and trains before the chapter battle; a story seen for the first time cannot be
   skipped. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { runAction, type ActCtx } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import { dayOf, regionState, type SaveData } from '../../src/core/progress/save';
import { restOpen, prepPhase, firstViewing, finishReading, storyBattleWon, fieldUnlockChapter } from '../../src/story/story';
import { G } from '../../src/core/data/content';
import { heroNow, heroMax } from '../../src/core/progress/vitals';
import { givePet } from '../../src/core/progress/adventure';

beforeAll(loadTestContent);

const T0 = Date.UTC(2026, 10, 26, 4);
const ctx: ActCtx = { rng: makeRng(3), now: T0, day: dayOf(T0), dev: false };
const R = 'xinxin_meadow';
const rest = (s: SaveData) => runAction(s, 'village.rest', { regionId: R }, ctx);
/** a save that already has its first pet (the story's 芽芽兔): 战前修整 is on */
const withPet = () => { const s = freshSave(); givePet(s, 'sprout_bunny', 1); return s; };

describe('village rest before a chapter battle', () => {
  it('is closed until the chapter story is read, then opens', () => {
    withPet();
    expect(restOpen(R)).toBe(false);
    finishReading(R); // ch1 read, its battle b_tut1 is next
    expect(restOpen(R)).toBe(true);
  });
  it('fills the hero and is used up for the chapter', () => {
    const s = withPet();
    finishReading(R);
    s.adventure.vit = { hp: 1, mp: 0 };
    const out = rest(s).save;
    expect(out.adventure.vit).toBeNull();
    expect(out.regions[R].flags['rested:ch1']).toBe(true);
    expect(() => rest(out)).toThrow();
  });
  it('opens again for the next chapter once its battle is won and its story read', () => {
    const s = withPet();
    finishReading(R);
    regionState(R).flags['rested:ch1'] = true;
    storyBattleWon(R, 'b_tut1'); // on to ch2
    expect(restOpen(R)).toBe(false); // ch2 not read yet
    finishReading(R);
    expect(restOpen(R)).toBe(true);
    s.adventure.vit = { hp: 2, mp: 1 };
    const out = rest(s).save;
    expect(out.regions[R].flags['rested:ch2']).toBe(true);
  });
  it('is refused while the story is still to read', () => {
    expect(() => rest(withPet())).toThrow();
  });
  it('is not offered before the first pet: the first tale story comes first', () => {
    freshSave();
    finishReading(R); // ch1 read, no pet yet
    expect(restOpen(R)).toBe(false);
    expect(prepPhase(freshSave())).toBe(false);
    expect(prepPhase(withPet())).toBe(true);
  });
  it('leaves full HP and MP on a hurt hero', () => {
    const s = withPet();
    finishReading(R);
    s.adventure.vit = { hp: 1, mp: 0 };
    const out = rest(s).save;
    expect(heroNow(out)).toEqual(heroMax(out));
  });
});

describe('first viewing of a story', () => {
  it('is the current chapter before it is read, not after', () => {
    freshSave();
    expect(firstViewing(R, 'ch1', true)).toBe(true);
    finishReading(R);
    expect(firstViewing(R, 'ch1', true)).toBe(false);
  });
  it('is never a replay of a passed chapter or of a cleared tale', () => {
    freshSave();
    regionState(R).chapter = 2;
    expect(firstViewing(R, 'ch1', true)).toBe(false);
    regionState(R).cleared = true;
    expect(firstViewing(R, 'ch3', true)).toBe(false);
  });
  it('is a bond scene not seen yet; NPC chats and replays (not chapters) are free', () => {
    freshSave();
    expect(firstViewing(R, 'bond_pipi_1', false)).toBe(true);
    regionState(R).flags['seen:bond_pipi_1'] = true;
    expect(firstViewing(R, 'bond_pipi_1', false)).toBe(false);
    expect(firstViewing(R, 'ch1', false)).toBe(false);
  });
});

describe('fields to train on before each chapter battle', () => {
  it('小红帽 chapter 1 has no field: its battle comes straight after the story', () => {
    const r = G().regions.find(x => x.id === R)!;
    expect(fieldUnlockChapter(r, r.battles.f_grass)?.knot).toBe('ch2');
  });
  it('every chapter with a battle has at least one field open once its story is read (the first tale: from its first pet on)', () => {
    for (const r of G().regions) {
      const fields = Object.values(r.battles).filter(b => b.field);
      // the first tale starts without a pet: its chapters before the one that gives the first pet are fought straight away
      const from = r.unlockAfter ? 0 : r.chapters.findIndex(c => c.tags.includes('pet'));
      r.chapters.forEach((c, i) => {
        if (!c.battle || i < from) return;
        const open = fields.filter(b => r.chapters.indexOf(fieldUnlockChapter(r, b)!) <= i);
        expect(open.length, `${r.id} chapter ${i + 1} (${c.knot})`).toBeGreaterThan(0);
      });
    }
  });
});
