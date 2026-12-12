/* Mock backend over a key-value store (localStorage in the browser, a Map in tests), with 100–300 ms
   latency, a real 409 on stale save writes, and a trial clock that expires. */
import {
  ActionError, AuthError, ConflictError, NameTakenError, PasswordError, SmsError,
  type Api, type FriendList, type LearnEvent, type PvpStatus, type RankPage, type SaveEnvelope, type Session, type SubscriptionInfo,
} from './api';
import { SAVE_VERSION, dayOf, migrate, newSave } from '../progress/save';
import type { Manifest } from '../data/types';
import { nameKey } from '../progress/names';
import { ActError, runAction, tidySave } from '../actions';
import { makeRng } from '../rng';
import { passwordProblem, PASSWORD_LOCK_MS, PASSWORD_MAX_FAILS } from './password';

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }
export function memoryKV(): KV { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; }

export interface MockOptions { kv: KV; now: () => number; latency?: [number, number]; trialDays: number; manifestUrl?: string; summary?: (days: number) => ReturnType<Api['getSummary']>;
  /** names other (pretend) players already have, so the "taken" path can be tried without a server */
  takenNames?: () => string[];
  /** when set, every authed call checks this token against the stored session (new login kicks the old one) */
  getToken?: () => string | null;
  /** act: the development server's cheats (debug.grant, the full refill); `now` already carries the debug clock */
  devCheats?: boolean;
}

