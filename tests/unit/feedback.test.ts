/* 意见反馈 (GDD §12.3.4): the server's checks on what a child sends (server/feedback.ts), the route with its limits
   (server/routes/feedback.ts) and the admin export page (tools/feedback/export-feedback.mjs). Hostile input on purpose:
   control and bidi characters, SQL and HTML in the text, pictures with metadata, trailing payloads, wrong types. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import { deflateSync, crc32 } from 'node:zlib';
import { loadTestContent } from './helpers';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { FEEDBACK, FeedbackError, cleanFeedbackText, cleanImage, cleanLabel, decodeBase64Image } from '../../server/feedback';
import { feedbackProblem, base64Bytes } from '../../src/core/feedback';
// @ts-expect-error plain JS tool without types
import { escapeHtml, renderReport } from '../../tools/feedback/export-feedback.mjs';

beforeAll(loadTestContent);

/* ---- picture fixtures ---- */
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}
/** a real w x h RGB PNG, plus a tEXt chunk and whatever `tail` is glued after IEND */
function png(w = 4, h = 3, tail = Buffer.alloc(0)) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h, 0x7f); for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
    chunk('tEXt', Buffer.from('Comment\0<script>alert(1)</script>', 'latin1')), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)), tail]);
}
const seg = (m: number, data: Buffer) => { const h = Buffer.from([0xff, m, 0, 0]); h.writeUInt16BE(data.length + 2, 2); return Buffer.concat([h, data]); };
/** a JPEG's structure: EXIF with a GPS tag and a comment (to be dropped), tables, frame w x h, a scan with stuffed
    bytes and a restart marker, EOI, then `tail` */
function jpeg(w = 640, h = 480, tail = Buffer.alloc(0), eoi = true) {
  const sof = Buffer.from([8, 0, 0, 0, 0, 1, 1, 0x11, 0]); sof.writeUInt16BE(h, 1); sof.writeUInt16BE(w, 3);
  return Buffer.concat([Buffer.from([0xff, 0xd8]),
    seg(0xe1, Buffer.from('Exif\0\0GPSLatitude 31.2304 N', 'latin1')),
    seg(0xfe, Buffer.from('<?php system($_GET[1]); ?>', 'latin1')),
    seg(0xdb, Buffer.alloc(65, 1)), seg(0xc0, sof), seg(0xc4, Buffer.alloc(20, 0)),
    seg(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])), Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]),
    eoi ? Buffer.from([0xff, 0xd9]) : Buffer.alloc(0), tail]);
}
const b64 = (b: Buffer, head = 'data:image/png;base64,') => head + b.toString('base64');
function code(f: () => unknown) { try { f(); } catch (e) { return e instanceof FeedbackError ? e.code : String(e); } return 'ok'; }

describe('feedback text (server/feedback.ts cleanFeedbackText)', () => {
  it('drops control, zero-width and bidi-override characters and keeps Chinese and emoji', () => {
    // arrange: a right-to-left override that would make "gpj.exe" read as "exe.jpg", a NUL, a zero-width space, a bell
    const raw = '  打怪时卡住了🐞‮gpj.exe\u0000​\u0007\r\n\r\n\r\n\r\n第二行\t完  ';
    // act
    const t = cleanFeedbackText(raw);
    // assert
    expect(t).toBe('打怪时卡住了🐞gpj.exe\n\n第二行 完');
  });

  it('refuses a non-string, an empty or one-character text and one over the limit, counting an emoji once', () => {
    expect(code(() => cleanFeedbackText({ $ne: '' }))).toBe('bad_text');
    expect(code(() => cleanFeedbackText(' ​‮ '))).toBe('bad_text');
    expect(code(() => cleanFeedbackText('a'))).toBe('bad_text');
    expect(code(() => cleanFeedbackText('🐞'.repeat(FEEDBACK.textMax)))).toBe('ok');
    expect(code(() => cleanFeedbackText('好'.repeat(FEEDBACK.textMax + 1)))).toBe('bad_text');
  });

  it('keeps only letters, digits and plain signs in a label, capped', () => {
    expect(cleanLabel('Hub<img src=x onerror=alert(1)>', 32)).toBe('Hubimg srcx onerroralert(1)');
    expect(cleanLabel(42, 10)).toBe('');
    expect(cleanLabel('x'.repeat(50), 8)).toHaveLength(8);
  });
});

