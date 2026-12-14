/* Full-outfit auras (GDD §7.7, 2026-12-12): what the hero's gear earns as a glow round the hero.
   - every piece of one set worn (a series set's five, the meadow set's four) → that set's aura (its school's colour);
   - all seven slots filled with red pieces → the red aura (crimson flames);
   - all seven slots filled with orange or red pieces → the orange aura (golden light).
   A full set wins over red, red over orange. Pure rule: the picture is src/ui/aura.ts. */
import { G } from '../data/content';
import { SLOTS, setAffixProgress } from '../stats/stats';
import type { SaveData } from '../progress/save';

/** the aura a worn outfit earns: a whole set (with its school), all red, or all orange-or-better */
export type Aura = { kind: 'set'; set: string; school: string } | { kind: 'red' } | { kind: 'orange' };

/** the aura of what the hero wears now, or null
 *  @example wornAura(save) // { kind: 'set', set: 'set_03_fire', school: 'fire' } when all five set_03_fire pieces are on */
export function wornAura(save: SaveData): Aura | null {
  const worn = SLOTS.map(sl => save.inventory.equipped[sl]).map(uid => uid ? save.inventory.equipment.find(e => e.uid === uid) : undefined);
  const bases = worn.filter(e => !!e).map(e => e!.base);
  // 套装词条 (§6): six pieces of one set light its aura, in its school's colour (before the old piece-list sets: rarer)
  const full = setAffixProgress(worn.filter(e => !!e) as NonNullable<typeof worn[number]>[]).find(w => w.count >= 6);
  if (full) return { kind: 'set', set: full.set.id, school: full.set.school };
  for (const set of Object.values(G().common.sets ?? {}))
    if (set.pieces.length && set.pieces.every(p => bases.includes(p))) return { kind: 'set', set: set.id, school: set.school ?? '' };
  if (worn.some(e => !e)) return null;
  if (worn.every(e => e!.quality === 'red')) return { kind: 'red' };
  if (worn.every(e => e!.quality === 'orange' || e!.quality === 'red')) return { kind: 'orange' };
  return null;
}
