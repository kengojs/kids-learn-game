/* Full-outfit auras (GDD §7.7): a whole set, all red, all orange-or-better; a set wins over red, red over orange. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { newEquip } from '../../src/core/progress/adventure';
import { wornAura } from '../../src/core/forge/aura';
import { G } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import type { EquipSlot, Quality } from '../../src/core/data/types';
import type { SaveData } from '../../src/core/progress/save';

beforeAll(loadTestContent);

const wear = (s: SaveData, base: string, quality: Quality, slot?: EquipSlot) => {
  const e = newEquip(s, base, quality, makeRng(7));
  s.inventory.equipment.push(e);
  const sl = G().common.equipment[base].slot;
  s.inventory.equipped[slot ?? (sl === 'acc' ? 'acc1' : sl as EquipSlot)] = e.uid;
};
/** a plain base for each slot that is not in 草原新手套 (so no set is whole; the series sets are gone, 2026-12-14) */
const plain = (slot: string) => Object.values(G().common.equipment).find(e => e.slot === slot && !e.effectId && !e.pvp && !G().common.sets.meadow_set.pieces.includes(e.id))!.id;
const dressAll = (s: SaveData, quality: (slot: EquipSlot) => Quality) => {
  for (const slot of ['weapon', 'head', 'body', 'hands', 'feet'] as EquipSlot[]) wear(s, plain(slot), quality(slot), slot);
  wear(s, plain('acc'), quality('acc1'), 'acc1'); wear(s, plain('acc'), quality('acc2'), 'acc2');
};

describe('full-outfit auras', () => {
  it('gives no aura to a hero in mixed gear', () => {
    const s = freshSave();
    dressAll(s, sl => sl === 'head' ? 'purple' : 'orange');
    expect(wornAura(s)).toBeNull();
  });
  it('gives the orange aura when all seven slots are orange or red', () => {
    const s = freshSave();
    dressAll(s, sl => sl === 'feet' ? 'red' : 'orange');
    expect(wornAura(s)).toEqual({ kind: 'orange' });
  });
  it('gives the red aura only when all seven are red, and none with an empty slot', () => {
    const s = freshSave();
    dressAll(s, () => 'red');
    expect(wornAura(s)).toEqual({ kind: 'red' });
    s.inventory.equipped.acc2 = null as unknown as string;
    expect(wornAura(s)).toBeNull();
  });
  it('gives a whole set its own aura, which wins over red', () => {
    const s = freshSave();
    dressAll(s, () => 'red');
    for (const p of G().common.sets.meadow_set.pieces) wear(s, p, 'orange');
    expect(wornAura(s)).toEqual({ kind: 'set', set: 'meadow_set', school: '' });
    s.inventory.equipped.feet = null as unknown as string;
    expect(wornAura(s)?.kind).not.toBe('set');
  });
});
