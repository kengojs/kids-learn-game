/* Converts Spine 3.5–3.8 JSON skeletons to the 4.x JSON format the 4.3 runtime reads, and copies each
   skeleton's atlas and texture pages next to it.

     node tools/content/spine3to4.mjs <sourceDir> <outDir> <folder>[=<id>] ...
       folder = a skeleton folder in sourceDir holding <base>.json / <base>.atlas / pages (<base> = folder minus _N)
       id     = output folder / file name (default: the folder name)
     node tools/content/spine3to4.mjs <sourceDir> <outDir> --variant a   (every <family>a folder, e.g. for a preview)

   What changes between 3.x and 4.x JSON (only what these skeletons use; anything else is reported):
   - skins object → array of { name, attachments }; root "ik" → "constraints" with type "ik" (in "order")
   - bone "transform" → "inherit"
   - rotate keys "angle" → "value", and unwrapped: 3.x always turned the short way between keys, 4.x does not
   - slot "color" timeline → "rgba"; animation "deform" → "attachments" → { deform }
   - Bézier curves: 3.x [cx1, cy1, cx2, cy2] in 0..1 per segment → 4.x absolute (time, value) control
     points, one set of four per animated value. "stepped" stays. */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const issues = [];
const curve4 = (c, t1, t2, pairs) => {
  if (c === undefined || c === 'linear') return undefined;
  if (c === 'stepped') return 'stepped';
  let a, b, cc, d;
  if (Array.isArray(c)) [a, b, cc, d] = c;
  else if (typeof c === 'number') { a = c; b = 0; cc = 1; d = 1; } // 3.8 split form handled by caller
  else return undefined;
  const dt = t2 - t1, out = [];
  for (const [v1, v2] of pairs) out.push(t1 + a * dt, v1 + b * (v2 - v1), t1 + cc * dt, v1 + d * (v2 - v1));
  return out;
};
const T = k => k.time ?? 0;
const split38 = k => (typeof k.curve === 'number' ? [k.curve, k.c2 ?? 0, k.c3 ?? 1, k.c4 ?? 1] : k.curve);
const hex = s => { const v = parseInt(s, 16); return [(v >>> 24 & 255) / 255, (v >>> 16 & 255) / 255, (v >>> 8 & 255) / 255, (v & 255) / 255]; };

function keys(list, values, extra = () => ({})) {
  return list.map((k, i) => {
    const n = list[i + 1], o = { ...extra(k) };
    if (k.time) o.time = k.time;
    const c = n ? curve4(split38(k), T(k), T(n), values(k, n)) : undefined;
    if (c) o.curve = c;
    return o;
  });
}

function convertAnim(a, name) {
  const out = {};
  if (a.bones) {
    out.bones = {};
    for (const [bone, tls] of Object.entries(a.bones)) {
      const b = (out.bones[bone] = {});
      for (const [tl, list] of Object.entries(tls)) {
        if (tl === 'rotate') {
          // unwrap so each step is the short way round, as 3.x played it
          const vals = []; let prev = null;
          for (const k of list) { let v = k.angle ?? k.value ?? 0; if (prev !== null) { while (v - prev > 180) v -= 360; while (v - prev < -180) v += 360; } vals.push(v); prev = v; }
          b.rotate = keys(list, (k, n) => [[vals[list.indexOf(k)], vals[list.indexOf(n)]]], k => { const v = vals[list.indexOf(k)]; return v ? { value: v } : {}; });
        } else if (tl === 'translate' || tl === 'scale' || tl === 'shear') {
          const def = tl === 'scale' ? 1 : 0;
          b[tl] = keys(list, (k, n) => [[k.x ?? def, n.x ?? def], [k.y ?? def, n.y ?? def]], k => ({ ...(k.x !== undefined ? { x: k.x } : {}), ...(k.y !== undefined ? { y: k.y } : {}) }));
        } else issues.push(`${name}: bone timeline ${tl}`);
      }
    }
  }
  if (a.slots) {
    out.slots = {};
    for (const [slot, tls] of Object.entries(a.slots)) {
      const s = (out.slots[slot] = {});
      for (const [tl, list] of Object.entries(tls)) {
        if (tl === 'attachment') s.attachment = list.map(k => ({ ...(k.time ? { time: k.time } : {}), name: k.name ?? null }));
        else if (tl === 'color') s.rgba = keys(list, (k, n) => { const c1 = hex(k.color ?? 'ffffffff'), c2 = hex(n.color ?? 'ffffffff'); return c1.map((v, i) => [v, c2[i]]); }, k => ({ color: k.color ?? 'ffffffff' }));
        else issues.push(`${name}: slot timeline ${tl}`);
      }
    }
  }
  if (a.ik) {
    out.ik = {};
    for (const [c, list] of Object.entries(a.ik))
      out.ik[c] = keys(list, (k, n) => [[k.mix ?? 1, n.mix ?? 1], [0, 0]], k => ({ ...(k.mix !== undefined ? { mix: k.mix } : {}), ...(k.bendPositive !== undefined ? { bendPositive: k.bendPositive } : {}) }));
  }
  if (a.deform) {
    out.attachments = {};
    for (const [skin, slots] of Object.entries(a.deform)) for (const [slot, atts] of Object.entries(slots)) for (const [att, list] of Object.entries(atts)) {
      ((out.attachments[skin] ??= {})[slot] ??= {})[att] = {
        deform: keys(list, () => [[0, 1]], k => ({ ...(k.offset ? { offset: k.offset } : {}), ...(k.vertices ? { vertices: k.vertices } : {}) })),
      };
    }
  }
  if (a.drawOrder) out.drawOrder = a.drawOrder;
  if (a.draworder) out.drawOrder = a.draworder;
  if (a.events) out.events = a.events;
  for (const k of Object.keys(a)) if (!['bones', 'slots', 'ik', 'deform', 'drawOrder', 'draworder', 'events'].includes(k)) issues.push(`${name}: animation part ${k}`);
  return out;
}

