/* Push stream hub (online-server-spec §3.4): one open SSE stream per player. */
import type { ServerResponse } from 'node:http';
import type { ServerEvent } from '../src/core/api/api';

export type StreamCloseWhy = 'replaced' | 'kicked' | 'closed' | 'error';

export interface StreamSink {
  /** write one SSE event; return false if the stream is already gone */
  write(event: ServerEvent): boolean;
  /** end the HTTP response */
  end(): void;
  /** optional: the underlying response (tests / SSE route) */
  res?: ServerResponse;
}

export interface HubListener {
  onOnline?(playerId: string): void;
  onOffline?(playerId: string): void;
}

/** Manage playerId → single live push stream. */
export class Hub {
  private streams = new Map<string, StreamSink>();
  private listeners: HubListener[] = [];

  on(listener: HubListener): () => void {
    this.listeners.push(listener);
    return () => { this.listeners = this.listeners.filter(l => l !== listener); };
  }

  online(playerId: string): boolean { return this.streams.has(playerId); }

  onlineIds(): string[] { return [...this.streams.keys()]; }

  /** attach a new stream; closes any previous one for this player */
  attach(playerId: string, sink: StreamSink): void {
    const prev = this.streams.get(playerId);
    if (prev) {
      try { prev.write({ type: 'kicked' }); } catch { /* ignore */ }
      try { prev.end(); } catch { /* ignore */ }
    }
    const was = this.streams.has(playerId);
    this.streams.set(playerId, sink);
    if (!was) for (const l of this.listeners) l.onOnline?.(playerId);
  }

  /** detach if this sink is still the current one; returns true when it was removed */
  detach(playerId: string, sink?: StreamSink): boolean {
    const cur = this.streams.get(playerId);
    if (!cur) return false;
    if (sink && cur !== sink) return false;
    this.streams.delete(playerId);
    try { cur.end(); } catch { /* ignore */ }
    for (const l of this.listeners) l.onOffline?.(playerId);
    return true;
  }

  /** push one event; returns false when the player has no stream */
  push(playerId: string, event: ServerEvent): boolean {
    const sink = this.streams.get(playerId);
    if (!sink) return false;
    try {
      if (!sink.write(event)) { this.detach(playerId, sink); return false; }
      return true;
    } catch {
      this.detach(playerId, sink);
      return false;
    }
  }

  /** tell the open stream this account was kicked elsewhere, then close it */
  kick(playerId: string): void {
    const sink = this.streams.get(playerId);
    if (!sink) return;
    try { sink.write({ type: 'kicked' }); } catch { /* ignore */ }
    this.streams.delete(playerId);
    try { sink.end(); } catch { /* ignore */ }
    for (const l of this.listeners) l.onOffline?.(playerId);
  }

  /** build an SSE sink over a ServerResponse (headers already writable) */
  static sseSink(res: ServerResponse): StreamSink {
    let open = true;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    // flush headers for clients that buffer
    if (typeof (res as any).flushHeaders === 'function') (res as any).flushHeaders();
    return {
      res,
      write(event: ServerEvent) {
        if (!open || res.writableEnded) return false;
        const type = event.type;
        const data = JSON.stringify(event);
        res.write(`event: ${type}\ndata: ${data}\n\n`);
        return true;
      },
      end() {
        if (!open) return;
        open = false;
        try { if (!res.writableEnded) res.end(); } catch { /* ignore */ }
      },
    };
  }
}
