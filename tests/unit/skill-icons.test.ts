/* Every skill has an icon of its own (GDD §5.5, 2026-12-12): tools/art-gen/gen_skill_icons.py draws them with the tela
   service and fits each into a 128 px picture (public/assets/skills/<id>.png), and writes the list the game loads
   (src/ui/skill-icons.ts). A skill with no icon yet keeps its emoji, so this test guards the whole set. */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { SKILL_ICONS, SKILL_ICON_CELLS, SKILL_ICON_PX } from '../../src/ui/skill-icons';

const content = JSON.parse(readFileSync('public/content/common.json', 'utf8')) as { skills: Record<string, { id: string }> };
const ids = Object.keys(content.skills);
/** skills 3.0 skills with no old picture to take over: drawn later with tela */
const PENDING = ['s_wood1', 's_wood2', 's_wood3', 's_wood4', 's_break2', 's_break3', 's_break4',
  's_sleep2', 's_sleep3', 's_confuse2', 's_confuse3', 's_confuse4'];

/** width and height out of a PNG's IHDR (bytes 16–24), so the test needs no image library */
function pngSize(file: string): [number, number] {
  const b = readFileSync(file);
  expect(b.subarray(1, 4).toString('ascii'), file).toBe('PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe('skill icons', () => {
  // skills 3.0 (2026-12-14): the new school skills took over the pictures of the old skills they grew from; the
  // ones in PENDING show their emoji until tela draws their icons
  it('every skill has its own icon in the manifest (or is waiting for one)', () => {
    const missing = ids.filter(id => !SKILL_ICONS.includes(id) && !PENDING.includes(id));
    expect(missing).toEqual([]);
    expect(new Set(SKILL_ICONS).size).toBe(SKILL_ICONS.length); // no duplicates
    // nothing listed that is not a skill any more
    expect(SKILL_ICONS.filter(id => !ids.includes(id))).toEqual([]);
  });

  it('the picture of every skill exists, is the square the list promises, and is not empty', () => {
    const side = SKILL_ICON_CELLS * SKILL_ICON_PX;
    for (const id of SKILL_ICONS) {
      const f = `public/assets/skills/${id}.png`;
      expect(existsSync(f), f).toBe(true);
      expect(pngSize(f), f).toEqual([side, side]);
      expect(statSync(f).size, `${f} looks blank`).toBeGreaterThan(400);
    }
  });
});
