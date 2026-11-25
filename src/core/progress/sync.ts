/* Keeps the save in localStorage at once and pushes it to the API a little later. On a 409 the newer
   copy wins (by savedAt); a lost race just retries against the server's timestamp.
   A save is never lost to a save this build cannot read (GDD §12.2 存档安全, 2026-11-25):
   - written by a NEWER build (its version is above SAVE_VERSION, e.g. an old app on a second device, or an older
     build hot-reloaded in development): the game is `blocked` and writes nothing, locally or to the server, until it
     is updated;
   - unreadable for any other reason (broken JSON): the raw text is first copied to `yuling:save:broken`. */
import { ConflictError, type Api } from '../api/api';
import { migrate, newSave, onCommit, setSave, SaveTooNewError, type SaveData } from './save';
import type { KV } from '../api/mock';

const LOCAL = 'yuling:save';
/** where an unreadable local save is kept before anything can write over it */
export const BROKEN = 'yuling:save:broken';

/** load the save (local and server, the newer wins) and wire every commit to localStorage and the API.
 *  blocked: a save from a newer build was found; the game must not run on it (nothing is ever written) */
export async function startSave(api: Api, kv: KV, opts: { debounceMs?: number } = {}): Promise<{ data: SaveData; blocked: boolean }> {
  let local: SaveData | null = null, blocked = false;
  const raw = kv.getItem(LOCAL);
  try { if (raw) local = migrate(JSON.parse(raw)); } catch (e) {
    if (e instanceof SaveTooNewError) blocked = true;
    else { console.warn('local save unreadable, kept in ' + BROKEN, e); try { kv.setItem(BROKEN, raw!); } catch { /* storage full */ } }
  }
  let base = 0;
  let chosen = local;
  try {
    const remote = await api.getSave();
    if (remote) {
      const r = migrate(remote.data); // first: the server's revision is taken only for a save this build can read
      base = remote.rev;
      if (!chosen || r.savedAt > chosen.savedAt) chosen = r;
    }
  } catch (e) {
    if (e instanceof SaveTooNewError) blocked = true;
    else console.warn('save server unreachable, playing offline', e);
  }
  const data = chosen ?? newSave();
  setSave(data);
  if (blocked) { onCommit(() => {}); return { data, blocked }; }

  let timer: ReturnType<typeof setTimeout> | null = null, pushing = false, again = false;
  const push = async () => {
    if (pushing) { again = true; return; }
    pushing = true;
    try {
      const snap = JSON.parse(JSON.stringify(data));
      try { base = (await api.putSave(base, snap)).rev; }
      catch (e) {
        if (!(e instanceof ConflictError)) throw e;
        const server = migrate(e.server.data);
        base = e.server.rev;
        if (server.savedAt <= data.savedAt) base = (await api.putSave(base, snap)).rev;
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
  return { data, blocked };
}
