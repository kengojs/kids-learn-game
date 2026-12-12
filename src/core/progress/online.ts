/* Network status and save upload queue (online-server-spec §1.2 / §1.4 / §3). No Phaser dependency — the UI only subscribes. */
import {
  AuthError, ClientTooOldError, ConflictError, OfflineError,
  type ActResult, type Api, type PartyView, type SaveEnvelope, type ServerEvent,
} from '../api/api';
import { migrate, onCommit, replaceSave, setSave, SaveTooNewError, type SaveData } from './save';

/** retry waits after a disconnect, in ms (1, 2, 5, 10, then stay at 10) */
export const RETRY_MS = [1000, 2000, 5000, 10000];

export type OnlineKind = 'ready' | 'offline' | 'kicked' | 'client_too_old' | 'save_too_new';
export interface OnlineState {
  kind: OnlineKind;
  minVersion?: number;
  /** with kind 'kicked': why the session ended (kicked = logged in elsewhere; expired / invalid = log in again) */
  authCode?: AuthError['code'];
  /** true while a putSave is in flight */
  uploading: boolean;
  /** true while an action (POST /api/act) is in flight: the UI blocks clicks */
  acting?: boolean;
}

type Listener = (s: OnlineState) => void;
type EventListener = (e: ServerEvent) => void;

export interface OnlineSessionOpts {
  api: Api;
  /** starting server revision (0 = no save yet) */
  baseRev: number;
  /** server account id (= social playerId) */
  userId?: string;
  pingMs?: number;
  retryMs?: number[];
  /** browser online check; default true when no navigator */
  isOnline?: () => boolean;
  /** subscribe to browser "online" events; return unsubscribe */
  onBrowserOnline?: (fn: () => void) => () => void;
  /** subscribe to browser "offline" events (shows the overlay at once); return unsubscribe */
  onBrowserOffline?: (fn: () => void) => () => void;
  /** after a 409: server save was applied; UI should toast and return to the village */
  onConflict?: (server: SaveData) => void;
  /** party invite pushed while any scene is up */
  onInvite?: (e: Extract<ServerEvent, { type: 'invite' }>) => void;
  /** party view changed (null = left / dissolved) */
  onParty?: (party: PartyView | null) => void;
  /** battle push events for party mode */
  onPartyBattle?: (e: Extract<ServerEvent, { type: 'round' | 'submitted' | 'events' | 'end' }>) => void;
  /** setInterval / clearInterval so tests can drive time */
  setInterval?: typeof setInterval;
  clearInterval?: typeof clearInterval;
  setTimeout?: typeof setTimeout;
  clearTimeout?: typeof clearTimeout;
}

/** one logged-in play session: ping, immediate upload-on-commit, offline retry, kick / 426 stop */
export class OnlineSession {
  private state: OnlineState = { kind: 'ready', uploading: false };
  private listeners = new Set<Listener>();
  private baseRev: number;
  private pending: SaveData | null = null;
  private uploading = false;
  private upload: Promise<void> | null = null;
  private acting = false;
  private actions: Promise<unknown> = Promise.resolve();
  private stopped = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryStep = 0;
  private unsubBrowser: (() => void) | null = null;
  private unsubOffline: (() => void) | null = null;
  private readonly api: Api;
  private readonly opts: OnlineSessionOpts;
  private readonly setIntervalFn: typeof setInterval;
  private readonly clearIntervalFn: typeof clearInterval;
  private readonly setTimeoutFn: typeof setTimeout;
  private readonly clearTimeoutFn: typeof clearTimeout;
  private eventStream: { close(): void } | null = null;
  private eventRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private eventRetryStep = 0;
  private eventListeners = new Set<EventListener>();
  /** while in a party fight: skip putSave / act; only partyCommand goes out */
  private partyLocked = false;
  private party: PartyView | null = null;
  private userId: string;

  constructor(opts: OnlineSessionOpts) {
    this.opts = opts;
    this.api = opts.api;
    this.baseRev = opts.baseRev;
    this.userId = opts.userId ?? '';
    // browsers throw "Illegal invocation" when the timer functions are called as methods of another object: bind them
    this.setIntervalFn = opts.setInterval ?? setInterval.bind(globalThis);
    this.clearIntervalFn = opts.clearInterval ?? clearInterval.bind(globalThis);
    this.setTimeoutFn = opts.setTimeout ?? setTimeout.bind(globalThis);
    this.clearTimeoutFn = opts.clearTimeout ?? clearTimeout.bind(globalThis);
  }

