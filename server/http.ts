import type { IncomingMessage, ServerResponse } from 'node:http';

/** Send a JSON response with the requested HTTP status. */
export function json(res: ServerResponse, status: number, value: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(value));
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
