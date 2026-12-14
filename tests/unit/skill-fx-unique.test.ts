/* Every skill has an effect of its own (GDD §5.5 技能特效, 2026-12-12): src/ui/skillfx-spec.ts gives each of the 154
   skills a composition (a motif), two colours, an optional signature mark and a strength. A skill that hits — or
   blesses — everyone also names a big-scene layer, so a 全体 skill changes the whole field while a 单体 / 两个 / 队友
   skill only works on the targets it has. No two skills share the same look. The table is plain data (no Phaser), so
   the test can read it without a renderer; the renderer's own tables are typed by these names, so a missing motif or
   scene is a compile error rather than a runtime one. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SKILL_FX, MOTIFS, SCENES } from '../../src/ui/skillfx-spec';

/** the skills table as the game loads it (public/content/common.json is read without a DOM) */
const content = JSON.parse(readFileSync('public/content/common.json', 'utf8')) as {
  skills: Record<string, { id: string; target: string; fx: string; cls?: string; tier?: number }>;
};
const skills = Object.values(content.skills);
const spec = (id: string) => SKILL_FX[id];
const sig = (id: string) => {
  const s = spec(id);
  return [s.m, s.a, s.b, s.g ?? '', s.n ?? 1, s.s ?? ''].join('|');
};

describe('one effect per skill', () => {
  it('every skill in the table has a spec, and there is no spec for a skill that is gone', () => {
    for (const s of skills) expect(spec(s.id), s.id).toBeTruthy();
    const ids = new Set(skills.map(s => s.id));
    for (const id of Object.keys(SKILL_FX)) expect(ids.has(id), id).toBe(true);
  });

  it('no two skills look the same (composition, colours, mark, strength and scene all equal)', () => {
    const seen = new Map<string, string>();
    const same: string[] = [];
    for (const s of skills) {
      const k = sig(s.id);
      if (seen.has(k)) same.push(`${s.id} = ${seen.get(k)} (${k})`);
      else seen.set(k, s.id);
    }
    expect(same).toEqual([]);
  });

  it('every 全体 skill calls up a big scene, and no other skill does', () => {
    for (const s of skills) {
      if (s.target === 'all') expect(spec(s.id).s, `${s.id} (全体) needs a scene`).toBeTruthy();
      else expect(spec(s.id).s, `${s.id} (${s.target}) must not have a scene`).toBeUndefined();
    }
    // the field-wide cases exist in numbers: the 全体 skills of all four kinds
    const all = skills.filter(s => s.target === 'all');
    expect(all.filter(s => spec(s.id).s).length).toBe(all.length);
    // (2026-12-14: tier-2 hero skills hit two, not everyone, so there are fewer of them)
    expect(all.length).toBeGreaterThan(40);
  });

  it('every motif and scene named by a skill is one of the lists', () => {
    for (const s of skills) {
      expect(MOTIFS).toContain(spec(s.id).m);
      if (spec(s.id).s) expect(SCENES).toContain(spec(s.id).s);
    }
    // all of them are actually used (nothing dead in the list)
    const usedM = new Set(skills.map(s => spec(s.id).m));
    const usedS = new Set(skills.map(s => spec(s.id).s).filter(Boolean));
    expect([...MOTIFS].filter(m => !usedM.has(m))).toEqual([]);
    expect([...SCENES].filter(s => !usedS.has(s))).toEqual([]);
  });

  it('a single-target or two-target skill stays on its targets: no scene, and a mark only at its own strength', () => {
    for (const s of skills.filter(x => x.target === 'single' || x.target === 'two')) {
      const f = spec(s.id);
      expect(f.s).toBeUndefined();
      expect(f.n ?? 1).toBeGreaterThanOrEqual(1);
      expect(f.n ?? 1).toBeLessThanOrEqual(4);
    }
  });
});

describe('the battle hands the skill id to the effect', () => {
  const battle = readFileSync('src/core/battle/battle.ts', 'utf8');
  const scene = readFileSync('src/scenes/Battle.ts', 'utf8');
  const fx = readFileSync('src/ui/skillfx.ts', 'utf8');

  it('a cast event carries the skill id, and both casts pass it on', () => {
    expect(battle).toMatch(/k: 'cast'[^\n]*skill: s\.id/);
    expect(battle).toMatch(/skill\?: string/);
    // the ordinary cast and the replay of a combo attack
    expect(scene.match(/skill: (c|e)\.skill/g)?.length).toBe(2);
  });

  it('playFx plays the skill’s own effect before the generic fx tables', () => {
    expect(fx).toMatch(/const spec = opt\.skill \? SKILL_FX\[opt\.skill\] : undefined/);
    expect(fx).toMatch(/if \(spec\) \{ makeSkillTextures\(scene\); return playSpec\(/);
    // the renderer implements every motif and scene of the spec lists
    expect(fx).toMatch(/const MOTIF: Record<MotifName, MotifFx> = \{/);
    expect(fx).toMatch(/const SCENE_FX: Record<SceneName, SceneFx> = \{/);
  });
});
