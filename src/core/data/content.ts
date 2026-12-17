/* The loaded content, shared by the rule layer. Boot (or a test) calls setContent once. */
import type { Common, Knowledge, KnowledgeDef, RegionDef, MonsterDef, BattleDef } from './types';

export interface Content { common: Common; knowledge: Knowledge; regions: RegionDef[] }
let content: Content | null = null;
const byId = new Map<string, KnowledgeDef>();

export function setContent(c: Content) {
  content = c;
  byId.clear();
  [...c.knowledge.words, ...c.knowledge.sentences, ...c.knowledge.grammar].forEach(k => byId.set(k.id, k));
  c.regions.sort((a, b) => a.order - b.order);
  // region packs may bring their own equipment and items; they join the global tables
  for (const r of c.regions) { Object.assign(c.common.equipment, r.equipment ?? {}); Object.assign(c.common.items, r.items ?? {}); }
}
/** whether setContent has run (a save can be read before the content loads; see dropRetired in progress/save.ts) */
export const contentLoaded = () => !!content;
export function G(): Content {
  if (!content) throw new Error('content not loaded');
  return content;
}
export const cfg = () => G().common.config;
export const knowledgeItem = (id: string) => byId.get(id);
export const allKnowledge = (): KnowledgeDef[] => [...byId.values()];
/** a band's place in the 小学低 → 雅思 order (unknown = 0) */
export const bandIdx = (id: string | null | undefined) => Math.max(0, G().knowledge.bands.findIndex(b => b.id === id));
export const bandName = (id: string) => G().knowledge.bands.find(b => b.id === id)?.name ?? id;
export const region = (id: string) => G().regions.find(r => r.id === id)!;
export function findMonster(id: string): MonsterDef {
  for (const r of G().regions) if (r.monsters[id]) return r.monsters[id];
  throw new Error('unknown monster ' + id);
}
export function findBattle(id: string): { battle: BattleDef; region: RegionDef } {
  for (const r of G().regions) if (r.battles[id]) return { battle: r.battles[id], region: r };
  throw new Error('unknown battle ' + id);
}

/** browser loader: fetch the built JSON next to index.html */
export async function loadContent(base = 'content/'): Promise<Content> {
  const get = (f: string) => fetch(base + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
  const [common, knowledge, manifest] = await Promise.all([get('common.json'), get('knowledge.json'), get('manifest.json')]);
  const regions = await Promise.all((manifest.regions as { url: string }[]).map(r => get(r.url)));
  const c = { common, knowledge, regions };
  setContent(c);
  return c;
}
