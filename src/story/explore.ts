/* Exploration scenes: the rules, kept apart from the drawing so they can be tested. A run walks through the
   scene's steps in order. Nothing can be failed: a wrong tap only counts towards showing the hint (after
   cfg.exploreHintAfter misses), and finishing gives the scene's reward once and lets the chapter's story start. */
import type { ExploreDef, ExploreStep } from '../core/data/types';
import { cfg } from '../core/data/content';
import { regionState, type SaveData } from '../core/progress/save';
import { grant, type Gains } from '../core/progress/adventure';
import type { Rng } from '../core/rng';

/** wrong taps before the hint shows (cfg.exploreHintAfter) */
export const hintAfter = () => cfg().exploreHintAfter;

export type TapResult = 'right' | 'wrong' | 'again' | 'stepDone';

export class ExploreRun {
  step = 0;
  found = new Set<string>();     // answers found in this step
  spelled = 0;                   // letters placed in a spell step
  misses = 0;                    // wrong tries in this step
  missesTotal = 0;
  clues: string[] = [];          // ids of clue objects found, in order
  constructor(public def: ExploreDef) {}

  get current(): ExploreStep | null { return this.def.steps[this.step] ?? null; }
  get done() { return this.step >= this.def.steps.length; }
  get showHint() { return this.misses >= hintAfter(); }

  private next(): TapResult { this.step++; this.found.clear(); this.spelled = 0; this.misses = 0; return 'stepDone'; }
  private miss(): TapResult { this.misses++; this.missesTotal++; return 'wrong'; }
  private clue(id: string) { if (this.def.objects.find(o => o.id === id)?.clue && !this.clues.includes(id)) this.clues.push(id); }

  /** a tap on an object (after its cover, if any, is gone) */
  tap(id: string): TapResult {
    const st = this.current;
    if (!st || st.kind !== 'find') { this.clue(id); return 'again'; }
    if (!st.answer.includes(id)) return this.miss();
    if (this.found.has(id)) return 'again';
    this.found.add(id); this.clue(id);
    return this.found.size >= (st.need ?? st.answer.length) ? this.next() : 'right';
  }
  /** an option picked in a choose step */
  choose(i: number): TapResult {
    const st = this.current;
    if (!st || st.kind !== 'choose') return 'again';
    return i === st.answer ? this.next() : this.miss();
  }
  /** the letter the spell step wants next */
  get wantLetter(): string | null {
    const st = this.current;
    return st && st.kind === 'spell' ? st.spell[this.spelled] ?? null : null;
  }
  /** a letter tile tapped in a spell step */
  letter(ch: string): TapResult {
    const want = this.wantLetter, st = this.current;
    if (!want || !st || st.kind !== 'spell') return 'again';
    if (ch.toLowerCase() !== want) return this.miss();
    this.spelled++;
    return this.spelled >= st.spell.length ? this.next() : 'right';
  }
}

/** the letter tiles of a spell step: the word's letters plus the extras, shuffled */
export function spellTiles(spell: string, extra: string, rng: Rng) {
  return rng.shuffle([...spell, ...extra].map(c => c.toUpperCase()));
}

export const explored = (save: SaveData, regionId: string, id: string) => !!regionState(regionId).flags['explored:' + id];

/** finishing a scene: its reward the first time, and the flag that lets the chapter's story start */
export function finishExplore(save: SaveData, regionId: string, def: ExploreDef, rng: Rng): Gains | null {
  const rs = regionState(regionId), key = 'explored:' + def.id;
  if (rs.flags[key]) return null;
  rs.flags[key] = true;
  return grant(save, def.reward, rng);
}
