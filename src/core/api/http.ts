/* Real HTTP backend (online-server-spec §1.1 / §1.4 / §3). Maps status codes and network failures to the error classes in api.ts. */
import {
  ActionError, AuthError, ClientTooOldError, ConflictError, NameTakenError, OfflineError, PasswordError, SmsError,
  type ActResult, type Api, type FriendList, type LearnEvent, type PartyView, type RankBoard, type RankPage,
  type RankPeriod, type RankScope, type SaveEnvelope, type ServerEvent, type Session, type SubscriptionInfo,
  type PvpCard, type PvpInviteView, type PvpJudge, type PvpMatchView, type PvpQuestion, type PvpStatus,
} from './api';
import type { Manifest } from '../data/types';

export interface HttpApiOptions {
  baseUrl: string;
  getToken: () => string | null;
  clientVersion: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** push stream: no bytes (not even the server's 15 s `: ping`) for this long → treat it as dead and reconnect (default 45 s) */
  streamStaleMs?: number;
  /** timers for that watchdog (tests inject fakes) */
  setIntervalImpl?: typeof setInterval;
  clearIntervalImpl?: typeof clearInterval;
  nowImpl?: () => number;
}

type ErrBody = { error?: string; message?: string; retryAfterMs?: number; triesLeft?: number; minVersion?: number; minClientVersion?: number; server?: SaveEnvelope; taken?: string; code?: string; detail?: string };

/** parse SSE chunks into ServerEvents (exported for unit tests) */
export function parseSseChunk(buffer: string, onEvent: (e: ServerEvent) => void): string {
  const parts = buffer.split('\n\n');
  const rest = parts.pop() ?? '';
  for (const block of parts) {
    const lines = block.split('\n');
    let type = '';
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith(':')) continue; // comment / ping
      if (line.startsWith('event:')) type = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
    }
    if (!dataLines.length) continue;
    let data: ServerEvent;
    try { data = JSON.parse(dataLines.join('\n')) as ServerEvent; } catch { continue; /* skip malformed */ }
    // prefer payload.type; fall back to SSE event name
    if (!data.type && type) (data as { type: string }).type = type;
    // a handler error is not a malformed message: report it instead of swallowing it
    try { onEvent(data); } catch (err) { console.error('push handler failed', data.type, err); }
  }
  return rest;
}

