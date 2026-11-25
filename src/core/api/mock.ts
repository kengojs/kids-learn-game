/* Mock backend over a key-value store (localStorage in the browser, a Map in tests), with 100–300 ms
   latency, a real 409 on stale save writes, and a trial clock that expires. */
import { AuthError, ConflictError, NameTakenError, SmsError, type Api, type LearnEvent, type SaveEnvelope, type Session, type SubscriptionInfo } from './api';
import { SAVE_VERSION } from '../progress/save';
import type { Manifest } from '../data/types';
import { nameKey } from '../progress/names';

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }
export function memoryKV(): KV { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; }

export interface MockOptions { kv: KV; now: () => number; latency?: [number, number]; trialDays: number; manifestUrl?: string; summary?: (days: number) => ReturnType<Api['getSummary']>;
  /** names other (pretend) players already have, so the "taken" path can be tried without a server */
  takenNames?: () => string[] }

export function createMockApi(o: MockOptions): Api {
  const [lo, hi] = o.latency ?? [100, 300];
  const wait = <T>(v: () => T) => new Promise<T>((res, rej) => setTimeout(() => { try { res(v()); } catch (e) { rej(e); } }, lo + Math.random() * (hi - lo)));
  const read = <T>(k: string): T | null => { const s = o.kv.getItem('api:' + k); return s ? JSON.parse(s) as T : null; };
  const write = (k: string, v: unknown) => o.kv.setItem('api:' + k, JSON.stringify(v));
  const DAY = 86400000;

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
      const s: Session = { userId: 'u_' + phone.slice(-8), token: 'mock-' + Math.random().toString(36).slice(2), phone: phone.slice(0, 3) + '****' + phone.slice(-4) };
      write('auth', s);
      return s;
    }),
    resume: () => wait(() => { const s = read<Session>('auth'); if (!s) throw new AuthError('invalid'); return s; }),
    logout: () => wait(() => { o.kv.setItem('api:auth', ''); return { ok: true as const }; }),
    ping: () => wait(() => { if (!read<Session>('auth')) throw new AuthError('invalid'); return { serverTime: o.now() }; }),
    getSubscription: () => wait(sub),
    purchase: (plan, days) => wait(() => {
      const s = sub(), from = Math.max(o.now(), s.expiresAt ?? 0);
      const next: SubscriptionInfo = { status: 'active', trialEndsAt: s.trialEndsAt, expiresAt: from + days * DAY, plan };
      write('subscription', next);
      return next;
    }),
    getSave: () => wait(() => read<SaveEnvelope>('save')),
    putSave: (baseRev, data) => wait(() => {
      const cur = read<SaveEnvelope>('save');
      if ((cur?.rev ?? 0) !== baseRev) throw new ConflictError(cur!);
      const rev = baseRev + 1, updatedAt = Math.max(o.now(), (cur?.updatedAt ?? 0) + 1);
      write('save', { version: SAVE_VERSION, rev, updatedAt, data });
      return { rev, updatedAt };
    }),
    getManifest: () => wait(() => ({ version: 'local', regions: [], knowledgeVersion: 'local' } as Manifest)),
    postLearnEvents: (events: LearnEvent[]) => wait(() => {
      const all = read<LearnEvent[]>('events') ?? [];
      write('events', [...all, ...events].slice(-5000));
      return { ok: true as const };
    }),
    getSummary: days => o.summary ? o.summary(days) : wait(() => {
      const since = o.now() - days * DAY, ev = (read<LearnEvent[]>('events') ?? []).filter(e => e.at >= since);
      return { minutes: Math.round(ev.reduce((s, e) => s + e.ms, 0) / 60000), mastered: { words: 0, sentences: 0, grammar: 0 }, accuracy: ev.length ? ev.filter(e => e.correct).length / ev.length : 0 };
    }),
  };
}