export function createMockApi(o: MockOptions): Api {
  const [lo, hi] = o.latency ?? [100, 300];
  const wait = <T>(v: () => T) => new Promise<T>((res, rej) => setTimeout(() => { try { res(v()); } catch (e) { rej(e); } }, lo + Math.random() * (hi - lo)));
  const read = <T>(k: string): T | null => { const s = o.kv.getItem('api:' + k); return s ? JSON.parse(s) as T : null; };
  const write = (k: string, v: unknown) => o.kv.setItem('api:' + k, JSON.stringify(v));
  const DAY = 86400000;
  /** when getToken is set, missing / wrong token → AuthError (a new login kicks the old session) */
  const authed = <T>(v: () => T) => wait(() => {
    if (o.getToken) {
      const s = read<Session>('auth');
      if (!s) throw new AuthError('invalid');
      const t = o.getToken();
      if (!t) throw new AuthError('invalid');
      if (t !== s.token) throw new AuthError('kicked');
    }
    return v();
  });

  const passwords = () => read<Record<string, { pw: string; fails: number; lockedUntil: number }>>('passwords') ?? {};
  /** log `phone` in (either way): one session per store, so a new login replaces the old one */
  function startSession(phone: string): Session {
    const userId = 'u_' + phone.slice(-8);
    const s: Session = { userId, token: 'mock-' + Math.random().toString(36).slice(2), phone: phone.slice(0, 3) + '****' + phone.slice(-4), hasPassword: !!passwords()[userId] };
    write('auth', s);
    return s;
  }

  function sub(): SubscriptionInfo {
    let s = read<SubscriptionInfo>('subscription');
    if (!s) { s = { status: 'trial', trialEndsAt: o.now() + o.trialDays * DAY, expiresAt: null, plan: null }; write('subscription', s); }
    const t = o.now();
    const status = s.expiresAt && s.expiresAt > t ? 'active' : s.status === 'trial' && t < s.trialEndsAt ? 'trial' : 'expired';
    return { ...s, status };
  }

  /** the name registry: name key → player id. Stands in for the server's table; on one device it only knows this
     device's names plus o.takenNames, so real uniqueness waits for the real backend. */
  const owners = () => {
    const m = read<Record<string, string>>('names') ?? {};
    for (const n of o.takenNames?.() ?? []) m[nameKey(n)] ??= 'p_other';
    return m;
  };

  const offline = (msg: string) => { throw new ActionError('offline', msg); };

  return {
    checkNames: names => wait(() => { const m = owners(); return Object.fromEntries(names.map(n => [n, !m[nameKey(n)]])); }),
    claimName: (playerId, name) => wait(() => {
      const m = owners(), k = nameKey(name);
      if (m[k] && m[k] !== playerId) throw new NameTakenError(name);
      for (const key of Object.keys(m)) if (m[key] === playerId) delete m[key];
      m[k] = playerId;
      const own = read<Record<string, string>>('names') ?? {};
      for (const key of Object.keys(own)) if (own[key] === playerId) delete own[key];
      own[k] = playerId;
      write('names', own);
      return { ok: true as const };
    }),
    // login: any 11-digit mainland number; the code is always given back as devCode (no SMS); one session per store
    sendCode: phone => wait(() => {
      if (!/^1[3-9]\d{9}$/.test(phone)) throw new SmsError('bad_phone');
      const code = String(100000 + Math.floor(Math.random() * 900000));
      write('code', { phone, code });
      return { retryAfterMs: 60000, devCode: code };
    }),
    login: (phone, code) => wait(() => {
      const c = read<{ phone: string; code: string }>('code');
      if (!c || c.phone !== phone || c.code !== code) throw new SmsError('bad_code');
      return startSession(phone);
    }),
    // passwords (password.ts rules, same lock as the server); kept as typed in this dev-only store, by account id
    passwordLogin: (phone, password) => wait(() => {
      if (!/^1[3-9]\d{9}$/.test(phone)) throw new SmsError('bad_phone');
      const all = passwords(), id = 'u_' + phone.slice(-8), p = all[id];
      if (!p) throw new PasswordError('no_password');
      if (p.lockedUntil > o.now()) throw new PasswordError('locked', p.lockedUntil - o.now());
      if (p.pw !== password) {
        p.fails++;
        if (p.fails >= PASSWORD_MAX_FAILS) { p.fails = 0; p.lockedUntil = o.now() + PASSWORD_LOCK_MS; write('passwords', all); throw new PasswordError('locked', PASSWORD_LOCK_MS); }
        write('passwords', all);
        throw new PasswordError('bad_password', undefined, PASSWORD_MAX_FAILS - p.fails);
      }
      p.fails = 0; write('passwords', all);
      return startSession(phone);
    }),
    setPassword: password => authed(() => {
      const s = read<Session>('auth');
      if (!s) throw new AuthError('invalid');
      if (passwordProblem(password)) throw new PasswordError('weak_password');
      write('passwords', { ...passwords(), [s.userId]: { pw: password, fails: 0, lockedUntil: 0 } });
      write('auth', { ...s, hasPassword: true });
      return { ok: true as const };
    }),
    resume: () => wait(() => {
      const s = read<Session>('auth');
      if (!s) throw new AuthError('invalid');
      if (o.getToken) {
        const t = o.getToken();
        if (!t) throw new AuthError('invalid');
        if (t !== s.token) throw new AuthError('kicked');
      }
      return { ...s, hasPassword: !!passwords()[s.userId] };
    }),
    logout: () => authed(() => { o.kv.setItem('api:auth', ''); return { ok: true as const }; }),
    ping: () => authed(() => {
      if (!o.getToken && !read<Session>('auth')) throw new AuthError('invalid');
      return { serverTime: o.now() };
    }),
    getSubscription: () => authed(sub),
    purchase: (plan, days) => authed(() => {
      const s = sub(), from = Math.max(o.now(), s.expiresAt ?? 0);
      const next: SubscriptionInfo = { status: 'active', trialEndsAt: s.trialEndsAt, expiresAt: from + days * DAY, plan };
      write('subscription', next);
      return next;
    }),
    getSave: () => authed(() => read<SaveEnvelope>('save')),
    putSave: (baseRev, data) => authed(() => {
      const cur = read<SaveEnvelope>('save');
      if ((cur?.rev ?? 0) !== baseRev) throw new ConflictError(cur!);
      const rev = baseRev + 1, updatedAt = Math.max(o.now(), (cur?.updatedAt ?? 0) + 1);
      write('save', { version: SAVE_VERSION, rev, updatedAt, data });
      return { rev, updatedAt };
    }),
    // the same rule functions as POST /api/act, on this store's copy
    act: (name, args, baseRev) => authed(() => {
      const cur = read<SaveEnvelope>('save');
      if ((cur?.rev ?? 0) !== baseRev) throw new ConflictError(cur!);
      const subscription = sub();
      if (subscription.status === 'expired') throw new ActionError('locked');
      const now = o.now(), data = cur ? migrate(cur.data) : newSave(now);
      const ctx = { rng: makeRng(Math.floor(Math.random() * 2 ** 32)), now, day: dayOf(now), dev: !!o.devCheats, nameOwner: (k: string) => owners()[k] };
      tidySave(data, ctx);
      data.subscription = { status: subscription.status, trialEndsAt: subscription.trialEndsAt, expiresAt: subscription.expiresAt, plan: subscription.plan };
      let out;
      try { out = runAction(data, name, args, ctx); }
      catch (e) { throw e instanceof ActError ? new ActionError(e.code, e.detail) : e; }
      const rev = baseRev + 1, updatedAt = Math.max(now, (cur?.updatedAt ?? 0) + 1);
      write('save', { version: SAVE_VERSION, rev, updatedAt, data: out.save });
      // like the server: a learn.answer also logs the answer for the parent report
      if (name === 'learn.answer') {
        const a = args as Partial<LearnEvent>;
        write('events', [...(read<LearnEvent[]>('events') ?? []), { itemId: String(a.itemId), questionType: String(a.questionType), correct: a.correct === true, ms: Math.round(Number(a.ms) || 0), at: now }].slice(-5000));
      }
      return { rev, updatedAt, save: out.save, result: out.result };
    }),
    getManifest: () => authed(() => ({ version: 'local', regions: [], knowledgeVersion: 'local' } as Manifest)),
    postLearnEvents: (events: LearnEvent[]) => authed(() => {
      const all = read<LearnEvent[]>('events') ?? [];
      write('events', [...all, ...events].slice(-5000));
      return { ok: true as const };
    }),
    getSummary: days => o.summary ? o.summary(days) : authed(() => {
      const since = o.now() - days * DAY, ev = (read<LearnEvent[]>('events') ?? []).filter(e => e.at >= since);
      return { minutes: Math.round(ev.reduce((s, e) => s + e.ms, 0) / 60000), mastered: { words: 0, sentences: 0, grammar: 0 }, accuracy: ev.length ? ev.filter(e => e.correct).length / ev.length : 0 };
    }),
    // offline / mock: empty social lists; party refused (online-server-spec §3.5)
    getFriends: () => authed((): FriendList => ({ friends: [], incoming: [], outgoing: [] })),
    // the mock keeps nothing: a single-device game has nobody to read it, but the window still works for testing
    sendFeedback: f => authed(() => ({ ok: true as const, id: `fb_mock_${f.text.length}_${f.images.length}` })),
    requestFriend: () => authed(() => offline('单机模式不能加好友')),
    respondFriend: () => authed(() => offline('单机模式不能加好友')),
    removeFriend: () => authed(() => offline('单机模式不能加好友')),
    getRank: (board, period, scope) => authed((): RankPage => ({ board, period, scope, rows: [], me: null, ...(board === 'endless' ? { floors: [] } : {}) })),
    createParty: () => authed(() => offline('单机模式不能组队')),
    createDungeonParty: () => authed(() => offline('单机模式不能组队')),
    createBossParty: () => authed(() => offline('单机模式不能组队')),
    createOpenParty: () => authed(() => offline('单机模式不能组队')),
    setPartyTarget: () => authed(() => offline('单机模式不能组队')),
    setPartyFloor: () => authed(() => offline('单机模式不能组队')),
    inviteToParty: () => authed(() => offline('单机模式不能组队')),
    answerInvite: () => authed(() => offline('单机模式不能组队')),
    leaveParty: () => authed(() => offline('单机模式不能组队')),
    startParty: () => authed(() => offline('单机模式不能组队')),
    setReady: () => authed(() => offline('单机模式不能组队')),
    partyCommand: () => authed(() => offline('单机模式不能组队')),
    getParty: () => authed(() => ({ party: null, round: null })),
    // 实时 PK needs other players: the mock shows the arena with the switch off and refuses the rest
    pvpStatus: () => authed((): PvpStatus => ({ mode: 'off', autoOff: false, queued: false, queuedAt: 0, inviteOut: null, inviteIn: null, match: null, invitesLeft: 0, blocked: [] })),
    pvpSetMode: () => authed(() => offline('单机模式不能 PK')),
    pvpLobby: () => authed(() => []),
    pvpInvite: () => authed(() => offline('单机模式不能 PK')),
    pvpCancelInvite: () => authed(() => ({ ok: true as const })),
    pvpAnswerInvite: () => authed(() => offline('单机模式不能 PK')),
    pvpQueue: () => authed(() => offline('单机模式不能 PK')),
    pvpReady: () => authed(() => offline('单机模式不能 PK')),
    pvpQuestion: () => authed(() => offline('单机模式不能 PK')),
    pvpCommand: () => authed(() => offline('单机模式不能 PK')),
    pvpLeave: () => authed(() => ({ ok: true as const })),
    pvpCurrent: () => authed(() => ({ match: null, round: null })),
    pvpBlock: () => authed(() => offline('单机模式不能 PK')),
    pvpReport: () => authed(() => offline('单机模式不能 PK')),
    openEvents: (onEvent, onClose) => {
      let closed = false;
      Promise.resolve().then(() => {
        if (closed) return;
        onEvent({ type: 'hello', serverTime: o.now() });
      });
      return {
        close: () => {
          if (closed) return;
          closed = true;
          onClose('closed');
        },
      };
    },
  };
}
