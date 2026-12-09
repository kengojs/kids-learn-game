/* GET /api/events — SSE push stream (online-server-spec §3.4). */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Store } from '../store/types';
import { Hub } from '../hub';
import type { AuthenticatedUser } from './auth';
import type { PartyService } from '../party';
import type { PvpService } from '../pvp';

export interface EventsDeps {
  store: Store;
  hub: Hub;
  clock: () => number;
  party: PartyService;
  /** 实时 PK: a reconnect gets its fight's round again */
  pvp?: PvpService;
  /** ping comment interval ms (default 15s) */
  pingMs?: number;
}

export function handleEvents(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: EventsDeps): boolean {
  if (req.method !== 'GET' || path !== '/api/events') return false;
  const { hub, clock, party } = deps;
  const me = user.userId;
  const sink = Hub.sseSink(res);
  hub.attach(me, sink);
  sink.write({ type: 'hello', serverTime: clock() });
  // reconnect: re-send current party + in-progress round
  party.onReconnect(me);
  deps.pvp?.onReconnect(me);

  const pingMs = deps.pingMs ?? 15_000;
  const ping = setInterval(() => {
    if (res.writableEnded) { clearInterval(ping); return; }
    try { res.write(': ping\n\n'); } catch { clearInterval(ping); }
  }, pingMs);

  let closed = false;
  const drop = () => {
    if (closed) return;
    closed = true;
    clearInterval(ping);
    // only the stream that is still current counts as a drop — a replaced stream's close must not mark the new one offline
    if (hub.detach(me, sink)) party.onStreamDrop(me);
  };
  // only the response's close: an IncomingMessage emits 'close' as soon as a GET request has been read, not when the socket goes away
  res.on('close', drop);
  return true;
}