  getState(): OnlineState { return this.state; }
  getParty(): PartyView | null { return this.party; }
  getBaseRev(): number { return this.baseRev; }
  getUserId(): string { return this.userId; }
  setUserId(id: string): void { this.userId = id; }

  /** party fight: block upload/act until unlock */
  setPartyLocked(locked: boolean): void { this.partyLocked = locked; }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  /** subscribe to every server push (tests / Social / Battle) */
  onEvent(fn: EventListener): () => void {
    this.eventListeners.add(fn);
    return () => this.eventListeners.delete(fn);
  }

  /** wire commit() → immediate upload; start the 10 s ping and the push stream */
  start(): void {
    onCommit(d => {
      if (this.stopped || this.state.kind === 'kicked' || this.state.kind === 'client_too_old' || this.state.kind === 'save_too_new') return;
      if (this.partyLocked) return; // party fight: server owns the save
      this.pending = d;
      void this.flush();
    });
    const pingMs = this.opts.pingMs ?? 10000;
    this.pingTimer = this.setIntervalFn(() => { void this.ping(); }, pingMs);
    this.unsubBrowser = this.opts.onBrowserOnline?.(() => {
      if (this.state.kind === 'offline') void this.tryReconnect();
    }) ?? null;
    this.unsubOffline = this.opts.onBrowserOffline?.(() => this.enterOffline()) ?? null;
    this.openEventStream();
  }

  /** stop ping and uploads (logout / kicked) */
  stop(): void {
    this.stopped = true;
    if (this.pingTimer) this.clearIntervalFn(this.pingTimer);
    this.pingTimer = null;
    if (this.retryTimer) this.clearTimeoutFn(this.retryTimer);
    this.retryTimer = null;
    if (this.eventRetryTimer) this.clearTimeoutFn(this.eventRetryTimer);
    this.eventRetryTimer = null;
    this.eventStream?.close();
    this.eventStream = null;
    this.unsubBrowser?.();
    this.unsubBrowser = null;
    this.unsubOffline?.();
    this.unsubOffline = null;
    onCommit(() => {});
  }

  /** apply a server-pushed save (party answer / settle) */
  applyPushSave(rev: number, save: unknown): void {
    try {
      replaceSave(migrate(save));
      this.baseRev = rev;
      this.pending = null;
    } catch (e) {
      if (e instanceof SaveTooNewError) this.blockSaveTooNew();
      else throw e;
    }
  }

  /** wait until the current upload chain settles (tests) */
  async flush(): Promise<void> {
    if (this.blocked() || this.partyLocked) return;
    // an action in flight owns baseRev; it flushes what piled up once it is back
    if (this.uploading || this.acting) return;
    if (!this.pending) return;
    if (this.opts.isOnline && !this.opts.isOnline()) {
      this.enterOffline();
      return;
    }
    this.upload = this.uploadOnce();
    await this.upload;
  }

  private async uploadOnce(): Promise<void> {
    this.uploading = true;
    this.emit({ ...this.state, uploading: true });
    const snap = JSON.parse(JSON.stringify(this.pending)) as SaveData;
    this.pending = null;
    try {
      const r = await this.api.putSave(this.baseRev, snap);
      this.baseRev = r.rev;
      if (this.state.kind === 'offline') this.setKind('ready');
      this.retryStep = 0;
    } catch (e) {
      await this.handleUploadError(e, snap);
    } finally {
      this.uploading = false;
      this.emit({ ...this.state, uploading: false });
      if (this.pending && !this.stopped && this.state.kind === 'ready') await this.flush();
      else if (this.pending && !this.stopped && this.state.kind === 'offline') this.scheduleRetry();
    }
  }

  /** Run one action on the server (online-server-spec §2.1). Actions and uploads share one queue: the saves waiting to
      go up go first, an upload commit()ed meanwhile waits for the action. On success the server's save replaces the live
      one in place. Nothing is ever sent twice: a 409 takes the server's save (as an upload's does), a dropped connection
      shows the offline overlay; either way the error is thrown so the screen can give its buttons back. */
  act<R = unknown>(name: string, args: unknown = {}): Promise<ActResult<R>> {
    const run = this.actions.then(() => this.actOnce<R>(name, args));
    this.actions = run.catch(() => {});
    return run;
  }

