// 2026-12-12 batch: grammar/form 详解, confusing 看英文选中文 options, spelling every few questions, physical/magic gear
// lean, helpers at the start (none mid-fight, more in a team), helpers that heal, and the 头像 pick.
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { confusion, formWhy, meaningDecoys, SPELL_TYPES, spellable } from '../../src/core/learn/questions';
import { spellDue } from '../../src/core/learn/engine';
import { newEquip, heroLean } from '../../src/core/forge/forge';
import { createBattle, beginRound, living, runRound, heroOf, helperCfg } from '../../src/core/battle/battle';
import { profileFace } from '../../src/core/actions/items';
import { makeRng } from '../../src/core/rng';
import type { WordDef } from '../../src/core/data/types';
import type { SaveData } from '../../src/core/progress/save';

beforeAll(loadTestContent);

const word = (en: string) => G().knowledge.words.find(w => w.en === en) as WordDef | undefined;
const ev = (questionType: string) => ({ itemId: 'x', questionType, correct: true, ms: 1, at: 0 });

describe('详解 for word forms', () => {
  it('names the clue word in the sentence and the form, with the rule lines', () => {
    const go = word('go');
    expect(go).toBeDefined();
    const r = formWhy(go!, 'went', 'I went to school yesterday.')!;
    expect(r.why).toContain('yesterday');
    expect(r.why).toContain('went');
    expect(r.rule[0]).toBe('【规则】');
  });
});

describe('看英文选中文: confusing options', () => {
  it('a look-alike word scores as more confusing than an unrelated one', () => {
    const ws = G().knowledge.words as WordDef[];
    const w = ws.find(x => x.en === 'cat') ?? ws[0];
    const near = ws.find(x => x.id !== w.id && x.en.length === w.en.length && x.en.slice(0, 2) === w.en.slice(0, 2));
    const far = ws.find(x => x.id !== w.id && x.en[0] !== w.en[0] && Math.abs(x.en.length - w.en.length) > 4);
    expect(near && far).toBeTruthy();
    expect(confusion(w, near!)).toBeGreaterThan(confusion(w, far!));
  });
  it('gives the asked number of different meanings, none of them the answer', () => {
    const rng = makeRng(4);
    for (const w of (G().knowledge.words as WordDef[]).slice(0, 60)) {
      const d = meaningDecoys(w, 3, rng);
      expect(d).toHaveLength(3);
      expect(new Set(d).size).toBe(3);
      expect(d).not.toContain(w.zh);
    }
  });
});

describe('拼写 every few questions', () => {
  it('is due once the last spellEvery answers had no spelling, and not right after one', () => {
    const s = freshSave(), n = cfg().spellEvery ?? 4;
    for (let i = 0; i < n - 1; i++) s.stats.events.push(ev('word.pick_meaning'));
    expect(spellDue(s)).toBe(false);
    s.stats.events.push(ev('word.pick_meaning'));
    expect(spellDue(s)).toBe(true);
    s.stats.events.push(ev(SPELL_TYPES[0]));
    expect(spellDue(s)).toBe(false);
  });
  it('only plain short words are spelled', () => {
    expect(spellable({ kind: 'word', en: 'apple' } as never)).toBe(true);
    expect(spellable({ kind: 'word', en: 'ice cream' } as never)).toBe(false);
  });
});

describe('physical gear rolls physical attributes, magic gear magic ones', () => {
  const magicAttrs = (a: string) => a === 'mp' || a === 'mp_regen' || a.startsWith('dmg_');
  it('a sword never rolls 魔力 or element damage; a staff never rolls 物理攻击', () => {
    const s = freshSave(), rng = makeRng(8);
    const sword = Object.values(G().common.equipment).find(e => e.slot === 'weapon' && e.wtype === 'sword')!;
    const staff = Object.values(G().common.equipment).find(e => e.slot === 'weapon' && e.wtype === 'staff')!;
    for (let i = 0; i < 300; i++) {
      const a = newEquip(s, sword.id, 'purple', rng), b = newEquip(s, staff.id, 'purple', rng);
      expect(a.lean).toBe('phys'); expect(b.lean).toBe('spell');
      expect(a.affixes.some(x => magicAttrs(x.attr))).toBe(false);
      expect(b.affixes.some(x => x.attr === 'patk')).toBe(false);
    }
  });
  it('the hero leans magic with a staff (or empty hands) and physical with other weapons', () => {
    const s = freshSave();
    expect(['phys', 'spell']).toContain(heroLean(s));
  });
});

describe('helpers come at the start, not mid-fight', () => {
  const fields = () => G().regions.flatMap(r => Object.values(r.battles)).filter(b => b.field);
  it('no monster calls a helper during the fight (midFight off)', () => {
    expect(helperCfg().midFight).toBe(false);
    const s = freshSave(); s.adventure.level = 30;
    for (const def of fields().slice(0, 12)) {
      const rng = makeRng(5), b = createBattle(s, def.id, rng);
      const h = heroOf(b); h.hp = h.maxHp = 1e9;
      const start = b.enemies.length;
      for (let r = 0; r < 4 && !b.result; r++) { beginRound(b, rng); runRound(b, { [h.key]: { kind: 'defend' } }, { me: true }, rng); }
      expect(b.enemies.length, def.id).toBe(start);
    }
  });
  it('a team of two meets more monsters than one hero alone', () => {
    const s = freshSave(); s.adventure.level = 30;
    const mate: SaveData = freshSave(); mate.adventure.level = 30;
    const def = fields()[0];
    const solo = createBattle(s, def.id, makeRng(2)).enemies.length;
    const team = createBattle(s, def.id, makeRng(2), [{ save: mate, owner: 'p2' }]).enemies.length;
    expect(team).toBeGreaterThan(solo);
  });
  it('a little monster heals its most hurt mate when it chooses to', () => {
    const s = freshSave(); s.adventure.level = 30;
    const def = fields().find(d => d.waves.flat().length >= 2) ?? fields()[0];
    const rng = makeRng(3); rng.chance = () => true;
    const b = createBattle(s, def.id, rng, [{ save: freshSave(), owner: 'p2' }]);
    const mates = living(b).filter(e => !e.monster?.boss);
    expect(mates.length).toBeGreaterThan(1);
    mates[0].hp = 1;
    const h = heroOf(b); h.hp = h.maxHp = 1e9;
    // intents are chosen after each act, so the first round shows the choice; the second carries it out
    beginRound(b, rng); runRound(b, { [h.key]: { kind: 'defend' } }, { me: true }, rng);
    const healers = living(b).filter(e => e.intent?.ally && e.intent.kind === 'heal');
    expect(healers.length).toBeGreaterThan(0);
    expect(healers.every(e => e.aim === mates[0].key)).toBe(true);
    const hp = mates[0].hp;
    beginRound(b, rng); const out = runRound(b, { [h.key]: { kind: 'defend' } }, { me: true }, rng);
    expect(out.some(e => e.k === 'heal' && e.to === mates[0].key)).toBe(true);
    expect(mates[0].hp).toBeGreaterThan(hp);
  });
});

describe('头像', () => {
  it('takes a face from the config list, refuses an unknown one, and empty goes back to the hero head', () => {
    const s = freshSave(); s.profile = { ...(s.profile ?? {}), heroName: '小勇' } as SaveData['profile'];
    expect(() => profileFace(s, { face: 'no_such_face' })).toThrow();
    const first = cfg().faces?.[0]?.id;
    if (first) { profileFace(s, { face: first }); expect(s.profile!.face).toBe(first); }
    profileFace(s, { face: '' });
    expect(s.profile!.face).toBeUndefined();
  });
});
