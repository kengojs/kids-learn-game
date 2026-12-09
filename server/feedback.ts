/* Player feedback (GDD §12.3.4 意见反馈): checks for what a child sends with POST /api/feedback — a short text and up to
   three pictures. Nothing here trusts the client:
   - text: Unicode-normalised, control / zero-width / bidi-override characters removed, length-capped; stored as plain
     text through bound SQL parameters and never rendered as HTML (the export tool escapes it).
   - pictures: only PNG and JPEG, recognised by their bytes (the declared type and file name are ignored; SVG, GIF,
     WebP, HTML and anything else is refused). Each picture is taken apart and rebuilt from a whitelist of its parts:
     metadata (EXIF with GPS, comments, ICC, XMP …) and anything after the image's end is dropped, so a polyglot file or
     a hidden payload does not survive. Width and height are capped to stop decompression bombs.
   These functions are pure (no I/O) so the unit tests can feed them hostile input directly. */
import { crc32 } from 'node:zlib';
import { FEEDBACK_LIMITS } from '../src/core/api/api';

/** limits: the ones the client also keeps to (FEEDBACK_LIMITS: text length, pictures, bytes of one decoded picture)
    and the server's own */
export const FEEDBACK = {
  ...FEEDBACK_LIMITS,
  /** px on either side, and in all */
  imageMaxSide: 4096, imageMaxPixels: 12_000_000,
  /** the whole JSON body: three pictures in base64 plus the text */
  bodyMax: 3_600_000,
} as const;

export type FeedbackKind = 'bug' | 'idea';
export interface CleanImage { type: 'png' | 'jpeg'; width: number; height: number; bytes: Buffer }
export class FeedbackError extends Error { constructor(public code: string, public detail: string) { super(code); } }

// C0 controls except tab and newline, DEL, C1 controls, zero-width characters, bidi embeddings / overrides / isolates,
// the line / paragraph separators and the BOM
const STRIP = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g;

/** the text as it will be stored: NFC, no invisible or direction-changing characters, CRLF → LF, at most two blank
    lines in a row, trimmed. Throws FeedbackError when it is not a string or too short / too long (counted in characters,
    not UTF-16 units, so an emoji counts once). */
