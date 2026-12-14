/* The small fixes from the 2026-12-15 playtest (user: 「开始 1 2 5 … 6」): the story hero holds the worn weapon, a weapon
   hero gets their own skill with the story's 炎爆弹, picture questions never put look-alike person pictures together,
   sentence decoys stay within the grade, a chest never hands over a white copy of a worn piece. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G } from '../../src/core/data/content';
import { buildQuestion, isPersonPic, type Question } from '../../src/core/learn/questions';
import { applyTags, speakerInfo, heroPicId } from '../../src/story/story';
import { openChest } from '../../src/story/chests';
import { newEquip } from '../../src/core/forge/forge';
import { makeRng } from '../../src/core/rng';
import type { SaveData } from '../../src/core/progress/save';

beforeAll(loadTestContent);

/** a save whose hero holds a white piece of `base` in `slot` */
const holding = (base: string, slot = 'weapon'): SaveData => {
  const s = freshSave(), e = newEquip(s, base, 'white', makeRng(1));
  s.inventory.equipment = [e]; s.inventory.equipped = { [slot]: e.uid } as SaveData['inventory']['equipped'];
  return s;
};

describe('the story hero', () => {
  it('holds the worn weapon in story scenes, like the hero page', () => {
    const s = holding('wood_sword');
    expect(heroPicId(s)).toMatch(/@sword$/);
    expect(speakerInfo('xinxin_meadow', 'hero', s)!.id).toBe(heroPicId(s));
  });
  it('a sword hero gets 重击 together with the story\'s 炎爆弹; a staff hero only the 炎爆弹', () => {
    const sword = holding('wood_sword');
    applyTags(sword, 'xinxin_meadow', [{ tag: 'skill', arg: 'm_fire1' }], makeRng(1));
    expect(Object.keys(sword.skills.owned)).toEqual(expect.arrayContaining(['m_fire1', 'w_heavy1']));
    expect(sword.skills.loadout).toEqual(expect.arrayContaining(['m_fire1', 'w_heavy1']));
    const staff = holding('wood_wand');
    applyTags(staff, 'xinxin_meadow', [{ tag: 'skill', arg: 'm_fire1' }], makeRng(1));
    expect(staff.skills.owned.w_heavy1).toBeUndefined();
  });
});

describe('questions', () => {
  it('tells person pictures from others', () => {
    expect(['👨', '👩', '👧', '👦', '👶', '👵', '🧑'].every(isPersonPic)).toBe(true);
    expect(['🐱', '🍎', '🚗', '⭐'].some(isPersonPic)).toBe(false);
  });
  it('a picture question about a family word shows no other person picture', () => {
    const rng = makeRng(3);
    for (const id of ['w:mother', 'w:father', 'w:sister']) {
      const w = G().knowledge.words.find(x => x.id === id)!;
      let seen = 0;
      for (let i = 0; i < 300 && seen < 5; i++) {
        const q: Question = buildQuestion(w, 2, 'learning', rng);
        if (q.type !== 'word.listen') continue;
        seen++;
        expect(q.options!.filter(isPersonPic), `${id}: ${q.options}`).toEqual([w.emoji]);
      }
      expect(seen, id).toBeGreaterThan(0);
    }
  });
  it('a 小学 sentence question takes its decoys from 小学 sentences (one band up at most)', () => {
    const rng = makeRng(5), bands = G().knowledge.bands.map(b => b.id);
    const easy = G().knowledge.sentences.filter(x => x.band === 'p1').slice(0, 20);
    const zhBand = new Map<string, number>();
    for (const w of G().knowledge.words) zhBand.set(w.example.zh, Math.min(zhBand.get(w.example.zh) ?? 99, bands.indexOf(w.band)));
    for (const x of G().knowledge.sentences) zhBand.set(x.zh, Math.min(zhBand.get(x.zh) ?? 99, bands.indexOf(x.band)));
    let n = 0;
    for (const sent of easy) for (let i = 0; i < 4; i++) {
      const q = buildQuestion(sent, 2, 'learning', rng);
      if (q.type !== 'sent.meaning' && q.type !== 'sent.listen_meaning') continue;
      for (const o of q.options!) { expect(zhBand.get(o) ?? 0, o).toBeLessThanOrEqual(1); n++; }
    }
    expect(n).toBeGreaterThan(0);
    expect(JSON.stringify(G().knowledge.words.find(w => w.id === 'w:cruel')?.band)).not.toBe('"p1"');
  });
});

