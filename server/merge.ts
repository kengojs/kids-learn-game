import { G, cfg } from '../src/core/data/content';
import type { SaveData } from '../src/core/progress/save';
import { usableClass } from '../src/core/progress/classes';

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const primitive = (v: unknown): v is string | number | boolean =>
  (typeof v === 'string' && v.length <= 200) || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean';

/** PUT /api/save from phase 2 on (online-server-spec §2.4): only these fields of the device's copy are taken, each only
    when valid; everything else stays as the server has it. `dev` (DEV_CHEATS=1) also takes the debug clock. */
export function mergeClientSave(server: SaveData, client: unknown, opts: { dev?: boolean } = {}): SaveData {
  const out = structuredClone(server);
  if (!isObj(client)) return out;

  const cs = client.settings;
  if (isObj(cs)) {
    if (typeof cs.muted === 'boolean') out.settings.muted = cs.muted;
    if (typeof cs.storyZh === 'boolean') out.settings.storyZh = cs.storyZh;
    if (typeof cs.music === 'boolean') out.settings.music = cs.music;
    // the guides already shown (ui/guide.ts): short ids, kept small
    if (Array.isArray(cs.guides)) out.settings.guides = [...new Set(cs.guides.filter((g: unknown): g is string => typeof g === 'string' && g.length > 0 && g.length <= 40))].slice(0, 100);
    if (opts.dev && Number.isInteger(cs.clockOffsetDays) && Math.abs(cs.clockOffsetDays) <= 3650) out.settings.clockOffsetDays = cs.clockOffsetDays;
  }

  const lo = client.skills?.loadout;
  if (Array.isArray(lo)) {
    const max = Math.min(cfg().loadoutMax, out.skills.slots);
    const usable = (id: unknown): id is string =>
      typeof id === 'string' && Object.hasOwn(out.skills.owned, id) && !!G().common.skills[id] && usableClass(out, G().common.skills[id]);
    const keep = [...new Set(lo.filter(usable))].slice(0, max);
    if (keep.length) out.skills.loadout = keep;
  }

  if (typeof client.currentRegion === 'string') {
    const r = G().regions.find(x => x.id === client.currentRegion);
    if (r && (!r.unlockAfter || out.regions[r.unlockAfter]?.cleared)) out.currentRegion = r.id;
  }

  const cl = client.learn;
  if (isObj(cl)) {
    if (typeof cl.grade === 'string' && cl.grade.length <= 40) out.learn.grade = cl.grade;
    if (typeof cl.band === 'string' && G().knowledge.bands.some(b => b.id === cl.band)) out.learn.band = cl.band;
    if (typeof cl.placed === 'boolean') out.learn.placed = cl.placed;
  }

  if (isObj(client.regions)) {
    for (const [id, st] of Object.entries(client.regions)) {
      const r = G().regions.find(x => x.id === id), mine = out.regions[id];
      if (!r || !mine || !isObj(st) || !isObj(st.vars)) continue;
      const names = new Set(r.inkVars ?? []), vars: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(st.vars)) if (names.has(k) && primitive(v)) vars[k] = v;
      mine.vars = vars;
    }
  }

  if (typeof client.savedAt === 'number' && Number.isFinite(client.savedAt)) out.savedAt = client.savedAt;
  return out;
}
