/* Server-authoritative save (online-server-spec §1.2 / §1.4).
   localStorage keeps only the token (and a renamed leftover `yuling:save:uploaded`); the live save is on the server.
   A save this build cannot read still blocks all writes (GDD §12.2 存档安全). */
import { ClientTooOldError, type Api } from '../api/api';
import { migrate, newSave, onCommit, setSave, SaveTooNewError, type SaveData } from './save';
import type { KV } from '../api/mock';
import { OnlineSession, applyServerSave, type OnlineSessionOpts } from './online';

const LOCAL = 'yuling:save';
/** where an unreadable local save is kept before anything can write over it */
export const BROKEN = 'yuling:save:broken';
/** old local save after it was uploaded to the account once */
export const UPLOADED = 'yuling:save:uploaded';

export interface StartSaveOpts {
  /** ask whether to bring a leftover local save onto this account; tests pass a fixed answer */
  offerLocal?: (local: SaveData) => Promise<boolean>;
  /** server account id (= social playerId) */
  userId?: string;
  pingMs?: number;
  retryMs?: number[];
  isOnline?: () => boolean;
  onBrowserOnline?: (fn: () => void) => () => void;
  onBrowserOffline?: (fn: () => void) => () => void;
  onConflict?: (server: SaveData) => void;
  setInterval?: typeof setInterval;
  clearInterval?: typeof clearInterval;
  setTimeout?: typeof setTimeout;
  clearTimeout?: typeof clearTimeout;
}

export interface StartSaveResult {
  data: SaveData;
  /** a save from a newer build was found — do not play */
  blocked: boolean;
  /** 426: this client is older than the server accepts */
  clientTooOld: boolean;
  minVersion?: number;
  session: OnlineSession | null;
}

/** load the server save (optionally offering a one-time local upload) and wire commit → immediate upload + ping. */
export async function startSave(api: Api, kv: KV, opts: StartSaveOpts = {}): Promise<StartSaveResult> {
  let blocked = false;
  let clientTooOld = false;
  let minVersion: number | undefined;

  // leftover local save from before the online switch (never written again after this)
  let local: SaveData | null = null;
  let localTooNew = false;
  const raw = kv.getItem(LOCAL);
  if (raw) {
    try { local = migrate(JSON.parse(raw)); }
    catch (e) {
      if (e instanceof SaveTooNewError) localTooNew = true;
      else {
        console.warn('local save unreadable, kept in ' + BROKEN, e);
        try { kv.setItem(BROKEN, raw); } catch { /* storage full */ }
      }
    }
  }

  let remote: Awaited<ReturnType<Api['getSave']>> = null;
  try {
    remote = await api.getSave();
  } catch (e) {
    if (e instanceof SaveTooNewError) blocked = true;
    else if (e instanceof ClientTooOldError) {
      clientTooOld = true;
      minVersion = e.minVersion;
    } else throw e;
  }

  let data: SaveData;
  let baseRev = 0;
  if (!remote && localTooNew) blocked = true;

  if (blocked || clientTooOld) {
    data = newSave();
    setSave(data);
    onCommit(() => {});
    return { data, blocked, clientTooOld, minVersion, session: null };
  }

  if (remote) {
    try {
      const applied = applyServerSave(remote);
      data = applied.data;
      baseRev = applied.rev;
    } catch (e) {
      if (e instanceof SaveTooNewError) {
        onCommit(() => {});
        return { data: newSave(), blocked: true, clientTooOld: false, session: null };
      }
      throw e;
    }
  } else if (local) {
    const take = opts.offerLocal ? await opts.offerLocal(local) : false;
    if (take) {
      data = local;
      setSave(data);
      try {
        const put = await api.putSave(0, JSON.parse(JSON.stringify(data)));
        baseRev = put.rev;
        try { kv.setItem(UPLOADED, raw!); kv.setItem(LOCAL, ''); } catch { /* storage full */ }
      } catch (e) {
        if (e instanceof ClientTooOldError) {
          onCommit(() => {});
          return { data, blocked: false, clientTooOld: true, minVersion: e.minVersion, session: null };
        }
        if (e instanceof SaveTooNewError) {
          onCommit(() => {});
          return { data, blocked: true, clientTooOld: false, session: null };
        }
        throw e;
      }
    } else {
      data = newSave();
      setSave(data);
      baseRev = 0;
    }
  } else {
    data = newSave();
    setSave(data);
    baseRev = 0;
  }

  const sessionOpts: OnlineSessionOpts = {
    api,
    baseRev,
    userId: opts.userId,
    pingMs: opts.pingMs,
    retryMs: opts.retryMs,
    isOnline: opts.isOnline,
    onBrowserOnline: opts.onBrowserOnline,
    onBrowserOffline: opts.onBrowserOffline,
    onConflict: opts.onConflict,
    setInterval: opts.setInterval,
    clearInterval: opts.clearInterval,
    setTimeout: opts.setTimeout,
    clearTimeout: opts.clearTimeout,
  };
  const session = new OnlineSession(sessionOpts);
  session.start();
  return { data, blocked: false, clientTooOld: false, session };
}