describe('chests', () => {
  it('never hand over a white copy of the weapon in hand', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = holding('wood_sword');
      s.chests = 0; // the first chest gives a weapon (cfg.chestSlots)
      const e = openChest(s, 'xinxin_meadow', 'crossroads', 0, makeRng(seed));
      if (!e) continue;
      expect(e.base === 'wood_sword' && e.quality === 'white', `seed ${seed}`).toBe(false);
    }
  });
});

describe('debug.grant gear (development server only)', () => {
  it('puts the asked pieces in the bag, and is refused without DEV_CHEATS', async () => {
    const { debugGrant } = await import('../../src/core/actions/items');
    const s = freshSave(), n = s.inventory.equipment.length;
    const ctx = { rng: makeRng(1), now: 0, day: '2026-12-15', dev: true, nameOwner: () => undefined } as never;
    debugGrant(s, { equip: [{ base: 'wood_sword', quality: 'blue' }, { base: 'wood_wand', quality: 'red', level: 45 }] }, ctx);
    expect(s.inventory.equipment.length).toBe(n + 2);
    expect(s.inventory.equipment.at(-1)).toMatchObject({ base: 'wood_wand', quality: 'red', level: 45 });
    expect(() => debugGrant(freshSave(), { equip: [{ base: 'wood_sword' }] }, { ...(ctx as object), dev: false } as never)).toThrow();
  });
});

describe('pets are tougher, and 星泉露 rolls a pet\'s aptitude again (2026-12-15)', () => {
  it('a pet\'s 体力 follows cfg.petBulk (× k) and 防御 × (1 + k) / 2', async () => {
    const { petInstStats, curveAt } = await import('../../src/core/stats/stats');
    const { cfg } = await import('../../src/core/data/content');
    const { givePet } = await import('../../src/core/progress/adventure');
    const s = freshSave(), p = givePet(s, 'blaze_fox', 30)!;
    p.level = 30;
    const keep = cfg().petBulk, k = curveAt(keep, 30);
    expect(k).toBeGreaterThan(2);
    const tough = petInstStats(p).stats;
    cfg().petBulk = undefined;
    try {
      const plain = petInstStats(p).stats;
      expect(tough.hp / plain.hp).toBeCloseTo(k, 1);
      expect(tough.def / plain.def).toBeCloseTo((1 + k) / 2, 1);
      expect(tough.patk ?? tough.atk).toBe(plain.patk ?? plain.atk);
    } finally { cfg().petBulk = keep; }
  });
  it('星泉露 gives a new aptitude, keeps level and points, and uses one bottle; a full-aptitude pet refuses it', async () => {
    const { petReroll } = await import('../../src/core/actions/items');
    const { givePet } = await import('../../src/core/progress/adventure');
    const { rollApt } = await import('../../src/core/progress/pets');
    const s = freshSave(), p = givePet(s, 'blaze_fox', 20)!;
    p.apt = rollApt(makeRng(1)); p.level = 20; p.alloc = { atk: 30 };
    s.inventory.items.star_dew = 2;
    const before = JSON.stringify(p.apt), ctx = { rng: makeRng(99), now: 0, day: '2026-12-15', dev: false, nameOwner: () => undefined } as never;
    petReroll(s, { uid: p.uid }, ctx);
    expect(JSON.stringify(p.apt)).not.toBe(before);
    expect(p.level).toBe(20); expect(p.alloc).toEqual({ atk: 30 });
    expect(s.inventory.items.star_dew).toBe(1);
    const tale = givePet(s, 'little_swan', 5)!; delete tale.apt;
    expect(() => petReroll(s, { uid: tale.uid }, ctx)).toThrow();
    expect(s.inventory.items.star_dew).toBe(1);
    s.inventory.items = {};
    expect(() => petReroll(s, { uid: p.uid }, ctx)).toThrow();
  });
});
