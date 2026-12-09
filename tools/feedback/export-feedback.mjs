// Read the players' feedback (GDD §12.3.4) out of the server database into a folder you open in a browser:
//   node tools/feedback/export-feedback.mjs [server/data/server.sqlite] [out-folder] [how-many]
// Writes <out>/index.html and the pictures as <out>/<feedback id>_<n>.<jpg|png>. Everything a player typed is HTML-escaped,
// and the page carries a Content-Security-Policy that allows no script at all and pictures only from its own folder, so
// a message written as HTML or script shows as plain text. File names come from the server's own ids (fb_<hex>), never
// from anything the player sent. The pictures were already checked and rebuilt on the way in (server/feedback.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** text → safe inside HTML element content and inside a double-quoted attribute */
export function escapeHtml(s) {
  return String(s).replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[c]);
}

const SAFE_ID = /^fb_[0-9a-f]{32}$/;

/** the report page for rows [{ id, userId, kind, text, context, at, images: [{ file, width, height }] }] */
export function renderReport(rows) {
  const items = rows.map(r => {
    const pics = r.images.map(im => `<a href="${escapeHtml(im.file)}"><img src="${escapeHtml(im.file)}" width="${Number(im.width) > 240 ? 240 : Number(im.width)}" alt="截图"></a>`).join('');
    const ctx = Object.entries(r.context ?? {}).map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`).join(' · ');
    return `<article><h2>${r.kind === 'bug' ? '🐞 问题' : '💡 建议'} <small>${escapeHtml(new Date(r.at).toLocaleString('zh-CN'))} · ${escapeHtml(r.userId)}</small></h2>
<pre>${escapeHtml(r.text)}</pre><p class="ctx">${ctx}</p><div>${pics}</div></article>`;
  }).join('\n');
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer"><title>玩家反馈</title>
<style>body{font:15px system-ui,sans-serif;max-width:900px;margin:24px auto;padding:0 12px}article{border:1px solid #ccc;border-radius:8px;padding:8px 14px;margin:12px 0}
pre{white-space:pre-wrap;word-break:break-word;font:inherit;background:#f6f6f6;padding:8px}small,.ctx{color:#777;font-size:12px}img{margin-right:8px;border:1px solid #ddd}</style>
</head><body><h1>玩家反馈（${rows.length} 条）</h1>
${items}
</body></html>`;
}

async function main() {
  const [db = 'server/data/server.sqlite', out = 'production/feedback-export', n = '200'] = process.argv.slice(2);
  const { DatabaseSync } = await import('node:sqlite');
  const d = new DatabaseSync(db, { readOnly: true });
  mkdirSync(out, { recursive: true });
  const rows = d.prepare('SELECT id,user_id,kind,text,context,at FROM feedback ORDER BY at DESC LIMIT ?').all(Number(n) || 200)
    .filter(r => SAFE_ID.test(r.id))
    .map(r => {
      const images = d.prepare('SELECT n,type,width,height,data FROM feedback_images WHERE feedback_id=? ORDER BY n').all(r.id).map(im => {
        const file = `${r.id}_${Number(im.n)}.${im.type === 'png' ? 'png' : 'jpg'}`;
        writeFileSync(join(out, file), Buffer.from(im.data));
        return { file, width: im.width, height: im.height };
      });
      let context = {};
      try { context = JSON.parse(r.context); } catch { /* keep empty */ }
      return { id: r.id, userId: r.user_id, kind: r.kind, text: r.text, context, at: r.at, images };
    });
  writeFileSync(join(out, 'index.html'), renderReport(rows));
  console.log(`${rows.length} feedback → ${join(out, 'index.html')}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
