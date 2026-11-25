/* Network status and save upload queue (online-server-spec §1.2 / §1.4). No Phaser dependency — the UI only subscribes. */
import {
  AuthError, ClientTooOldError, ConflictError, OfflineError,
  type Api, type SaveEnvelope,
} from '../api/api';
import { migrate, onCommit, setSave, SaveTooNewError, type SaveData } from './save';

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
}

type Listener = (s: OnlineState) => void;

export interface OnlineSessionOpts {
  api: Api;
  /** starting server revision (0 = no save yet) */
  baseRev: number;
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

  constructor(opts: OnlineSessionOpts) {
    this.opts = opts;
    this.api = opts.api;
    this.baseRev = opts.baseRev;
    // browsers throw "Illegal invocation" when the timer functions are called as methods of another object: bind them
    this.setIntervalFn = opts.setInterval ?? setInterval.bind(globalThis);
    this.clearIntervalFn = opts.clearInterval ?? clearInterval.bind(globalThis);
    this.setTimeoutFn = opts.setTimeout ?? setTimeout.bind(globalThis);
    this.clearTimeoutFn = opts.clearTimeout ?? clearTimeout.bind(globalThis);
  }

  getState(): OnlineState { return this.state; }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  /** wire commit() → immediate upload; start the 10 s ping */
  start(): void {
    onCommit(d => {
      if (this.stopped || this.state.kind === 'kicked' || this.state.kind === 'client_too_old' || this.state.kind === 'save_too_new') return;
      this.pending = d;
      void this.flush();
    });
    const pingMs = this.opts.pingMs ?? 10000;
    this.pingTimer = this.setIntervalFn(() => { void this.ping(); }, pingMs);
    this.unsubBrowser = this.opts.onBrowserOnline?.(() => {
      if (this.state.kind === 'offline') void this.tryReconnect();
    }) ?? null;
    this.unsubOffline = this.opts.onBrowserOffline?.(() => this.enterOffline()) ?? null;
  }

  /** stop ping and uploads (logout / kicked) */
  stop(): void {
    this.stopped = true;
    if (this.pingTimer) this.clearIntervalFn(this.pingTimer);
    this.pingTimer = null;
    if (this.retryTimer) this.clearTimeoutFn(this.retryTimer);
    this.retryTimer = null;
    this.unsubBrowser?.();
    this.unsubBrowser = null;
    this.unsubOffline?.();
    this.unsubOffline = null;
    onCommit(() => {});
  }

  /** wait until the current upload chain settles (tests) */
  async flush(): Promise<void> {
    if (this.stopped || this.state.kind === 'kicked' || this.state.kind === 'client_too_old' || this.state.kind === 'save_too_new') return;
    if (this.uploading) return;
    if (!this.pending) return;
    if (this.opts.isOnline && !this.opts.isOnline()) {
      this.enterOffline();
      return;
    }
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

  private async handleUploadError(e: unknown, snap: SaveData): Promise<void> {
    if (e instanceof ConflictError) {
      try {
        const server = migrate(e.server.data);
        this.baseRev = e.server.rev;
        setSave(server);
        this.pending = null;
        this.opts.onConflict?.(server);
      } catch (me) {
        if (me instanceof SaveTooNewError) this.blockSaveTooNew();
        else this.pending ??= snap;
      }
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
    this.emit({ kind, minVersion, authCode, uploading: this.uploading });
  }

  private emit(s: OnlineState): void {
    this.state = s;
    for (const fn of this.listeners) fn(s);
  }
}

/** apply a server envelope into live save memory; throws SaveTooNewError when too new */
export function applyServerSave(env: SaveEnvelope): { data: SaveData; rev: number } {
  const data = migrate(env.data);
  setSave(data);
  return { data, rev: env.rev };
}
