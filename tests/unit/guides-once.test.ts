/* Spotlight guides are shown once (GDD §5.1, user 2026-11-26): the battle guide came back every fight because an
   older server build drops settings.guides and the action results put the server's save in place. The device keeps
   its own list per player, so a guide marked shown stays shown. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { S } from '../../src/core/progress/save';
import { guideSeen, markGuide, skillGuideDue, skillPageGuideDue, SKILL_GUIDE_SKILL } from '../../src/core/progress/guides';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

/** a Map-backed stand-in for the browser's localStorage */
const memStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
};
const player = (id: string) => { S().profile = { heroName: 'x', avatar: 'hero', createdAt: 0, playerId: id }; };

describe('guides are shown once', () => {
  let saved: unknown;
  beforeEach(() => { saved = (globalThis as { localStorage?: unknown }).localStorage; (globalThis as { localStorage?: unknown }).localStorage = memStorage(); });
  afterEach(() => { (globalThis as { localStorage?: unknown }).localStorage = saved; });

  it('stays seen when the server copy of the save comes back without settings.guides', () => {
    freshSave(); player('p1');
    expect(guideSeen('battle')).toBe(false);
    markGuide('battle');
    S().settings.guides = []; // the old server kept no guides: its save replaced ours
    expect(guideSeen('battle')).toBe(true);
  });
  it('is kept in the save too, and per player on a shared device', () => {
    freshSave(); player('p1');
    markGuide('prep');
    expect(S().settings.guides).toContain('prep');
    freshSave(); player('p2'); // another child on the same tablet still gets the guide
    expect(guideSeen('prep')).toBe(false);
  });
});

describe('换技能 / 技能升级 guides (GDD §5)', () => {
  it('the guided skill is a real 通用 skill', () => {
    expect(G().common.skills[SKILL_GUIDE_SKILL]?.name).toBe('破甲光');
  });
  it('wait until the story gives 破甲光, then each shows once', () => {
    const s = freshSave(), seen = new Set<string>(), has = (id: string) => seen.has(id);
    expect(skillGuideDue(s, has)).toBe(false);
    expect(skillPageGuideDue(s, has)).toBe(false);
    s.skills.owned[SKILL_GUIDE_SKILL] = 1;
    expect(skillGuideDue(s, has)).toBe(true);
    expect(skillPageGuideDue(s, has)).toBe(true);
    seen.add('skills.new');
    expect(skillGuideDue(s, has)).toBe(false);
    seen.add('skills.swap');
    expect(skillPageGuideDue(s, has)).toBe(true); // the upgrade card still waits
    seen.add('skills.upgrade');
    expect(skillPageGuideDue(s, has)).toBe(false);
  });
});
