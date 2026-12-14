/* 套装词条 text for cards and the hero page (equipment 3.0 §6, GDD §7.0.3): a set's name, how many pieces are worn,
   its tier, and the 2 / 4 / 6-piece effects at that tier (reached ones marked). Display only. */
import { G, cfg } from '../core/data/content';
import { attr, fmt, setAffixProgress, setScaled, wornPieces, type WornSet } from '../core/stats/stats';
import type { SaveData } from '../core/progress/save';
import type { SetAffixDef } from '../core/data/types';

/** one tier line: how many pieces it needs, what it gives, and whether it is on */
export interface SetTierLine { n: number; text: string; on: boolean }

/** "暴击率 +4%、暴伤 +25%" for a set's stat block at its tier */
const statText = (st: Record<string, number>, mul: number) =>
  Object.entries(setScaled(st, mul)).map(([k, v]) => `${attr(k)?.name ?? k} +${fmt(k, v)}`).join('、');
/** a 6-piece text with its params filled in: shares as %, whole numbers as they are */
const fill = (t: string, params: Record<string, number>) =>
  t.replace(/\{(\w+)\}/g, (_, k) => { const v = params[k] ?? 0; return k === 'add' ? String(v) : `${Math.round(v * 100)}%`; });

/** the 2 / 4 / 6-piece lines of `set` for a wearer with `count` pieces at multiplier `mul` */
export function setTierLines(set: SetAffixDef, count: number, mul: number): SetTierLine[] {
  const four = [statText(set.four, mul), set.fourFx ? cfg().setAffix?.fourFxText?.[set.fourFx] ?? '' : ''].filter(Boolean).join('、');
  return [
    { n: 2, text: statText(set.two, mul), on: count >= 2 },
    { n: 4, text: four, on: count >= 4 },
    { n: 6, text: fill(set.sixText, setScaled(set.sixParams, mul)), on: count >= 6 },
  ];
}
/** the hero's progress on set `id` (0 pieces at tier 1 when none is worn) */
export function wornSet(save: SaveData, id: string): WornSet {
  return setAffixProgress(wornPieces(save)).find(w => w.set.id === id) ?? { set: G().common.setAffixes[id], count: 0, tier: 1, mul: 1 };
}
/** "🗡️裂锋套（已穿 2 / 6，第 3 段 ×1.30）" */
export const setTitle = (w: WornSet) => `${w.set.emoji}${w.set.name}套（已穿 ${w.count} / ${cfg().setAffix?.maxPieces ?? 6}，第 ${w.tier} 段${w.mul > 1 ? ` ×${w.mul.toFixed(2)}` : ''}）`;