export function convert(o, name = '') {
  const out = { skeleton: { ...o.skeleton, spine: '4.3.00' } };
  delete out.skeleton.images;
  out.bones = (o.bones ?? []).map(b => { const { transform, inheritRotation, inheritScale, ...r } = b; if (transform && transform !== 'normal') r.inherit = transform; return r; });
  out.slots = o.slots ?? [];
  const cons = (o.ik ?? []).map(c => ({ type: 'ik', ...c }));
  for (const k of ['transform', 'path']) if (o[k]?.length) issues.push(`${name}: ${k} constraints not converted`);
  out.constraints = cons.sort((x, y) => (x.order ?? 0) - (y.order ?? 0)).map(({ order, ...c }) => c);
  const skins = Array.isArray(o.skins) ? o.skins : Object.entries(o.skins ?? {}).map(([n, attachments]) => ({ name: n, attachments }));
  for (const s of skins) for (const slot of Object.values(s.attachments ?? {})) for (const a of Object.values(slot)) {
    if (a.type === 'linkedmesh') { if (a.parent) { a.source = a.parent; delete a.parent; } if (a.deform !== undefined) { a.timelines = a.deform; delete a.deform; } }
    if (a.type === 'skinnedmesh') issues.push(`${name}: skinnedmesh`);
  }
  out.skins = skins;
  if (o.events) out.events = o.events;
  out.animations = Object.fromEntries(Object.entries(o.animations ?? {}).map(([n, a]) => [n, convertAnim(a, `${name}/${n}`)]));
  return out;
}

function exportOne(src, outDir, folder, id) {
  const base = folder.replace(/_\d+$/, '');
  const dir = join(src, folder);
  const json = JSON.parse(readFileSync(join(dir, base + '.json'), 'utf8'));
  const atlas = readFileSync(join(dir, base + '.atlas'), 'utf8').replace(/\r\n/g, '\n').trim() + '\n'; // 3.x atlases start with a blank line, which 4.x reads as an empty page name
  const to = join(outDir, id);
  mkdirSync(to, { recursive: true });
  writeFileSync(join(to, id + '.json'), JSON.stringify(convert(json, id)));
  writeFileSync(join(to, id + '.atlas'), atlas);
  // texture pages: the first line of each atlas block
  for (const page of atlas.split(/\r?\n\r?\n/).map(b => b.trim().split(/\r?\n/)[0]).filter(l => l && /\.(png|jpg)$/i.test(l))) copyFileSync(join(dir, page), join(to, page));
  return { id, folder, anims: Object.keys(json.animations ?? {}), w: Math.round(json.skeleton?.width ?? 0), h: Math.round(json.skeleton?.height ?? 0) };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('spine3to4.mjs')) {
  const [src, outDir, ...rest] = process.argv.slice(2);
  if (!src || !outDir) { console.error('usage: node tools/content/spine3to4.mjs <sourceDir> <outDir> <folder>[=<id>] ... | --variant a'); process.exit(1); }
  let jobs = rest.map(a => { const [folder, id] = a.split('='); return { folder, id: id ?? folder }; });
  const vi = rest.indexOf('--variant');
  if (vi >= 0) {
    const v = rest[vi + 1];
    jobs = readdirSync(src).filter(d => statSync(join(src, d)).isDirectory() && new RegExp(`^guai[A-Z]+\\d+${v}$`).test(d)).map(d => ({ folder: d, id: d }));
  }
  const done = [];
  for (const j of jobs) {
    try { if (!existsSync(join(src, j.folder))) throw new Error('no such folder'); done.push(exportOne(src, outDir, j.folder, j.id)); }
    catch (e) { console.error(`${j.folder}: ${e.message}`); }
  }
  writeFileSync(join(outDir, 'index.json'), JSON.stringify(done, null, 1));
  console.log(`converted ${done.length}/${jobs.length} skeletons to ${outDir}`);
  if (issues.length) console.log(`not converted (${issues.length}):\n  ` + [...new Set(issues)].slice(0, 30).join('\n  '));
}
