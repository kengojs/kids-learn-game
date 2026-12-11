/* What a story knot can say, read straight from the compiled Ink JSON (no runtime): the knot's tags and those of
   the knots it diverts or tunnels to. story.tags only accepts tags that appear here (online-server-spec §2.2).
   Compiled tags look like "#", "^pet: ember_kit", "/#" (older inklecate: { "#": "pet: ember_kit" }). */
import { region } from '../data/content';

type Ink = { root: unknown[] };
const named = (ink: Ink) => (ink.root[ink.root.length - 1] ?? {}) as Record<string, unknown>;
const cache = new WeakMap<object, Map<string, Set<string>>>();

/** one tag as story.ts parses it: "pet: ember_kit" → pet + ember_kit */
export function tagKey(raw: string): string {
  const m = raw.trim().match(/^(\w+)\s*:?\s*(.*)$/);
  return m ? `${m[1]}\u0000${m[2].trim()}` : `${raw.trim()}\u0000`;
}

/** the top-level knots of a region's story */
export function knotNames(regionId: string): string[] {
  return Object.keys(named(region(regionId).ink as Ink)).filter(k => k !== 'global decl');
}

/** every tag the knot can show (as tagKey), or null when the story has no such knot */
export function knotTags(regionId: string, knot: string): Set<string> | null {
  const ink = region(regionId).ink as Ink;
  let byKnot = cache.get(ink);
  if (!byKnot) cache.set(ink, byKnot = new Map());
  const hit = byKnot.get(knot);
  if (hit) return hit;
  const out = new Set<string>();
  if (!walkKnot(ink, knot, t => out.add(tagKey(t)))) return null;
  byKnot.set(knot, out);
  return out;
}

/** the tags that are a hands-on moment of the child's (story gold, GDD §10.2.1) */
export const MOMENT_TAGS = ['speak', 'tap', 'drag', 'timing', 'word'];

/** how many story-gold moments a knot can have at most: its choice options plus its hands-on tags (each counted where
    it is written, the knots it diverts to included), or null when the story has no such knot. A loose upper bound:
    story.moment takes moment numbers 0 … this − 1, each once. */
export function knotMoments(regionId: string, knot: string): number | null {
  let n = 0;
  const ok = walkKnot(region(regionId).ink as Ink, knot, t => { if (MOMENT_TAGS.includes(tagKey(t).split('\u0000')[0])) n++; }, () => n++);
  return ok ? n : null;
}

/** walk a knot and the knots it diverts or tunnels to: every tag's text, every choice point; false when no such knot */
function walkKnot(ink: Ink, knot: string, onTag: (raw: string) => void, onChoice?: () => void): boolean {
  const knots = named(ink);
  if (!Array.isArray(knots[knot])) return false;
  const seen = new Set<string>([knot]), todo = [knot];
  const divert = (target: unknown) => {
    if (typeof target !== 'string') return;
    const top = target.split('.')[0];
    if (Array.isArray(knots[top]) && !seen.has(top)) { seen.add(top); todo.push(top); }
  };
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      let tag: string | null = null;
      for (const x of node) {
        if (x === '#') { tag = ''; continue; }
        if (x === '/#') { if (tag !== null) onTag(tag); tag = null; continue; }
        if (tag !== null && typeof x === 'string' && x.startsWith('^')) { tag += x.slice(1); continue; }
        walk(x);
      }
      return;
    }
    if (!node || typeof node !== 'object') return;
    const o = node as Record<string, unknown>;
    if (typeof o['#'] === 'string') onTag(o['#']);
    if (typeof o['*'] === 'string') onChoice?.();
    if (!o.var) { divert(o['->']); divert(o['->t->']); divert(o['f()']); }
    for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && k !== '#f' && k !== '#n') walk(v);
  };
  while (todo.length) walk(knots[todo.pop()!]);
  return true;
}
