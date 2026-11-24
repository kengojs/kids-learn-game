/* Cutscene stage checks for every storybook (GDD §10.8), from the 2026-11-25 QA pass on books 4–10.
   1. A character must be on the stage (# place / # enter, and not # exit-ed) before a walk, run, jump, emote or face moves
      it: the stage makes an unknown actor at x = 0, so it pops in from the far left (Toto in Oz z5 / z11, the troll).
   2. A drag or tap needs its prop or character on the stage.
   3. The pictures checked one by one as looking left carry the facesLeft flag (else they walk backwards), and an alias
      or walk frame faces the same way as its picture. */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CHARS_HD } from '../../src/ui/chars-hd';

const DIR = join(__dirname, '../../assets/content-src/regions');
const MOVES = ['walk', 'run', 'jump', 'emote', 'face'];

/** problems in one story.ink. Choices restart from the state at the first option; a gather keeps everything any branch
 *  had (lenient); a stitch (= name) may be reached from anywhere in its chapter, so it starts with everyone the chapter
 *  has put on stage so far. */
function stageProblems(ink: string): string[] {
  const out: string[] = [];
  let on = new Set<string>(), ever = new Set<string>(), props = new Set<string>();
  let staged = false, snap: Set<string> | null = null;
  ink.split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith('===')) { on = new Set(); ever = new Set(); props = new Set(); staged = false; snap = null; }
    else if (/^=\s*\w/.test(t)) { on = new Set(ever); snap = null; }
    else if (t.startsWith('*')) { if (snap) on = new Set(snap); else snap = new Set(on); }
    else if (t.startsWith('-') && snap) { on = new Set([...snap, ...on]); snap = null; }
    for (const [, cmd, arg] of line.matchAll(/#\s*(\w+):\s*([^#]*)/g)) {
      const who = arg.trim().split(/\s+/)[0];
      if (cmd === 'stage') { on = new Set(); props = new Set(); staged = true; }
      else if (cmd === 'place' || cmd === 'enter') { on.add(who); ever.add(who); }
      else if (cmd === 'exit') on.delete(who);
      else if (cmd === 'prop') props.add(who);
      else if (cmd === 'unprop') props.delete(who);
      else if (staged && MOVES.includes(cmd) && who !== 'hero' && !on.has(who)) out.push(`line ${i + 1}: ${cmd} ${who} is not on the stage`);
      else if (staged && (cmd === 'drag' || cmd === 'tap') && !props.has(who) && !on.has(who)) out.push(`line ${i + 1}: ${cmd} ${who} has nothing to grab`);
    }
  });
  return out;
}

describe('story stages', () => {
  const regions = readdirSync(DIR).filter((r) => existsSync(join(DIR, r, 'story.ink')));
  it('finds all ten storybooks', () => expect(regions.length).toBeGreaterThanOrEqual(10));
  for (const r of regions) {
    it(`${r}: every moved character and grabbed thing is on the stage`, () => {
      expect(stageProblems(readFileSync(join(DIR, r, 'story.ink'), 'utf8'))).toEqual([]);
    });
  }
  it('catches a character moved before it enters', () => {
    expect(stageProblems('=== a ===\n# stage: s\n# enter: dorothy 600\n# run: toto 900\n')).toEqual(['line 4: run toto is not on the stage']);
    expect(stageProblems('=== a ===\n# stage: s\n# place: troll 900 left\n# exit: troll right\n# emote: troll !\n')).toHaveLength(1);
  });
});

describe('character facing (books 4–10, checked picture by picture 2026-11-25)', () => {
  const left = (id: string) => !!CHARS_HD[id]?.[2];
  it('the pictures that look left are flagged left', () => {
    for (const id of ['donkey', 'dog', 'cat', 'wild_boar', 'grey_duckling', 'white_swan', 'young_swan',
      'toto', 'field_crow', 'fairy_snail', 'kunlun_tiger', 'storm_ox', 'goat_s', 'goat_m', 'goat_b'])
      expect(left(id), id).toBe(true);
  });
  it('the pictures that look right stay unflagged', () => {
    for (const id of ['date_monkey', 'great_shark', 'shark_boss', 'ali', 'ali@walk1', 'houyi', 'houyi@walk1', 'rooster',
      'angry_camel', 'big_hound', 'mama_duck', 'grey_wolf'])
      expect(left(id), id).toBe(false);
  });
  it('an alias or a walk frame faces the same way as the picture it uses', () => {
    for (const [id, [file, , l]] of Object.entries(CHARS_HD)) {
      const base = id.match(/^(\w+)@walk\d$/)?.[1];
      if (base && CHARS_HD[base]) expect(!!l, id).toBe(left(base));
      const same = Object.entries(CHARS_HD).find(([o, [f]]) => o !== id && f === file && !o.includes('@'));
      if (same && !id.includes('@')) expect(!!l, `${id} / ${same[0]}`).toBe(left(same[0]));
    }
  });
});
