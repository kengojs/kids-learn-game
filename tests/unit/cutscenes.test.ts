/* Cutscenes (GDD §10.8): stage directions parsed from Ink tags, the lenient read-aloud check, the three 小红帽 sample
   scenes carrying their directions in order, and bond scenes offered once when the bond level is reached. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { parseDirection, directionsOf, heardShare, speakVerdict, camFor } from '../../src/story/stage';
import { StoryRun, type Beat } from '../../src/story/story';
import { dueBondScene, bondSceneSeen } from '../../src/core/progress/quests';
import { cfg, region, G } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const R = 'xinxin_meadow';

/** every beat of a knot, always taking the first option */
function beats(knot: string): Beat[] {
  const run = new StoryRun(R, knot, 'Mia'), out: Beat[] = [];
  for (let b = run.next(), i = 0; b && i < 500; b = run.next(), i++) { out.push(b); if (b.kind === 'choice') run.choose(0); }
  return out;
}
const ops = (knot: string) => beats(knot).flatMap(b => directionsOf(b.tags)).map(d => d.op);

describe('stage directions', () => {
  it('parses each direction from its tag', () => {
    expect(parseDirection({ tag: 'walk', arg: 'lulu 900' })).toEqual({ op: 'walk', who: 'lulu', x: 900, fast: false });
    expect(parseDirection({ tag: 'run', arg: 'wolf 10' })).toEqual({ op: 'walk', who: 'wolf', x: 10, fast: true });
    expect(parseDirection({ tag: 'enter', arg: 'wolf 900 right' })).toEqual({ op: 'enter', who: 'wolf', x: 900, from: 'right' });
    expect(parseDirection({ tag: 'stage', arg: 'forest' })).toEqual({ op: 'stage', name: 'forest', ground: undefined });
    expect(parseDirection({ tag: 'exit', arg: 'wolf right fast' })).toEqual({ op: 'exit', who: 'wolf', to: 'right', fast: true });
    expect(parseDirection({ tag: 'tap', arg: 'lock Knock on the closet! ｜ 敲敲衣柜！' })).toEqual({ op: 'tap', target: 'lock', prompt: 'Knock on the closet! ｜ 敲敲衣柜！' });
    expect(parseDirection({ tag: 'drag', arg: 'feather pipi Give it. ｜ 给他。' })).toEqual({ op: 'drag', prop: 'feather', target: 'pipi', prompt: 'Give it. ｜ 给他。' });
    expect(parseDirection({ tag: 'timing', arg: 'dodge thunder_bull hero Jump! ｜ 跳！' })).toEqual({ op: 'timing', kind: 'dodge', mover: 'thunder_bull', who: 'hero', prompt: 'Jump! ｜ 跳！' });
    expect(parseDirection({ tag: 'timing', arg: 'flap pipi Flap! ｜ 拍！' })).toEqual({ op: 'timing', kind: 'flap', who: 'pipi', prompt: 'Flap! ｜ 拍！' });
  });

  it('ignores tags that are not directions, and rejects broken ones', () => {
    expect(parseDirection({ tag: 'battle', arg: 'b_boss' })).toBeNull();
    expect(parseDirection({ tag: 'speak', arg: '' })).toBeNull();
    expect(() => parseDirection({ tag: 'walk', arg: 'lulu far' })).toThrow();
    expect(() => parseDirection({ tag: 'timing', arg: 'spin pipi go' })).toThrow();
    expect(() => parseDirection({ tag: 'tap', arg: 'door' })).toThrow(); // no instruction to show
  });

  it('keeps the camera inside the 1920-wide stage', () => {
    expect(camFor(100, 1280)).toBe(0);
    expect(camFor(960, 1280)).toBe(320);
    expect(camFor(1900, 1280)).toBe(640);
  });
});

describe('reading aloud is lenient', () => {
  it('counts the share of words heard, in any order and case', () => {
    expect(heardShare('What big eyes you have!', ['what big eye you have'])).toBeCloseTo(0.8);
    expect(heardShare('No, thank you.', ['thank you no'])).toBe(1);
    expect(heardShare('Let Grandma go!', ['hello'])).toBe(0);
    expect(heardShare('Let Grandma go!', ['hello', 'let grandma go'])).toBe(1); // the best guess counts
  });

  it('half the words is a pass; after two tries it is let through anyway', () => {
    expect(speakVerdict('What a big mouth you have!', ['what a big mouse'], 1, cfg())).toBe('ok');
    expect(speakVerdict('You can fly, Pipi!', ['hmm'], 1, cfg())).toBe('retry');
    expect(speakVerdict('You can fly, Pipi!', [], cfg().speakTries, cfg())).toBe('pass');
  });
});

