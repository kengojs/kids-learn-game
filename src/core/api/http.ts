/* Real HTTP backend (online-server-spec §1.1 / §1.4). Maps status codes and network failures to the error classes in api.ts. */
import {
  ActionError, AuthError, ClientTooOldError, ConflictError, NameTakenError, OfflineError, SmsError,
  type ActResult, type Api, type LearnEvent, type SaveEnvelope, type Session, type SubscriptionInfo,
} from './api';
import type { Manifest } from '../data/types';

export interface HttpApiOptions {
  baseUrl: string;
  getToken: () => string | null;
  clientVersion: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

type ErrBody = { error?: string; message?: string; retryAfterMs?: number; minVersion?: number; minClientVersion?: number; server?: SaveEnvelope; taken?: string; code?: string; detail?: string };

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
    if (res.status === 409 && code === 'name_taken') throw new NameTakenError(err.taken ?? '');
    if (res.status === 409 && err.server) throw new ConflictError(err.server);
    if (res.status === 409) throw new ConflictError(err.server as SaveEnvelope);
    if (res.status === 402) throw new ActionError('locked');
    if (res.status === 422 && code === 'bad_action') throw new ActionError(err.code ?? 'refused', err.detail);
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
  };
}
