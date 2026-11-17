/* Mock backend over a key-value store (localStorage in the browser, a Map in tests), with 100–300 ms
   latency, a real 409 on stale save writes, and a trial clock that expires. */
import { ConflictError, type Api, type LearnEvent, type SaveEnvelope, type SubscriptionInfo } from './api';
import { SAVE_VERSION } from '../progress/save';
import type { Manifest } from '../data/types';

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }
export function memoryKV(): KV { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; }

export interface MockOptions { kv: KV; now: () => number; latency?: [number, number]; trialDays: number; manifestUrl?: string; summary?: (days: number) => ReturnType<Api['getSummary']> }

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

  return {
    authDevice: deviceId => wait(() => {
      let u = read<{ userId: string; token: string }>('auth');
      if (!u) { u = { userId: 'u_' + deviceId.slice(0, 8), token: 'mock-' + Math.random().toString(36).slice(2) }; write('auth', u); }
      return u;
    }),
    getSubscription: () => wait(sub),
    purchase: (plan, days) => wait(() => {
      const s = sub(), from = Math.max(o.now(), s.expiresAt ?? 0);
      const next: SubscriptionInfo = { status: 'active', trialEndsAt: s.trialEndsAt, expiresAt: from + days * DAY, plan };
      write('subscription', next);
      return next;
    }),
    getSave: () => wait(() => read<SaveEnvelope>('save')),
    putSave: (base, data) => wait(() => {
      const cur = read<SaveEnvelope>('save');
      if (cur && cur.updatedAt !== base) throw new ConflictError(cur);
      const updatedAt = Math.max(o.now(), (cur?.updatedAt ?? 0) + 1);
      write('save', { version: SAVE_VERSION, updatedAt, data });
      return { updatedAt };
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
