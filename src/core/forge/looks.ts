/* Equipment looks (GDD §7.7): which picture a piece shows. Pools of GPT-drawn icons (tools/art-gen/gen_looks.py,
   strips listed in data/looks.ts), so two pieces of the same base rarely look alike:
   - a series set piece shows its own set's matching picture (weapon, head, body, hands, feet);
   - orange and red pieces pick from their own gilded / crimson pool for the slot (or weapon type);
   - other armour (head, body, hands, feet) picks from its level band's 30 (leather, cloth, steel; Lv1–10 … 91–100);
   - weapons pick from their type's 30, accessories from rings, amulets and charms;
   - relics (a boss's legendary) and shop pieces keep their own base picture.
   The pick is a hash of the piece's uid, so it is random between pieces but never changes for one piece, needs no
   save field, and old saves get looks too. No look (strip not drawn yet): undefined, the base picture is used. */
import { G } from '../data/content';
import { LOOK_STRIPS } from '../data/looks';

/** a picked look: the strip's id and the icon's index in it */
export type Look = { strip: string; index: number };

const ARMOUR = ['head', 'body', 'hands', 'feet'];
const MATERIALS = ['leather', 'cloth', 'steel'];
const SET_ORDER = ['weapon', 'head', 'body', 'hands', 'feet'];

/** a small stable hash (FNV-1a) */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** the level band of a level: 1 for Lv1–10 … 10 for Lv91–100 */
export const lookBand = (level: number) => Math.min(10, Math.max(1, Math.ceil(level / 10)));

/** every strip a piece of this base and quality may pick from (empty: it keeps its base picture) */
export function lookPool(base: string, quality: string): string[] {
  const d = G().common.equipment[base];
  if (!d || d.effectId) return [];
  if (d.setId) return LOOK_STRIPS[d.setId] ? [d.setId] : [];
  const kind = d.slot === 'weapon' ? d.wtype || 'staff' : d.slot;
  let pool: string[];
  if (quality === 'orange' || quality === 'red') pool = [`${quality}_${kind}`];
  else if (ARMOUR.includes(d.slot)) pool = MATERIALS.map(m => `arm_${d.slot}_b${String(lookBand(d.level)).padStart(2, '0')}_${m}`);
  else if (d.slot === 'weapon') pool = [1, 2, 3].map(n => `wpn_${kind}_${n}`);
  else pool = ['acc_ring', 'acc_amulet', 'acc_charm'];
  // single pieces drawn one per picture (tools/art-gen/gen_looks_tela.py --one): one strip per slot, weapon type and
  // accessory kind, for every level band, in the orange / red pools' stead only for white … purple pieces
  if (quality !== 'orange' && quality !== 'red') pool.push(...(d.slot === 'acc' ? ['one_ring', 'one_amulet', 'one_charm'] : [`one_${kind}`]));
  return pool.filter(s => LOOK_STRIPS[s]);
}

/** the look of one piece, or undefined when it keeps its base picture
 *  @example lookOf({ uid: 'e12', base: 'straw_hat', quality: 'blue' }) // { strip: 'arm_head_b01_cloth', index: 7 } */
export function lookOf(e: { uid: string; base: string; quality: string; shop?: boolean }): Look | undefined {
  if (e.shop) return undefined;
  const pool = lookPool(e.base, e.quality);
  if (!pool.length) return undefined;
  const d = G().common.equipment[e.base];
  if (d.setId) { const i = SET_ORDER.indexOf(d.slot); return i >= 0 && i < LOOK_STRIPS[d.setId] ? { strip: d.setId, index: i } : undefined; }
  const h = hash(e.uid + '|' + e.base), strip = pool[h % pool.length];
  return { strip, index: Math.floor(h / pool.length) % LOOK_STRIPS[strip] };
}
