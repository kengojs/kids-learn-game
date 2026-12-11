/* Hero skill effects (2026-12-04, tools/content/patch-hero-skill-fx.mjs, GDD §5.5 技能特效): every warrior skill and
   every mage skill from tier 2 up plays an effect of its own, each named effect exists in src/ui/skillfx.ts, and the
   sword / blade / hammer skills that strike up close are in MELEE_FX (the hero runs up first, and the blow gets its
   light). skillfx.ts needs Phaser, so its effect names are read from the source text. */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadTestContent } from './helpers';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

const src = readFileSync('src/ui/skillfx.ts', 'utf8');
/** the keys of one effect table (`const NAME: Record<string, Fx> = { key: async ...`) */
function table(name: string): string[] {
  const start = src.indexOf(`const ${name}: Record<string, Fx> = {`);
  expect(start, name).toBeGreaterThan(-1);
  const body = src.slice(start, src.indexOf('\n};', start));
  return [...body.matchAll(/^ {2}(\w+): async/gm)].map(m => m[1]);
}
const tiered = table('TFX');
const known = new Set([...table('FX'), ...table('HFX'), ...tiered]);
const hero = table('HFX');
const melee = JSON.parse(src.match(/export const MELEE_FX = (\[[^\]]*\])/)![1].replace(/'/g, '"')) as string[];
const classSkills = () => Object.values(G().common.skills).filter(s => s.cls === 'warrior' || s.cls === 'mage');

describe('hero skill effects', () => {
  it('every skill names an effect that exists', () => {
    for (const s of Object.values(G().common.skills)) expect(known.has(s.fx), `${s.id} → ${s.fx}`).toBe(true);
  });
  it('every warrior skill and every mage skill from tier 2 has a hero effect of its own', () => {
    const own = classSkills().filter(s => s.cls === 'warrior' || Number(s.tier) >= 2).filter(s => !(s.cls === 'mage' && ['m_water1', 'm_water2', 'm_wind1', 'm_wind2', 'm_thunder1'].includes(s.id)));
    for (const s of own) expect(hero, `${s.id} → ${s.fx}`).toContain(s.fx);
    const fx = classSkills().filter(s => s.cls === 'warrior').map(s => s.fx);
    expect(new Set(fx).size).toBe(fx.length); // 16 warrior skills, 16 different effects
  });
  it('the up-close sword, blade and hammer skills are melee; bows and spells are not', () => {
    for (const s of classSkills()) {
      const isMelee = melee.includes(s.fx);
      if (s.weapon === 'bow' || s.cls === 'mage') expect(isMelee, s.id).toBe(false);
    }
    for (const fx of ['sword_spin', 'sword_break', 'blade_rush', 'blade_dance', 'blade_cyclone', 'hammer_smash', 'hammer_quake', 'hammer_rocks', 'hammer_cataclysm']) expect(melee).toContain(fx);
  });
});

/* 2026-12-12: pet styles and the hero's support schools got effects of their own (TFX), which grow with the skill's
   level; magic pets' tier-3 spells (now hitting every enemy) each have an element storm */
describe('tiered skill effects', () => {
  const pet = () => Object.values(G().common.skills).filter(s => /^pet_[a-z]+_[123]$/.test(s.id));
  it('every pet style and every support school uses a tiered effect of its own', () => {
    for (const s of pet()) expect(tiered, `${s.id} → ${s.fx}`).toContain(s.fx);
    for (const s of Object.values(G().common.skills).filter(k => k.cls === 'support')) expect(tiered, `${s.id} → ${s.fx}`).toContain(s.fx);
    // one look per style: the three tiers of a style share it, different styles never do (the four buffs are shared
    // between pets and the hero on purpose)
    const byStyle = new Map<string, string>();
    for (const s of pet()) byStyle.set(s.id.replace(/_\d$/, ''), s.fx);
    const attack = ['pet_combo', 'pet_crit', 'pet_pierce', 'pet_chase', 'pet_blood'].map(x => byStyle.get(x));
    expect(new Set(attack).size).toBe(5);
  });
  it('the physical pet attacks run up close; buffs and spells do not', () => {
    for (const fx of ['pet_combo', 'pet_crit', 'pet_pierce', 'pet_chase', 'pet_blood']) expect(melee).toContain(fx);
    for (const fx of ['buff_atk', 'buff_spd', 'buff_def', 'buff_res', 'sk_sleep', 'sk_confuse', 'pspell_fire']) expect(melee).not.toContain(fx);
  });
  it('every magic pet tier-3 spell has an element storm of its own', () => {
    const fx = ['fire', 'water', 'thunder', 'wind', 'earth', 'light', 'dark'].map(e => G().common.skills[`p_${e}3`].fx);
    for (const f of fx) expect(tiered).toContain(f);
    expect(new Set(fx).size).toBe(7);
  });
  it('a cast event carries the skill level so the effect can grow with it', () => {
    const battle = readFileSync('src/core/battle/battle.ts', 'utf8');
    expect(battle).toMatch(/k: 'cast', who: from\.key, fx: s\.fx[^\n]*tier: s\.tier/);
    expect(src).toMatch(/function tierLayer\(/);
  });
});