export function cleanFeedbackText(raw: unknown): string {
  if (typeof raw !== 'string') throw new FeedbackError('bad_text', '请写下你的意见');
  const t = raw.normalize('NFC').replace(/\r\n?/g, '\n').replace(STRIP, '').replace(/\t/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const n = [...t].length;
  if (n < FEEDBACK.textMin) throw new FeedbackError('bad_text', '再多写几个字吧');
  if (n > FEEDBACK.textMax) throw new FeedbackError('bad_text', `最多 ${FEEDBACK.textMax} 个字`);
  return t;
}

/** a short free label from the client (the scene name, the device): letters, digits and a few signs only, capped */
export function cleanLabel(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.normalize('NFC').replace(/[^\p{L}\p{N} ._:/()+,-]/gu, '').slice(0, max).trim();
}

const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
/** strict base64 (an optional `data:image/…;base64,` head is cut off and its type ignored) → bytes */
export function decodeBase64Image(raw: unknown): Buffer {
  if (typeof raw !== 'string') throw new FeedbackError('bad_image', '图片坏了');
  const body = raw.replace(/^data:image\/[a-z+.-]{1,20};base64,/i, '');
  // a base64 string is 4/3 of its bytes: refuse an oversized one before decoding it
  if (body.length > Math.ceil(FEEDBACK.imageMaxBytes / 3) * 4) throw new FeedbackError('image_too_large', '图片太大了');
  if (!body.length || body.length % 4 !== 0 || !B64.test(body)) throw new FeedbackError('bad_image', '图片坏了');
  return Buffer.from(body, 'base64');
}

/** check the picture's bytes and rebuild it from its safe parts; throws FeedbackError for anything else */
export function cleanImage(bytes: Buffer): CleanImage {
  if (bytes.length > FEEDBACK.imageMaxBytes) throw new FeedbackError('image_too_large', '图片太大了');
  const img = isPng(bytes) ? cleanPng(bytes) : isJpeg(bytes) ? cleanJpeg(bytes) : null;
  if (!img) throw new FeedbackError('bad_image_type', '只能上传照片或截图（PNG / JPG）');
  if (!img.width || !img.height || img.width > FEEDBACK.imageMaxSide || img.height > FEEDBACK.imageMaxSide || img.width * img.height > FEEDBACK.imageMaxPixels)
    throw new FeedbackError('bad_image', '图片尺寸不对');
  return img;
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isPng = (b: Buffer) => b.length > 8 && b.subarray(0, 8).equals(PNG_SIG);
const isJpeg = (b: Buffer) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
/** the PNG chunks a picture needs to be drawn; every other chunk (text, EXIF, ICC, private ones) is dropped */
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);

function bad(): never { throw new FeedbackError('bad_image', '图片坏了'); }

function cleanPng(b: Buffer): CleanImage {
  const parts: Buffer[] = [PNG_SIG];
  let p = 8, width = 0, height = 0, ended = false, idat = false;
  while (p + 12 <= b.length) {
    const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8);
    if (!/^[A-Za-z]{4}$/.test(type) || len > b.length - p - 12) bad();
    const chunk = b.subarray(p, p + 12 + len);
    if (crc32(b.subarray(p + 4, p + 8 + len)) >>> 0 !== b.readUInt32BE(p + 8 + len)) bad();
    if (p === 8) { // IHDR first, 13 bytes
      if (type !== 'IHDR' || len !== 13) bad();
      width = b.readUInt32BE(p + 8); height = b.readUInt32BE(p + 12);
    }
    if (type === 'IDAT') idat = true;
    if (PNG_KEEP.has(type)) parts.push(chunk);
    p += 12 + len;
    if (type === 'IEND') { ended = true; break; } // anything after the end is dropped
  }
  if (!ended || !idat) bad();
  return { type: 'png', width, height, bytes: Buffer.concat(parts) };
}

/** JPEG markers kept: SOF0–SOF15 (except DHT C4, JPG C8, DAC CC handled as tables), DHT, DAC, DQT, DRI, SOS + its scan
    data, EOI. Dropped: APP0–APP15 (JFIF, EXIF/GPS, XMP, ICC, Adobe …), COM, and anything after EOI. */
function cleanJpeg(b: Buffer): CleanImage {
  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  let p = 2, width = 0, height = 0, scans = 0;
  for (;;) {
    while (p < b.length && b[p] === 0xff && b[p + 1] === 0xff) p++; // fill bytes
    if (p + 2 > b.length || b[p] !== 0xff) bad();
    const m = b[p + 1];
    if (m === 0xd9) { parts.push(Buffer.from([0xff, 0xd9])); break; } // EOI: the rest of the file is dropped
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) bad(); // no second SOI, TEM or stray RST here
    if (p + 4 > b.length) bad();
    const len = b.readUInt16BE(p + 2);
    if (len < 2 || p + 2 + len > b.length) bad();
    const seg = b.subarray(p, p + 2 + len);
    const isSof = m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
    if (isSof) {
      if (len < 8) bad();
      height = b.readUInt16BE(p + 5); width = b.readUInt16BE(p + 7);
    }
    const keep = isSof || m === 0xc4 || m === 0xcc || m === 0xdb || m === 0xdd || m === 0xda;
    if (keep) parts.push(seg);
    p += 2 + len;
    if (m === 0xda) { // entropy-coded scan data runs to the next marker that is not a stuffed 00 or a restart
      if (!width) bad();
      const start = p;
      while (p + 1 < b.length) {
        if (b[p] === 0xff) {
          const n = b[p + 1];
          if (n === 0x00 || (n >= 0xd0 && n <= 0xd7)) { p += 2; continue; }
          if (n === 0xff) { p++; continue; }
          break;
        }
        p++;
      }
      if (p + 1 >= b.length) bad(); // the file ends inside the scan: no EOI
      parts.push(b.subarray(start, p));
      scans++;
    }
  }
  if (!scans) bad();
  return { type: 'jpeg', width, height, bytes: Buffer.concat(parts) };
}
