/* The shared parts of the action table (online-server-spec §2.1): the context an action runs in, the refusal
   error, and the argument checks every action starts with. No Phaser. */
import type { Rng } from '../rng';
import type { OnlineRecord, SaveData } from '../progress/save';

export interface ActCtx {
  rng: Rng; now: number; day: number;
  /** the server runs with DEV_CHEATS=1 (debug.grant, the debug clock) */
  dev: boolean;
  /** who holds a hero name (by nameKey): the server's name table; without it names are not checked here */
  nameOwner?: (key: string) => string | null | undefined;
  /** PK (battle/pk.ts): another player's save by their id, as the server has it; null = no such player, or this player
      themself. Without it (offline) there is nobody to challenge */
  pkOpponent?: (playerId: string) => SaveData | null;
}
export type Action = (s: SaveData, args: any, ctx: ActCtx) => unknown;

/** an action refused: `code` for the program (bad_args, already_claimed, too_fast…), `detail` for the child */
export class ActError extends Error {
  constructor(public code: string, public detail?: string) { super(detail ? `${code}: ${detail}` : code); this.name = 'ActError'; }
}

export function need(ok: unknown, code: string, detail?: string): asserts ok {
  if (!ok) throw new ActError(code, detail);
}
/** a rule function's { ok, why } answer: refused when not ok */
export function okOr<R extends { ok: boolean; why?: string }>(r: R): R {
  if (!r.ok) throw new ActError('refused', r.why);
  return r;
}

export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export function argsOf(v: unknown): Record<string, unknown> {
  if (v === undefined || v === null) return {};
  need(isObj(v), 'bad_args', 'args');
  return v;
}
export function str(v: unknown, name: string, max = 120): string {
  need(typeof v === 'string' && v.length > 0 && v.length <= max, 'bad_args', name);
  return v;
}
export function int(v: unknown, name: string, lo: number, hi: number): number {
  need(typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi, 'bad_args', name);
  return v;
}
export function num(v: unknown, name: string, lo: number, hi: number): number {
  need(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi, 'bad_args', name);
  return v;
}
export function bool(v: unknown, name: string): boolean {
  need(typeof v === 'boolean', 'bad_args', name);
  return v;
}
export function oneOf<T extends string>(v: unknown, name: string, list: readonly T[]): T {
  need(typeof v === 'string' && (list as readonly string[]).includes(v), 'bad_args', name);
  return v as T;
}

/** the server-only part of the save */
export const onlineOf = (s: SaveData): OnlineRecord => (s.online ??= {});