  private async actOnce<R>(name: string, args: unknown): Promise<ActResult<R>> {
    await this.drainUploads();
    if (this.state.kind === 'kicked') throw new AuthError(this.state.authCode ?? 'kicked');
    if (this.state.kind === 'client_too_old') throw new ClientTooOldError(this.state.minVersion ?? 0);
    if (this.state.kind === 'save_too_new') throw new SaveTooNewError(0);
    if (this.stopped) throw new AuthError('invalid');
    if (this.partyLocked) throw new OfflineError('party');
    if (this.state.kind === 'offline' || (this.opts.isOnline && !this.opts.isOnline())) {
      this.enterOffline();
      throw new OfflineError();
    }
    this.acting = true;
    this.emit({ ...this.state, acting: true });
    try {
      const r = await this.api.act(name, args, this.baseRev) as ActResult<R>;
      this.baseRev = r.rev;
      try { replaceSave(migrate(r.save)); }
      catch (e) {
        if (e instanceof SaveTooNewError) this.blockSaveTooNew();
        throw e;
      }
      this.retryStep = 0;
      return r;
    } catch (e) {
      this.handleActError(e);
      throw e;
    } finally {
      this.acting = false;
      this.emit({ ...this.state, acting: false });
      if (this.pending && !this.stopped && this.state.kind === 'ready') void this.flush();
    }
  }

  /** the uploads queued before an action go up first, so its baseRev is the server's */
  private async drainUploads(): Promise<void> {
    for (;;) {
      if (this.uploading && this.upload) { await this.upload; continue; }
      if (this.pending && this.state.kind === 'ready' && !this.stopped) { await this.flush(); if (this.pending) return; continue; }
      return;
    }
  }

  private handleActError(e: unknown): void {
    if (e instanceof ConflictError) { this.takeServer(e.server); return; }
    if (e instanceof AuthError) { this.pending = null; this.setKind('kicked', undefined, e.code); this.stop(); return; }
    if (e instanceof ClientTooOldError) { this.pending = null; this.setKind('client_too_old', e.minVersion); this.stop(); return; }
    if (e instanceof OfflineError || e instanceof TypeError) this.enterOffline();
    // ActionError (refused, 402 locked) and the rest: the save is as it was, nothing to do here
  }

  /** after a 409: the server's save becomes the live one (online-server-spec §1.2) */
  private takeServer(env: SaveEnvelope): boolean {
    try {
      const server = migrate(env.data);
      this.baseRev = env.rev;
      setSave(server);
      this.pending = null;
      this.opts.onConflict?.(server);
      return true;
    } catch (me) {
      if (me instanceof SaveTooNewError) this.blockSaveTooNew();
      return false;
    }
  }

  private blocked(): boolean {
    return this.stopped || this.state.kind === 'kicked' || this.state.kind === 'client_too_old' || this.state.kind === 'save_too_new';
  }

  private async handleUploadError(e: unknown, snap: SaveData): Promise<void> {
    if (e instanceof ConflictError) {
      if (!this.takeServer(e.server) && this.state.kind !== 'save_too_new') this.pending ??= snap;
      return;
    }
    if (e instanceof AuthError) {
      this.pending = null;
      this.setKind('kicked', undefined, e.code);
      this.stop();
      return;
    }
    if (e instanceof ClientTooOldError) {
      this.pending = null;
      this.setKind('client_too_old', e.minVersion);
      this.stop();
      return;
    }
    if (e instanceof OfflineError || e instanceof TypeError) {
      this.pending ??= snap;
      this.enterOffline();
      return;
    }
    // unknown: keep the snapshot and retry as offline
    this.pending ??= snap;
    this.enterOffline();
  }

  private async ping(): Promise<void> {
    if (this.stopped || this.state.kind === 'kicked') return;
    if (this.opts.isOnline && !this.opts.isOnline()) {
      this.enterOffline();
      return;
    }
    try {
      await this.api.ping();
      if (this.state.kind === 'offline') await this.tryReconnect();
    } catch (e) {
      if (e instanceof AuthError) {
        this.setKind('kicked', undefined, e.code);
        this.stop();
      } else if (e instanceof ClientTooOldError) {
        this.setKind('client_too_old', e.minVersion);
        this.stop();
      } else this.enterOffline();
    }
  }

