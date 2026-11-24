/* 地宫 backgrounds (GDD §5.8): the look by floor, and that every GPT piece the code draws is shipped and small. */
import { describe, it, expect } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { THEME_FLOORS, DUNGEON_THEMES, dungeonTheme, dungeonGloom } from '../../src/ui/dungeon-theme';
import { DUNGEON_ART } from '../../src/ui/dungeon-art';

describe('dungeon looks', () => {
  it('changes theme every THEME_FLOORS floors and comes round again', () => {
    expect(dungeonTheme(1)).toBe(DUNGEON_THEMES[0]);
    expect(dungeonTheme(THEME_FLOORS)).toBe(DUNGEON_THEMES[0]);
    expect(dungeonTheme(THEME_FLOORS + 1)).toBe(DUNGEON_THEMES[1]);
    expect(dungeonTheme(THEME_FLOORS * DUNGEON_THEMES.length + 1)).toBe(DUNGEON_THEMES[0]);
    for (let f = 1; f <= 999; f += 37) expect(DUNGEON_THEMES).toContain(dungeonTheme(f));
  });
  it('gets a little darker each round of themes, never too dark', () => {
    const round = THEME_FLOORS * DUNGEON_THEMES.length;
    expect(dungeonGloom(round + 1)).toBeGreaterThan(dungeonGloom(1));
    expect(dungeonGloom(999)).toBeLessThanOrEqual(0.35);
  });
});

describe('dungeon pieces', () => {
  it('ships every piece the background uses, all of them small', () => {
    for (const n of ['wall', 'floor', 'pillar', 'torch', 'arch', 'crystals', 'rubble', 'banner', 'mushrooms']) expect(DUNGEON_ART[n]).toBeDefined();
    let total = 0;
    for (const n of Object.keys(DUNGEON_ART)) {
      const f = `public/assets/dungeon/${n}.png`;
      expect(existsSync(f)).toBe(true);
      total += statSync(f).size;
    }
    expect(total).toBeLessThan(150 * 1024); // 999 floors from well under 150 KB of pictures
  });
});
