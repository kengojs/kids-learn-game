/* Hero names and the player id (GDD §5.0 创建勇者). Pure rules, no Phaser: the screens ask the backend
   (Api.checkNames / claimName) whether a name is free, these functions decide whether it is allowed at all. */
import type { Rng } from '../rng';
import type { SaveData } from './save';

/** the name rules, from cfg (nameMin / nameMax) and common.names (banned) */
export interface NameRules { min: number; max: number; banned: string[] }

/** a typed name made tidy: spaces and symbols dropped, so "  星 星!" becomes "星星". Only Chinese characters, letters and digits stay. */
export function cleanName(raw: string): string {
  return [...raw.normalize('NFKC')].filter(ch => /[\p{Script=Han}A-Za-z0-9]/u.test(ch)).join('');
}

/** the key two names are compared by for "already taken": case does not count ("Leo" and "leo" are the same name) */
export const nameKey = (name: string) => cleanName(name).toLowerCase();

/** why a (cleaned) name is not allowed, or '' when it is. Checks the length in characters and the banned words. */
export function nameProblem(name: string, r: NameRules): string {
  const n = [...name].length;
  if (n === 0) return '先给勇者起个名字吧';
  if (n < r.min) return `名字至少 ${r.min} 个字`;
  if (n > r.max) return `名字最多 ${r.max} 个字`;
  const low = name.toLowerCase();
  if (r.banned.some(w => w && low.includes(w.toLowerCase()))) return '这个名字不太合适，换一个吧';
  return '';
}

/** `count` different random names (adj + noun) that pass the rules, in random order. The caller then asks the backend
   which of them are free, so a random name is never one somebody already has. */
export function randomNames(rng: Rng, parts: { adj: string[]; noun: string[] }, r: NameRules, count: number): string[] {
  const all: string[] = [];
  for (const a of parts.adj) for (const n of parts.noun) { const name = a + n; if (!nameProblem(name, r)) all.push(name); }
  return rng.shuffle(all).slice(0, count);
}

/** a new player id: random, never shown to the child; it is who owns the name once there is a real server */
export function newPlayerId(rng: () => number = Math.random): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return 'p_' + c.randomUUID().replace(/-/g, '');
  let s = 'p_';
  for (let i = 0; i < 32; i++) s += Math.floor(rng() * 16).toString(16);
  return s;
}

/** what changing the hero costs after creation: cfg.renameGold for a new name, cfg.avatarChangeGold for a new look */
export function profileChangeCost(save: SaveData, next: { name: string; avatar: string; colors?: number[] }, c: { renameGold: number; avatarChangeGold: number }, offered?: string[]) {
  const p = save.profile;
  const same = (a: number[] = [], b: number[] = []) => [0, 1, 2].every(i => (a[i] ?? 0) === (b[i] ?? 0));
  // a new look or new colours cost avatarChangeGold; free when the saved look is no longer offered (`offered` = the looks' ids)
  const gone = !!p && !!offered && !offered.includes(p.avatar);
  const rename = !!p && nameKey(next.name) !== nameKey(p.heroName);
  const look = !!p && (next.avatar !== p.avatar || !same(next.colors, p.colors));
  return { rename, look, gold: (rename ? c.renameGold : 0) + (look && !gone ? c.avatarChangeGold : 0) };
}
