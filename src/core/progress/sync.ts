/* Keeps the save in localStorage at once and pushes it to the API a little later. On a 409 the newer
   copy wins (by savedAt); a lost race just retries against the server's timestamp. */
import { ConflictError, type Api } from '../api/api';
import { migrate, newSave, onCommit, setSave, type SaveData } from './save';
import type { KV } from '../api/mock';

const LOCAL = 'yuling:save';

export async function startSave(api: Api, kv: KV, opts: { debounceMs?: number } = {}): Promise<SaveData> {
  let local: SaveData | null = null;
  try { const s = kv.getItem(LOCAL); if (s) local = migrate(JSON.parse(s)); } catch (e) { console.warn('local save unreadable', e); }
  let base = 0;
  let chosen = local;
  try {
    const remote = await api.getSave();
    if (remote) {
      base = remote.updatedAt;
      const r = migrate(remote.data);
      if (!chosen || r.savedAt > chosen.savedAt) chosen = r;
    }
  } catch (e) { console.warn('save server unreachable, playing offline', e); }
  const data = chosen ?? newSave();
  setSave(data);

  let timer: ReturnType<typeof setTimeout> | null = null, pushing = false, again = false;
  const push = async () => {
    if (pushing) { again = true; return; }
    pushing = true;
    try {
      const snap = JSON.parse(JSON.stringify(data));
      try { base = (await api.putSave(base, snap)).updatedAt; }
      catch (e) {
        if (!(e instanceof ConflictError)) throw e;
        const server = migrate(e.server.data);
        base = e.server.updatedAt;
        if (server.savedAt <= data.savedAt) base = (await api.putSave(base, snap)).updatedAt;
        // else: another device wrote newer progress; it loads next launch (we keep playing on ours locally)
      }
    } catch (e) { console.warn('save push failed', e); }
    pushing = false;
    if (again) { again = false; void push(); }
  };
  onCommit(d => {
    try { kv.setItem(LOCAL, JSON.stringify(d)); } catch (e) { console.warn('local save failed', e); }
    if (timer) clearTimeout(timer);
    timer = setTimeout(push, opts.debounceMs ?? 1500);
  });
  return data;
}
