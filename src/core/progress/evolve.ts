/* Pet evolution (GDD §8.1), driven by the pet_evolutions table: one row per step, any number of steps per pet, at any
   level, optionally after a hero rebirth. Rows that share a `from` are branches (进化线) the child picks between.
   A step needs only its level (and rebirths) and costs its items (进化石), gold and study points — no knowledge gate; level, aptitude, exp and attribute points stay. */
import { G } from '../data/content';
import type { PetEvolution } from '../data/types';
import { addItem, itemCount, type SaveData } from './save';

/** the steps (branches) a pet of this form can take next */
export const evolutionsFrom = (base: string): PetEvolution[] => G().common.petEvolutions.filter(e => e.from === base);
/** the first form of a pet's line (the form an egg hatches or the story gives) */
export function petRoot(base: string): string {
  const seen = new Set<string>();
  let b = base;
  for (;;) {
    const prev = G().common.petEvolutions.find(e => e.to === b);
    if (!prev || seen.has(prev.from)) return b;
    seen.add(b); b = prev.from;
  }
}
/** every form in a pet's line, from the root down every branch */
export function petLine(base: string): string[] {
  const out = [petRoot(base)];
  for (let i = 0; i < out.length; i++) for (const e of evolutionsFrom(out[i])) if (!out.includes(e.to)) out.push(e.to);
  return out;
}
/** true if the child already has some form of this pet's line */
export const hasPetLine = (save: SaveData, base: string) => { const line = petLine(base); return save.pets.some(p => line.includes(p.base)); };

/** what is still missing for one step ('' = nothing; the list is empty when it can evolve) */
export function evolveMissing(save: SaveData, uid: string, evoId: string): string[] {
  const p = save.pets.find(x => x.uid === uid), e = G().common.petEvolutions.find(x => x.id === evoId);
  if (!p || !e || e.from !== p.base) return ['不能这样进化'];
  const out: string[] = [];
  if (p.level < e.level) out.push(`宠物 ${e.level} 级（现在 ${p.level} 级）`);
  if (save.adventure.rebirth < e.rebirth) out.push(`主角 ${e.rebirth} 转`);
  for (const [id, n] of Object.entries(e.items)) if (itemCount(id) < n) out.push(`${G().common.items[id]?.name ?? id} ×${n}（有 ${itemCount(id)}）`);
  if (save.currencies.gold < e.gold) out.push(`🪙 ${e.gold}（有 ${save.currencies.gold}）`);
  if (save.currencies.points < e.points) out.push(`${e.points} 学识积分（有 ${save.currencies.points}）`);
  return out;
}
/** true if the pet could take some step now or soon: shown as the 进化 button */
export const canEvolveSome = (save: SaveData, uid: string) => {
  const p = save.pets.find(x => x.uid === uid);
  return !!p && evolutionsFrom(p.base).some(e => !evolveMissing(save, uid, e.id).length);
};

export function evolve(save: SaveData, uid: string, evoId: string) {
  const missing = evolveMissing(save, uid, evoId);
  if (missing.length) return { ok: false as const, why: '还差：' + missing.join('、') };
  const p = save.pets.find(x => x.uid === uid)!, e = G().common.petEvolutions.find(x => x.id === evoId)!;
  for (const [id, n] of Object.entries(e.items)) addItem(id, -n);
  save.currencies.gold -= e.gold; save.currencies.points -= e.points;
  p.base = e.to;
  return { ok: true as const, to: e.to };
}