describe('feedback pictures (server/feedback.ts cleanImage)', () => {
  it('rebuilds a PNG without its text chunk and without anything after its end', () => {
    // arrange
    const src = png(4, 3, Buffer.from('<html><script>alert(1)</script></html>'));
    // act
    const img = cleanImage(src);
    // assert
    expect(img).toMatchObject({ type: 'png', width: 4, height: 3 });
    expect(img.bytes.includes(Buffer.from('tEXt'))).toBe(false);
    expect(img.bytes.includes(Buffer.from('<script>'))).toBe(false);
    expect(img.bytes.subarray(-8, -4).toString('latin1')).toBe('IEND');
  });

  it('rebuilds a JPEG without EXIF / GPS, comments or a payload after EOI, keeping its scan', () => {
    // act
    const img = cleanImage(jpeg(640, 480, Buffer.from('<?php echo 1; ?>')));
    // assert
    expect(img).toMatchObject({ type: 'jpeg', width: 640, height: 480 });
    const s = img.bytes.toString('latin1');
    expect(s).not.toContain('GPS');
    expect(s).not.toContain('php');
    expect(img.bytes.includes(Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]))).toBe(true);
    expect([...img.bytes.subarray(-2)]).toEqual([0xff, 0xd9]);
  });

  it('refuses SVG, HTML, GIF and WebP whatever they are called, and a PNG with a broken checksum', () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
    const gif = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1');
    const webp = Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'latin1');
    const broken = png(); broken[broken.length - 20] ^= 0xff; // a byte inside IDAT: CRC no longer matches
    expect(code(() => cleanImage(svg))).toBe('bad_image_type');
    expect(code(() => cleanImage(gif))).toBe('bad_image_type');
    expect(code(() => cleanImage(webp))).toBe('bad_image_type');
    expect(code(() => cleanImage(Buffer.from('<html></html>')))).toBe('bad_image_type');
    expect(code(() => cleanImage(broken))).toBe('bad_image');
  });

  it('refuses a truncated JPEG and pictures too large in size or pixels (decompression bombs)', () => {
    expect(code(() => cleanImage(jpeg(640, 480, Buffer.alloc(0), false)))).toBe('bad_image');
    expect(code(() => cleanImage(jpeg(FEEDBACK.imageMaxSide + 1, 10)))).toBe('bad_image');
    expect(code(() => cleanImage(png(4000, 4000)))).toBe('bad_image'); // 16 M px > 12 M
    expect(code(() => cleanImage(Buffer.alloc(FEEDBACK.imageMaxBytes + 1)))).toBe('image_too_large');
  });

  it('decodes only strict base64 and refuses an oversized string before decoding it', () => {
    expect(decodeBase64Image(b64(png())).equals(png())).toBe(true);
    expect(code(() => decodeBase64Image('data:image/png;base64,ab$d'))).toBe('bad_image');
    expect(code(() => decodeBase64Image(['x']))).toBe('bad_image');
    expect(code(() => decodeBase64Image('A'.repeat(Math.ceil(FEEDBACK.imageMaxBytes / 3) * 4 + 4)))).toBe('image_too_large');
  });
});

describe('feedback window checks (src/core/feedback.ts)', () => {
  it('asks for some text, caps it and counts base64 bytes', () => {
    expect(feedbackProblem({ text: ' ', images: [] })).toMatch(/写几个字/);
    expect(feedbackProblem({ text: '按钮点不动', images: [] })).toBeNull();
    expect(feedbackProblem({ text: '按钮点不动', images: ['a', 'b', 'c', 'd'] })).toMatch(/最多 3 张/);
    expect(base64Bytes('data:image/jpeg;base64,' + Buffer.alloc(1000).toString('base64'))).toBe(1000);
  });
});

