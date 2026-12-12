/* Equipment looks (GDD §7.7): pieces pick a random but stable picture from their pool; sets show their own matching
   pictures; orange and red use their own pools; relics and shop pieces keep the base picture; every strip on disk. */
import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync } from 'node:fs';
import { loadTestContent } from './helpers';
import { G } from '../../src/core/data/content';
import { lookOf, lookPool, lookBand } from '../../src/core/forge/looks';
import { LOOK_STRIPS } from '../../src/core/data/looks';

beforeAll(loadTestContent);

const piece = (uid: string, base: string, quality: string, shop = false) => ({ uid, base, quality, shop });
const lowHead = () => Object.values(G().common.equipment).find(e => e.slot === 'head' && e.quality === 'white' && !e.setId && !e.effectId && e.level <= 10)!.id;

describe('equipment looks', () => {
  it('puts levels in 10-level bands', () => {
    expect([1, 10, 11, 55, 91, 100, 140].map(lookBand)).toEqual([1, 1, 2, 6, 10, 10, 10]);
  });
  it('picks armour from its band\'s leather, cloth and steel strips and the single head pieces', () => {
    expect(lookPool(lowHead(), 'blue').every(s => /^(arm_head_b01_(leather|cloth|steel)|one_head)$/.test(s))).toBe(true);
  });
  it('adds the single-piece strip of the slot or weapon type, but not to orange and red pools', () => {
    const sword = Object.values(G().common.equipment).find(e => e.wtype === 'sword' && e.quality === 'white' && !e.setId && !e.effectId)!.id;
    expect(lookPool(sword, 'blue').includes('one_sword')).toBe(!!LOOK_STRIPS.one_sword);
    expect(lookPool(lowHead(), 'purple').includes('one_head')).toBe(!!LOOK_STRIPS.one_head);
    expect(lookPool(sword, 'red').some(s => s.startsWith('one_'))).toBe(false);
  });
  it('gives one piece the same look every time, and different pieces different looks', () => {
    const a = lookOf(piece('e1', lowHead(), 'blue'));
    expect(lookOf(piece('e1', lowHead(), 'blue'))).toEqual(a);
    const looks = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(lookOf(piece('u' + i, lowHead(), 'green')))));
    expect(looks.size).toBeGreaterThan(5);
    for (let i = 0; i < 40; i++) { const l = lookOf(piece('u' + i, lowHead(), 'green'))!; expect(l.index).toBeLessThan(LOOK_STRIPS[l.strip]); }
  });
  it('shows a set piece its own set\'s matching picture, in weapon-head-body-hands-feet order', () => {
    expect(lookOf(piece('x', 'set_01_fire_weapon', 'set'))).toEqual({ strip: 'set_01_fire', index: 0 });
    expect(lookOf(piece('y', 'set_01_fire_feet', 'set'))).toEqual({ strip: 'set_01_fire', index: 4 });
  });
  it('gives orange and red pieces their own pools', () => {
    const sword = Object.values(G().common.equipment).find(e => e.wtype === 'sword' && e.quality === 'white' && !e.setId)!.id;
    expect(lookOf(piece('r', sword, 'red'))!.strip).toBe('red_sword');
    expect(lookPool(sword, 'orange')).toEqual(LOOK_STRIPS.orange_sword ? ['orange_sword'] : []);
  });
  it('keeps the base picture for relics and shop pieces', () => {
    const relic = Object.values(G().common.equipment).find(e => e.effectId)!;
    expect(lookOf(piece('a', relic.id, relic.quality))).toBeUndefined();
    expect(lookOf(piece('b', lowHead(), 'white', true))).toBeUndefined();
  });
  it('has every listed strip on disk', () => {
    for (const s of Object.keys(LOOK_STRIPS)) expect(existsSync(`public/assets/looks/${s}.png`), s).toBe(true);
  });
});
