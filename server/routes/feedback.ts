/* POST /api/feedback (GDD §12.3.4 意见反馈): a logged-in player sends a bug report or an idea, text plus up to three
   pictures. Every field is checked by server/feedback.ts; the body is size-capped before it is parsed; a player may
   send a few a day with a gap between them, and the whole server takes a capped number a day so the disk cannot be
   filled. Refusals are 422 with a code and a child-friendly detail (the client shows the detail). */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { fail, json, readBody } from '../http';
import type { Store, FeedbackImageRow } from '../store/types';
import type { AuthenticatedUser } from './auth';
import { FEEDBACK, FeedbackError, cleanFeedbackText, cleanImage, cleanLabel, decodeBase64Image } from '../feedback';

/** rate limits (ServerConfig can change them; tests use small numbers) */
export interface FeedbackLimits { perDay: number; gapMs: number; serverPerDay: number }
export const FEEDBACK_LIMITS: FeedbackLimits = { perDay: 5, gapMs: 60_000, serverPerDay: 2000 };

export interface FeedbackDeps { store: Store; clock: () => number; limits?: Partial<FeedbackLimits> }

const DAY = 86_400_000;

function refuse(res: ServerResponse, code: string, detail: string, extra: Record<string, unknown> = {}) {
  fail(res, 422, code, detail, { detail, ...extra });
}

export async function handleFeedback(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: FeedbackDeps): Promise<boolean> {
  if (path !== '/api/feedback') return false;
  if (req.method !== 'POST') { fail(res, 405, 'method_not_allowed'); return true; }
  const { store, clock } = deps;
  const lim = { ...FEEDBACK_LIMITS, ...deps.limits };
  const now = clock(), me = user.userId;

  // limits first, before the (large) body is read
  const last = store.lastFeedbackAt(me);
  if (last !== null && now - last < lim.gapMs) { refuse(res, 'too_fast', '刚刚发过啦，等一分钟再发', { retryAfterMs: lim.gapMs - (now - last) }); return true; }
  if (store.countFeedbackSince(me, now - DAY) >= lim.perDay) { refuse(res, 'too_many', '今天已经发了很多条，明天再来吧'); return true; }
  if (store.countFeedbackSince(null, now - DAY) >= lim.serverPerDay) { refuse(res, 'server_busy', '反馈箱满了，明天再试试'); return true; }

  // a declared size over the cap is answered at once with a clean 413; the body is drained and dropped (not parsed) so
  // the client can read the answer, and the connection is cut if it keeps sending far past the cap
  if (Number(req.headers['content-length']) > FEEDBACK.bodyMax) {
    let seen = 0;
    req.on('data', (c: Buffer) => { seen += c.length; if (seen > 2 * FEEDBACK.bodyMax) req.destroy(); });
    req.resume();
    fail(res, 413, 'too_large', '图片太大了'); return true;
  }
  const body = await readBody(req, FEEDBACK.bodyMax);
  if (!body || typeof body !== 'object' || Array.isArray(body)) { refuse(res, 'bad_args', '内容不对'); return true; }
  try {
    const kind = body.kind === 'bug' || body.kind === 'idea' ? body.kind : null;
    if (!kind) throw new FeedbackError('bad_args', '请选择「报告问题」或「提建议」');
    const text = cleanFeedbackText(body.text);
    const raw = body.images ?? [];
    if (!Array.isArray(raw)) throw new FeedbackError('bad_image', '图片坏了');
    if (raw.length > FEEDBACK.maxImages) throw new FeedbackError('too_many_images', `最多 ${FEEDBACK.maxImages} 张图片`);
    const images: FeedbackImageRow[] = raw.map(r => cleanImage(decodeBase64Image(r)));
    const ctx = body.context && typeof body.context === 'object' ? body.context : {};
    const context = {
      scene: cleanLabel(ctx.scene, 32),
      device: cleanLabel(ctx.device, 160),
      client: Number(req.headers['x-client-version']) || 0,
    };
    const id = `fb_${randomUUID().replace(/-/g, '')}`;
    store.addFeedback({ id, userId: me, kind, text, context, at: now }, images);
    json(res, 200, { ok: true, id });
  } catch (e) {
    if (e instanceof FeedbackError) { refuse(res, e.code, e.detail); return true; }
    throw e;
  }
  return true;
}