describe('POST /api/feedback (server/routes/feedback.ts)', () => {
  class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
  let store: MemoryStore, server: Server, base = '', now = 0;
  const H = { 'content-type': 'application/json', 'x-client-version': '7' };

  beforeEach(async () => {
    store = new MemoryStore(); now = 1_800_000_000_000;
    server = createServer(createApp({ store, clock: () => now, rng: () => 0.42, sms: { send: async () => {} },
      config: { devSmsCode: true, trialDays: 7, minClientVersion: 7, skipRankBackfill: true, feedbackLimits: { perDay: 3, gapMs: 60_000, serverPerDay: 5 } } }));
    await new Promise<void>(r => server.listen(0, '::1', r));
    const a = server.address(); if (!a || typeof a === 'string') throw new Error('no addr');
    base = `http://[::1]:${a.port}`;
  });
  afterEach(async () => { await new Promise<void>(r => server.close(() => r())); store.close?.(); });

  async function login(phone: string) {
    now += 61_000;
    const { devCode } = await (await fetch(base + '/api/auth/send-code', { method: 'POST', headers: H, body: JSON.stringify({ phone }) })).json() as { devCode: string };
    const s = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ phone, code: devCode }) })).json() as { token: string; userId: string };
    return s;
  }
  const send = (token: string | null, body: unknown) => fetch(base + '/api/feedback', {
    method: 'POST', headers: { ...H, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) });

  it('refuses anyone not logged in', async () => {
    const r = await send(null, { kind: 'bug', text: '你好呀', images: [] });
    expect(r.status).toBe(401);
    expect(store.countFeedbackSince(null, 0)).toBe(0);
  });

  it('stores the text as typed (SQL and HTML stay plain text) and the pictures rebuilt', async () => {
    // arrange
    const me = await login('13900000011');
    const text = "按钮没反应'); DROP TABLE feedback;-- <img src=x onerror=alert(1)>";
    // act
    const r = await send(me.token, { kind: 'bug', text, images: [b64(png()), b64(jpeg(), '')], context: { scene: 'Hub', device: 'Android 14' } });
    // assert
    expect(r.status).toBe(200);
    const [row] = store.listFeedback(10);
    expect(row).toMatchObject({ userId: me.userId, kind: 'bug', text, context: { scene: 'Hub', device: 'Android 14', client: 7 } });
    const pics = store.feedbackImages(row.id);
    expect(pics.map(p => p.type)).toEqual(['png', 'jpeg']);
    expect(pics[1].bytes.toString('latin1')).not.toContain('GPS');
  });

  it('refuses a wrong kind, too many pictures, a disguised file and a body over the cap, storing nothing', async () => {
    const me = await login('13900000012');
    const bad = async (body: unknown) => { const r = await send(me.token, body); return [r.status, ((await r.json()) as { error: string }).error]; };
    expect(await bad({ kind: 'admin', text: '你好呀', images: [] })).toEqual([422, 'bad_args']);
    expect(await bad({ kind: 'idea', text: '你好呀', images: [b64(png()), b64(png()), b64(png()), b64(png())] })).toEqual([422, 'too_many_images']);
    expect(await bad({ kind: 'idea', text: '你好呀', images: [b64(Buffer.from('<svg onload=alert(1)>'))] })).toEqual([422, 'bad_image_type']);
    expect(await bad({ kind: 'idea', text: '你好呀', images: 'x' })).toEqual([422, 'bad_image']);
    expect(await bad('[1,2]')).toEqual([422, 'bad_args']);
    expect(await bad({ kind: 'idea', text: 'x'.repeat(FEEDBACK.bodyMax) })).toEqual([413, 'too_large']);
    expect(store.countFeedbackSince(null, 0)).toBe(0);
  });

  it('allows one a minute and a few a day per player, and caps the whole server per day', async () => {
    // arrange
    const a = await login('13900000013'), b = await login('13900000014');
    const ok = { kind: 'idea', text: '想要更多宠物', images: [] };
    // act + assert: the gap
    expect((await send(a.token, ok)).status).toBe(200);
    const fast = await send(a.token, ok);
    expect([fast.status, ((await fast.json()) as { error: string }).error]).toEqual([422, 'too_fast']);
    // the day: 3 for a player
    now += 61_000; expect((await send(a.token, ok)).status).toBe(200);
    now += 61_000; expect((await send(a.token, ok)).status).toBe(200);
    now += 61_000; expect(((await (await send(a.token, ok)).json()) as { error: string }).error).toBe('too_many');
    // the server: 5 a day in all
    expect((await send(b.token, ok)).status).toBe(200);
    now += 61_000; expect((await send(b.token, ok)).status).toBe(200);
    now += 61_000; expect(((await (await send(b.token, ok)).json()) as { error: string }).error).toBe('server_busy');
    // a day later it opens again
    now += 86_400_000; expect((await send(a.token, ok)).status).toBe(200);
  });
});

describe('feedback export page (tools/feedback/export-feedback.mjs)', () => {
  it('escapes everything a player typed and allows no script', () => {
    // arrange
    const row = { id: 'fb_' + 'a'.repeat(32), userId: 'u_1', kind: 'bug', text: '</pre><script>alert(1)</script>"\'`', context: { scene: '<b>Hub</b>' }, at: 0,
      images: [{ file: 'fb_x_0.jpg', width: 800, height: 600 }] };
    // act
    const html: string = renderReport([row]);
    // assert
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;/pre&gt;&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39;&#96;');
    expect(html).toContain('&lt;b&gt;Hub&lt;/b&gt;');
    expect(html).toContain("default-src 'none'; img-src 'self'");
    expect(escapeHtml('a&b')).toBe('a&amp;b');
  });
});