  private enterOffline(): void {
    if (this.stopped || this.state.kind === 'kicked' || this.state.kind === 'client_too_old') return;
    if (this.state.kind !== 'offline') this.setKind('offline');
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (this.retryTimer || this.stopped) return;
    const schedule = this.opts.retryMs ?? RETRY_MS;
    const ms = schedule[Math.min(this.retryStep, schedule.length - 1)];
    this.retryStep++;
    this.retryTimer = this.setTimeoutFn(() => {
      this.retryTimer = null;
      void this.tryReconnect();
    }, ms);
  }

  private async tryReconnect(): Promise<void> {
    if (this.stopped || this.state.kind === 'kicked') return;
    if (this.opts.isOnline && !this.opts.isOnline()) {
      this.scheduleRetry();
      return;
    }
    try {
      await this.api.ping();
    } catch (e) {
      if (e instanceof AuthError) {
        this.setKind('kicked', undefined, e.code);
        this.stop();
        return;
      }
      if (e instanceof ClientTooOldError) {
        this.setKind('client_too_old', e.minVersion);
        this.stop();
        return;
      }
      this.scheduleRetry();
      return;
    }
    // connected: push any pending save, then clear the overlay
    if (this.pending) await this.flush();
    if (this.state.kind === 'offline' && !this.pending) this.setKind('ready');
    this.retryStep = 0;
  }

  private blockSaveTooNew(): void {
    this.setKind('save_too_new');
    this.stop();
  }

  private setKind(kind: OnlineKind, minVersion?: number, authCode?: AuthError['code']): void {
    this.emit({ kind, minVersion, authCode, uploading: this.uploading, acting: this.acting });
  }

  private emit(s: OnlineState): void {
    this.state = s;
    for (const fn of this.listeners) fn(s);
  }

  private openEventStream(): void {
    if (this.stopped || this.eventStream) return;
    this.eventStream = this.api.openEvents(
      e => this.handleServerEvent(e),
      why => {
        this.eventStream = null;
        if (this.stopped) return;
        if (why === 'kicked') {
          this.setKind('kicked', undefined, 'kicked');
          this.stop();
          return;
        }
        this.scheduleEventRetry();
      },
    );
  }

  private scheduleEventRetry(): void {
    if (this.eventRetryTimer || this.stopped) return;
    const schedule = this.opts.retryMs ?? RETRY_MS;
    const ms = schedule[Math.min(this.eventRetryStep, schedule.length - 1)];
    this.eventRetryStep++;
    this.eventRetryTimer = this.setTimeoutFn(() => {
      this.eventRetryTimer = null;
      this.openEventStream();
    }, ms);
  }

  /** handle one push; also used by tests */
  handleServerEvent(e: ServerEvent): void {
    this.eventRetryStep = 0;
    // the team is stored before the listeners run, so a listener reading getParty() sees the new one (2026-12-13: the
    // top team bar read the old value — after leaving and joining again it drew "no team" until a refresh)
    if (e.type === 'party') { this.party = e.party; this.syncPartyLock(e.party); }
    // one listener failing (say a scene that is already gone) must not keep the push from the others
    for (const fn of [...this.eventListeners]) {
      try { fn(e); } catch (err) { console.error('push listener failed', e.type, err); }
    }
    if (e.type === 'kicked') {
      this.setKind('kicked', undefined, 'kicked');
      this.stop();
      return;
    }
    if (e.type === 'save') {
      this.applyPushSave(e.rev, e.save);
      return;
    }
    if (e.type === 'end') {
      this.applyPushSave(e.mine.rev, e.mine.save);
      this.syncPartyLock(null);
      this.opts.onPartyBattle?.(e);
      return;
    }
    if (e.type === 'invite') {
      this.opts.onInvite?.(e);
      return;
    }
    if (e.type === 'party') {
      this.party = e.party;
      this.syncPartyLock(e.party);
      this.opts.onParty?.(e.party);
      return;
    }
    if (e.type === 'round' || e.type === 'submitted' || e.type === 'events') {
      // still in a fight while rounds / events flow
      if (this.party?.state === 'fighting') this.partyLocked = true;
      this.opts.onPartyBattle?.(e);
    }
  }

  /** lock follows "am I in a fighting party?"; unlock when party is null / not fighting */
  private syncPartyLock(party: PartyView | null): void {
    this.partyLocked = !!party && party.state === 'fighting';
  }
}

/** apply a server envelope into live save memory; throws SaveTooNewError when too new */
export function applyServerSave(env: SaveEnvelope): { data: SaveData; rev: number } {
  const data = migrate(env.data);
  setSave(data);
  return { data, rev: env.rev };
}
