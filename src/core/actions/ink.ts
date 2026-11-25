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
  const knots = named(ink);
  if (!Array.isArray(knots[knot])) return null;
  let byKnot = cache.get(ink);
  if (!byKnot) cache.set(ink, byKnot = new Map());
  const hit = byKnot.get(knot);
  if (hit) return hit;
  const out = new Set<string>(), seen = new Set<string>([knot]), todo = [knot];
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
        if (x === '/#') { if (tag !== null) out.add(tagKey(tag)); tag = null; continue; }
        if (tag !== null && typeof x === 'string' && x.startsWith('^')) { tag += x.slice(1); continue; }
        walk(x);
      }
      return;
    }
    if (!node || typeof node !== 'object') return;
    const o = node as Record<string, unknown>;
    if (typeof o['#'] === 'string') out.add(tagKey(o['#']));
    if (!o.var) { divert(o['->']); divert(o['->t->']); divert(o['f()']); }
    for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && k !== '#f' && k !== '#n') walk(v);
  };
  while (todo.length) walk(knots[todo.pop()!]);
  byKnot.set(knot, out);
  return out;
}
