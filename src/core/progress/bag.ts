/* The bag's order (GDD §7.1): best quality first (red → white), for equipment and items alike. */
import { G } from '../data/content';
import type { Quality, Slot } from '../data/types';
import { QUALITIES, pieceLevel } from '../forge/forge';
import type { EquipInstance } from './save';

const SLOT_ORDER: Slot[] = ['weapon', 'head', 'body', 'hands', 'feet', 'acc'];
const rank = (q: Quality | undefined) => QUALITIES.indexOf(q ?? 'white');

/** equipment, best first: quality, then +N, then slot (weapon → accessory), then the piece's level (forge.ts pieceLevel) */
export function sortEquip(list: EquipInstance[]): EquipInstance[] {
  const slotOf = (e: EquipInstance) => SLOT_ORDER.indexOf(G().common.equipment[e.base]?.slot);
  const lv = (e: EquipInstance) => pieceLevel(e);
  return [...list].sort((a, b) => rank(b.quality) - rank(a.quality) || b.enhance - a.enhance || slotOf(a) - slotOf(b) || lv(b) - lv(a));
}

/** item ids, best first: the item's quality, then the order of the items table */
export function sortItems(ids: string[]): string[] {
  const items = G().common.items, order = Object.keys(items);
  return [...ids].sort((a, b) => rank(items[b]?.quality) - rank(items[a]?.quality) || order.indexOf(a) - order.indexOf(b));
}