describe('the 小红帽 sample cutscenes', () => {
  it('chapter 3 opens the forest stage, ends in a dodge, and the hunter walks in after it', () => {
    const o = ops('ch3');
    expect(o[0]).toBe('stage');
    expect(o).toContain('timing');
    expect(o.indexOf('timing')).toBeLessThan(o.lastIndexOf('enter'));
    expect(beats('ch3').some(b => b.tags.some(t => t.tag === 'speak'))).toBe(true); // "No, thank you." read aloud
  });

  it('chapter 4 has two lines to read aloud and a closet to knock on', () => {
    const bs = beats('ch4');
    expect(directionsOf(bs[0].tags)[0]).toMatchObject({ op: 'stage', name: 'cottage_room' });
    expect(bs.filter(b => b.kind === 'line' && b.speaker === 'hero' && b.tags.some(t => t.tag === 'speak')).length).toBeGreaterThanOrEqual(2);
    expect(ops('ch4')).toContain('tap');
    expect(bs.some(b => b.tags.some(t => t.tag === 'battle' && t.arg.startsWith('b_boss')))).toBe(true); // the boss gate is kept
  });

  it("皮皮's bond scene has a drag, a timing tap and a memento", () => {
    const o = ops('bond_pipi_1');
    expect(o).toEqual(expect.arrayContaining(['stage', 'prop', 'drag', 'timing']));
    expect(o.indexOf('drag')).toBeLessThan(o.indexOf('timing'));
    expect(beats('bond_pipi_1').some(b => b.tags.some(t => t.tag === 'give' && t.arg.startsWith('memento_pipi_star')))).toBe(true);
  });
});

/** the tags of every beat a knot can reach, trying every option at every choice (fail branches included) */
function allTags(regionId: string, knot: string) {
  const seen: { tag: string; arg: string }[] = [], todo: number[][] = [[]];
  for (let runs = 0; todo.length && runs < 400; runs++) {
    const path = todo.pop()!, run = new StoryRun(regionId, knot, 'Mia');
    let depth = 0;
    for (let b = run.next(), i = 0; b && i < 500; b = run.next(), i++) {
      seen.push(...b.tags);
      if (b.kind !== 'choice') continue;
      if (depth === path.length) { for (let o = 1; o < b.options.length; o++) todo.push([...path, o]); path.push(0); }
      run.choose(path[depth++]);
    }
  }
  return seen;
}

describe('every chapter is a cutscene (GDD §10.2)', () => {
  it('opens a stage and gives the child something to do, in every region', () => {
    const missing: string[] = [];
    for (const r of G().regions) for (const c of r.chapters) {
      const ts = allTags(r.id, c.knot);
      if (!ts.some(t => t.tag === 'stage')) missing.push(`${r.id}/${c.knot}: no stage`);
      if (!ts.some(t => ['tap', 'drag', 'timing', 'speak'].includes(t.tag))) missing.push(`${r.id}/${c.knot}: nothing to do`);
    }
    expect(missing).toEqual([]);
  });

  it('uses tap, drag, timing and read-aloud somewhere in each region', () => {
    for (const r of G().regions) {
      const tags = new Set(r.chapters.flatMap(c => allTags(r.id, c.knot)).map(t => t.tag));
      expect([r.id, ['tap', 'drag', 'timing', 'speak'].filter(k => !tags.has(k))]).toEqual([r.id, []]);
    }
  });

  it('sets up the stage before anybody speaks', () => {
    for (const r of G().regions) for (const c of r.chapters) {
      const run = new StoryRun(r.id, c.knot, 'Mia');
      let staged = false, b = run.next();
      while (b && !(b.kind === 'line' && b.speaker)) { staged ||= b.tags.some(t => t.tag === 'stage'); b = run.next(); }
      staged ||= !!b?.tags.some(t => t.tag === 'stage');
      expect([c.knot, staged]).toEqual([c.knot, true]);
    }
  });
});

describe('bond scenes', () => {
  it('are listed from the bond_<npc>_<level> knots', () => {
    expect(region(R).bondScenes).toContainEqual({ knot: 'bond_pipi_1', npc: 'pipi', level: 1 });
  });

  it('wait for the bond level, then play once', () => {
    freshSave();
    expect(dueBondScene(R, 'pipi')).toBeNull(); // bond 0
    regionState(R).bond.pipi = 25; // Lv 1 (after 皮皮的羽毛)
    expect(dueBondScene(R, 'pipi')).toBe('bond_pipi_1');
    expect(dueBondScene(R, 'lulu')).toBeNull(); // no scene written for her yet
    bondSceneSeen(R, 'bond_pipi_1');
    expect(dueBondScene(R, 'pipi')).toBeNull();
  });
});
