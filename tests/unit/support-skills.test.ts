/* The hero's skill level cap (GDD §5.5): 10 before a rebirth, +10 per rebirth. (The six 2026-12-12 support schools were
   folded into 土 / 光 / 暗 by skills 3.0 on 2026-12-14: tests/unit/skills-v3.test.ts.) */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg } from '../../src/core/data/content';
import { skillLevelCap, upgradeSkill } from '../../src/core/progress/shop';

beforeAll(loadTestContent);

describe('the skill level cap: 10 before a rebirth, +10 per rebirth', () => {
  it('stops at the cap and a rebirth lifts it', () => {
    const s = freshSave(); s.currencies.points = 1e9; s.skills.owned.strike = 1;
    expect(skillLevelCap(s)).toBe(cfg().skillLevelCap);
    expect(cfg().skillLevelCap).toBe(10); expect(cfg().skillLevelCapPerRebirth).toBe(10);
    while (upgradeSkill(s, 'strike')) { /* raise it as far as it goes */ }
    expect(s.skills.owned.strike).toBe(10);
    s.adventure.rebirth = 1;
    expect(skillLevelCap(s)).toBe(20);
    while (upgradeSkill(s, 'strike')) { /* again */ }
    expect(s.skills.owned.strike).toBe(20);
  });
});
