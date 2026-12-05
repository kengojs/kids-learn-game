import type { IncomingMessage, ServerResponse } from 'node:http';

/** Send a JSON response with the requested HTTP status. */
export function json(res: ServerResponse, status: number, value: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(value));
}

/** the app's own origins inside the Android / iOS shell (Capacitor): always allowed to call the API */
export const APP_ORIGINS = ['https://localhost', 'capacitor://localhost', 'http://localhost'];

/** Cross-origin access for the packaged app (and any web origin listed in CORS_ORIGINS): echoes an allowed Origin
    with the headers and methods the client uses. Returns true when the request was a preflight and is answered.
    @example if (applyCors(req, res, ['https://game.example.com'])) return; */
export function applyCors(req: IncomingMessage, res: ServerResponse, extraOrigins: readonly string[] = []): boolean {
  const origin = String(req.headers.origin ?? '');
  const allowed = !!origin && (APP_ORIGINS.includes(origin) || extraOrigins.includes(origin));
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, x-client-version');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method !== 'OPTIONS') return false;
  res.statusCode = allowed ? 204 : 403;
  res.end();
  return true;
}

/** the caller's address for rate limits. Behind one reverse proxy (TRUST_PROXY=1) that is the last X-Forwarded-For
    entry (the one our proxy added; earlier ones can be forged by the client); otherwise the socket's own address. */
export function clientIp(req: IncomingMessage, trustProxy = false): string {
  if (trustProxy) {
    const hops = String(req.headers['x-forwarded-for'] ?? '').split(',').map(x => x.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }
  return req.socket.remoteAddress ?? 'unknown';
}

/** Send the common JSON error shape. */
export function fail(res: ServerResponse, status: number, error: string, message = error, extra: Record<string, unknown> = {}): void {
  json(res, status, { error, message, ...extra });
}

/** Read and parse a bounded JSON request body without corrupting split UTF-8 characters. */
export function readBody(req: IncomingMessage, maxBytes: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('too_large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(buffer);
    });
    req.on('end', () => {
      try {
        const source = Buffer.concat(chunks).toString('utf8');
        resolve(source ? JSON.parse(source) : {});
      } catch {
        reject(Object.assign(new Error('bad_json'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}