export function createHttpApi(o: HttpApiOptions): Api {
  const fetchFn = o.fetchImpl ?? fetch.bind(globalThis);
  const timeout = o.timeoutMs ?? 12000;
  const root = o.baseUrl.replace(/\/$/, '');

  async function req<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-Version': String(o.clientVersion),
    };
    if (auth) {
      const token = o.getToken();
      if (token) headers.Authorization = 'Bearer ' + token;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    let res: Response;
    try {
      res = await fetchFn(root + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch (e) {
      clearTimeout(timer);
      throw new OfflineError(e instanceof Error ? e.message : 'offline');
    }
    clearTimeout(timer);

    if (res.status === 204) return null as T;

    let data: ErrBody | T | null = null;
    const text = await res.text();
    if (text) {
      try { data = JSON.parse(text) as ErrBody | T; }
      catch { /* non-JSON body */ }
    }

    if (res.ok) return data as T;

    const err = (data ?? {}) as ErrBody;
    const code = err.error ?? '';
    if (res.status === 426) throw new ClientTooOldError(err.minVersion ?? err.minClientVersion ?? o.clientVersion + 1);
    if (res.status === 401) {
      const a = code === 'kicked' || code === 'expired' || code === 'invalid' ? code : 'invalid';
      throw new AuthError(a);
    }
    if (code === 'no_password' || code === 'bad_password' || code === 'locked' && res.status === 429 || code === 'weak_password')
      throw new PasswordError(code as PasswordError['code'], err.retryAfterMs, err.triesLeft);
    if (res.status === 409 && code === 'name_taken') throw new NameTakenError(err.taken ?? '');
    if (res.status === 409 && err.server) throw new ConflictError(err.server);
    if (res.status === 402) throw new ActionError('locked');
    if (res.status === 422 && code === 'bad_action') throw new ActionError(err.code ?? 'refused', err.detail);
    // social / party refusals (online-server-spec §3.1)
    if (res.status === 403 || res.status === 404 || res.status === 422 || res.status === 409) {
      throw new ActionError(code || 'refused', err.detail ?? err.message);
    }
    if (res.status === 400 || res.status === 429) {
      const sms = code as SmsError['code'];
      if (sms === 'bad_phone' || sms === 'rate_limited' || sms === 'bad_code' || sms === 'expired_code' || sms === 'too_many_attempts')
        throw new SmsError(sms, err.retryAfterMs);
    }
    throw new Error(err.message || code || `HTTP ${res.status}`);
  }

  return {
    sendCode: phone => req('POST', '/auth/send-code', { phone }, false),
    login: (phone, code) => req<Session>('POST', '/auth/login', { phone, code }, false),
    passwordLogin: (phone, password) => req<Session>('POST', '/auth/password-login', { phone, password }, false),
    setPassword: password => req<{ ok: true }>('POST', '/auth/password', { password }),
    resume: () => req<Session>('POST', '/auth/resume'),
    logout: () => req<{ ok: true }>('POST', '/auth/logout'),
    ping: () => req<{ serverTime: number }>('GET', '/session/ping'),
    getSubscription: () => req<SubscriptionInfo>('GET', '/subscription'),
    purchase: (plan, days) => req<SubscriptionInfo>('POST', '/purchase', { plan, days }),
    getSave: () => req<SaveEnvelope | null>('GET', '/save'),
    putSave: (baseRev, data) => req<{ rev: number; updatedAt: number }>('PUT', '/save', { baseRev, data }),
    act: (name, args, baseRev) => req<ActResult>('POST', '/act', { name, args, baseRev }),
    getManifest: () => req<Manifest>('GET', '/content/manifest'),
    postLearnEvents: events => req<{ ok: true }>('POST', '/learn/events', events as LearnEvent[]),
    getSummary: days => req('GET', `/report/summary?days=${days}`),
    checkNames: names => req<Record<string, boolean>>('POST', '/names/check', { names }),
    claimName: (playerId, name) => req<{ ok: true }>('POST', '/names/claim', { playerId, name }),

    getFriends: () => req<FriendList>('GET', '/friends'),
    sendFeedback: f => req<{ ok: true; id: string }>('POST', '/feedback', f),
    requestFriend: name => req<{ ok: true }>('POST', '/friends/request', { name }),
    respondFriend: (playerId, accept) => req<{ ok: true }>('POST', '/friends/respond', { playerId, accept }),
    removeFriend: playerId => req<{ ok: true }>('DELETE', `/friends/${encodeURIComponent(playerId)}`),
    getRank: (board: RankBoard, period: RankPeriod, scope: RankScope) =>
      req<RankPage>('GET', `/rank?board=${board}&period=${period}&scope=${scope}`),
    createParty: (regionId, battleId) => req<PartyView>('POST', '/party', { regionId, battleId }),
    createDungeonParty: () => req<PartyView>('POST', '/party', { kind: 'dungeon' }),
    createBossParty: (battleId, tier) => req<PartyView>('POST', '/party', { kind: 'boss', battleId, tier }),
    createOpenParty: () => req<PartyView>('POST', '/party', { kind: 'open' }),
    setPartyTarget: (partyId, target) => req<PartyView>('POST', '/party/target', { partyId, target }),
    setPartyFloor: (partyId, floor) => req<PartyView>('POST', '/party/floor', { partyId, floor }),
    inviteToParty: (partyId, playerId) => req<{ ok: true }>('POST', '/party/invite', { partyId, playerId }),
    answerInvite: (inviteId, accept) => req<PartyView | null>('POST', '/party/invite/answer', { inviteId, accept }),
    leaveParty: partyId => req<{ ok: true }>('POST', '/party/leave', { partyId }),
    startParty: partyId => req<{ ok: true }>('POST', '/party/start', { partyId }),
    setReady: (partyId, ready) => req<{ ok: true }>('POST', '/party/ready', { partyId, ready }),
    partyCommand: (partyId, round, cmds, answer) =>
      req<{ ok: true }>('POST', '/party/command', { partyId, round, cmds, answer }),
    getParty: () => req<{ party: PartyView | null; round: Extract<ServerEvent, { type: 'round' }> | null }>('GET', '/party/current'),

    // 实时 PK 竞技场 (GDD §12.3.5)
    pvpStatus: () => req<PvpStatus>('GET', '/pvp/status'),
    pvpSetMode: mode => req<PvpStatus>('POST', '/pvp/mode', { mode }),
    pvpLobby: async () => (await req<{ players: PvpCard[] }>('GET', '/pvp/lobby')).players,
    pvpInvite: playerId => req<PvpInviteView>('POST', '/pvp/invite', { playerId }),
    pvpCancelInvite: () => req<{ ok: true }>('POST', '/pvp/invite/cancel', {}),
    pvpAnswerInvite: (inviteId, accept) => req<{ ok: true }>('POST', '/pvp/invite/answer', { inviteId, accept }),
    pvpQueue: join => req<PvpStatus>('POST', '/pvp/queue', { join }),
    pvpReady: matchId => req<{ ok: true }>('POST', '/pvp/ready', { matchId }),
    pvpQuestion: async (matchId, round) => (await req<{ question: PvpQuestion | null }>('POST', '/pvp/question', { matchId, round })).question,
    pvpCommand: (matchId, round, cmds, choice) => req<{ ok: true; judge: PvpJudge | null }>('POST', '/pvp/command', { matchId, round, cmds, choice }),
    pvpLeave: matchId => req<{ ok: true }>('POST', '/pvp/leave', { matchId }),
    pvpCurrent: () => req<{ match: PvpMatchView | null; round: Extract<ServerEvent, { type: 'pvpRound' }> | null }>('GET', '/pvp/current'),
    pvpBlock: (playerId, on) => req<PvpStatus>('POST', '/pvp/block', { playerId, on }),
    pvpReport: (playerId, reason) => req<{ ok: true }>('POST', '/pvp/report', { playerId, reason }),

    openEvents(onEvent, onClose) {
      const ctrl = new AbortController();
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        ctrl.abort();
      };
      void (async () => {
        const headers: Record<string, string> = { 'X-Client-Version': String(o.clientVersion), Accept: 'text/event-stream' };
        const token = o.getToken();
        if (token) headers.Authorization = 'Bearer ' + token;
        try {
          const res = await fetchFn(root + '/events', { method: 'GET', headers, signal: ctrl.signal });
          if (!res.ok) {
            if (res.status === 401) { onClose('kicked'); return; }
            onClose('error');
            return;
          }
          const reader = res.body?.getReader();
          if (!reader) { onClose('error'); return; }
          const dec = new TextDecoder();
          let buf = '';
          let why: 'closed' | 'kicked' | 'error' = 'closed';
          // watchdog: a stream that silently died (the server went away behind a proxy) never reports done
          const nowFn = o.nowImpl ?? Date.now;
          const staleMs = o.streamStaleMs ?? 45_000;
          let last = nowFn();
          const setI = o.setIntervalImpl ?? setInterval.bind(globalThis), clearI = o.clearIntervalImpl ?? clearInterval.bind(globalThis);
          const dog = setI(() => { if (nowFn() - last > staleMs) { why = 'error'; void reader.cancel().catch(() => {}); } }, Math.min(5000, staleMs));
          try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            last = nowFn();
            buf += dec.decode(value, { stream: true });
            buf = parseSseChunk(buf, e => {
              if (e.type === 'kicked') why = 'kicked';
              onEvent(e);
            });
          }
          } finally { clearI(dog); }
          if (!closed) onClose(why);
        } catch {
          if (!closed) onClose(ctrl.signal.aborted ? 'closed' : 'error');
        }
      })();
      return { close };
    },
  };
}
