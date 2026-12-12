"""Put the gen_looks.py sheets into the game: python export_looks.py [ids or prefixes...]
Single pieces (gen_looks_tela.py --one): python export_looks.py --one  → one strip per kind, one_<kind>.png

Each raw sheet (green background, 10 icons in 2 rows of 5, or a set's 5 pieces in one row) is cut into its icons:
the rows are split at the widest green gaps across the sheet, then each row at its widest gaps between icons (so a
bow's separate arrow stays with its bow). Every icon goes through pixelize.py (green cut away, pixel grid, 48 colours)
to 96 × 96, centred, and the icons of a sheet are saved side by side as one strip, public/assets/looks/<id>.png
(n × 96 wide; the game loads a strip only when a piece needs it). A sheet that does not cut into the expected number
of icons is reported and skipped (generate it again with --force).
Writes src/core/data/looks.ts (every sheet and its icon count) and a contact sheet in out/looks/_contact.png.
"""
import os, subprocess, sys, tempfile
from PIL import Image
from gen import HERE
from gen_looks import JOBS, raw_path

GAME = os.path.join(HERE, '..', '..')
OUT = os.path.join(GAME, 'public', 'assets', 'looks')
os.makedirs(OUT, exist_ok=True)
SIDE = 96


def is_bg(c):
    r, g, b = c[:3]
    return g > 170 and r < 110 and b < 110 and g - max(r, b) > 90


def cells(im, n):
    """the n icon boxes of a sheet (row-major) in full-size pixels, or None. Every separate object (a bow and its arrow,
    the two gloves of a pair, a diagonal sword reaching past its neighbour's edge) is found on the green, and objects
    are grouped by where their centre falls on an even rows × cols grid over the area the objects cover."""
    rows, cols = (2, 5) if n == 10 else (1, n)
    s = 4; small = im.resize((im.width // s, im.height // s), Image.NEAREST); W, H = small.size; px = small.load()
    fg = bytearray(W * H)
    for y in range(H):
        for x in range(W): fg[y * W + x] = 0 if is_bg(px[x, y]) else 1
    seen, comps = bytearray(W * H), []
    for i in range(W * H):
        if not fg[i] or seen[i]: continue
        stack, pts = [i], []
        seen[i] = 1
        while stack:
            j = stack.pop(); pts.append(j); x, y = j % W, j // W
            for k in (j - 1 if x else -1, j + 1 if x < W - 1 else -1, j - W, j + W):
                if 0 <= k < W * H and fg[k] and not seen[k]: seen[k] = 1; stack.append(k)
        if len(pts) < 12: continue  # specks
        xs, ys = [j % W for j in pts], [j // W for j in pts]
        comps.append((min(xs), min(ys), max(xs) + 1, max(ys) + 1, sum(xs) / len(xs), sum(ys) / len(ys), len(pts)))
    if not comps: return None
    X0, Y0 = min(c[0] for c in comps), min(c[1] for c in comps); X1, Y1 = max(c[2] for c in comps), max(c[3] for c in comps)
    grid = {}
    for c in comps:
        col = min(cols - 1, int((c[4] - X0) / (X1 - X0) * cols)); row = min(rows - 1, int((c[5] - Y0) / (Y1 - Y0) * rows))
        grid.setdefault((row, col), []).append(c)
    if len(grid) != n: return None
    boxes = []
    for r in range(rows):
        for c in range(cols):
            g = grid[(r, c)]; big = max(x[6] for x in g)
            g = [x for x in g if x[6] >= big * 0.04]  # drop crumbs that drifted into the cell
            boxes.append((min(x[0] for x in g) * s, min(x[1] for x in g) * s, max(x[2] for x in g) * s, max(x[3] for x in g) * s))
    return boxes


def icon(im, box):
    """one icon: cut out with a green margin, pixelized to SIDE × SIDE, centred"""
    x0, y0, x1, y1 = box; m = max(8, (x1 - x0) // 10)
    crop = Image.new('RGB', (x1 - x0 + 2 * m, y1 - y0 + 2 * m), (0, 255, 0))
    crop.paste(im.crop((x0, y0, x1, y1)), (m, m))
    side = max(crop.size); sq = Image.new('RGB', (side, side), (0, 255, 0)); sq.paste(crop, ((side - crop.width) // 2, (side - crop.height) // 2))
    with tempfile.TemporaryDirectory() as d:
        src, dst = os.path.join(d, 'a.png'), os.path.join(d, 'b.png')
        sq.save(src)
        px = lambda *extra: subprocess.run([sys.executable, 'pixelize.py', src, dst, '--size', str(SIDE), '--up', '0', '--colors', '48', *extra], cwd=HERE, check=True, capture_output=True)
        px()  # the model's own pixel grid, enlarged by the biggest whole number that fits
        out = Image.open(dst).convert('RGBA'); b = out.getchannel('A').getbbox()
        if not b or max(b[2] - b[0], b[3] - b[1]) < 64:  # coarse pixels that cannot double: shrink straight to fill instead
            px('--grid', '0'); out = Image.open(dst).convert('RGBA')
    # green left inside rings and handles (pixelize only clears what it reaches from the edge)
    out.putdata([(0, 0, 0, 0) if a and is_bg((r, g, b)) else (r, g, b, a) for r, g, b, a in out.getdata()])
    box = out.getchannel('A').getbbox(); c = Image.new('RGBA', (SIDE, SIDE), (0, 0, 0, 0))
    if box:
        obj = out.crop(box); k = min(1.0, (SIDE - 4) / max(obj.size))
        if k < 1: obj = obj.resize((max(1, round(obj.width * k)), max(1, round(obj.height * k))), Image.NEAREST)
        c.paste(obj, ((SIDE - obj.width) // 2, (SIDE - obj.height) // 2))
    return c


def export_one():
    """every drawn single piece (out/looks/one/<piece>_s<seed>.png; out/looks/one/picks.json may name another seed
    per piece, or "skip" to leave a bad piece out) into one strip per kind, in the order of gen_looks_tela.FORMS. Returns the strip ids written."""
    import json
    from gen_looks_tela import FORMS, MASS, ONE_DIR
    picks = json.loads((ONE_DIR / 'picks.json').read_text(encoding='utf-8')) if (ONE_DIR / 'picks.json').exists() else {}
    written = []
    for kind in FORMS:
        files = [ONE_DIR / f'{pid}_s{picks.get(pid, 11)}.png' for pid in MASS if pid.split('_')[0] == kind]
        files = [f for f in files if f.exists()]
        if not files: continue
        strip = Image.new('RGBA', (SIDE * len(files), SIDE), (0, 0, 0, 0))
        for i, f in enumerate(files):
            im = Image.open(f).convert('RGB')
            mask = Image.new('L', im.size); mask.putdata([0 if is_bg(c) else 255 for c in im.getdata()])
            strip.paste(icon(im, mask.getbbox()), (i * SIDE, 0))
        sid = 'one_' + kind
        strip.save(os.path.join(OUT, sid + '.png'), optimize=True); written.append(sid)
        print(sid, len(files), 'icons', flush=True)
    return written


if __name__ == '__main__':
    args = sys.argv[1:]
    one = '--one' in args
    args = [a for a in args if a != '--one']
    ids = [] if one else [j for j in JOBS if not args or any(j == a or j.startswith(a) for a in args)]
    done, bad = {}, []
    if one: ids = export_one()
    for jid in [] if one else ids:
        raw = raw_path(jid)
        if not os.path.exists(raw): continue
        n = JOBS[jid][1]; im = Image.open(raw).convert('RGB'); bx = cells(im, n)
        if not bx or len(bx) != n: bad.append(jid); print('could not cut', jid, 'into', n); continue
        strip = Image.new('RGBA', (SIDE * n, SIDE), (0, 0, 0, 0))
        for i, b in enumerate(bx): strip.paste(icon(im, b), (i * SIDE, 0))
        strip.save(os.path.join(OUT, jid + '.png'), optimize=True)
        print(jid, 'ok', flush=True)
    # the manifest lists every strip on disk (also from earlier runs)
    for f in sorted(os.listdir(OUT)):
        jid = f[:-4]
        if f.endswith('.png') and (jid in JOBS or jid.startswith('one_')): done[jid] = Image.open(os.path.join(OUT, f)).width // SIDE
    L = ['/* Generated by tools/art-gen/export_looks.py: the equipment look strips (gen_looks.py) and how many 96 × 96 icons',
         '   each has. A piece\'s look is "<strip>#<index>" (src/core/forge/looks.ts picks it; GDD §7.7). */',
         'export const LOOK_STRIPS: Record<string, number> = {']
    L += [f"  {j}: {n}," for j, n in done.items()]
    L += ['};', '']
    open(os.path.join(GAME, 'src', 'core', 'data', 'looks.ts'), 'w', encoding='utf-8', newline='\r\n').write('\n'.join(L))
    # contact sheet of this run's strips
    shown = [j for j in ids if j in done][:60]
    if shown:
        cs = Image.new('RGBA', (SIDE * 10 // 2, SIDE // 2 * len(shown)), (60, 60, 80, 255))
        for r, j in enumerate(shown):
            st = Image.open(os.path.join(OUT, j + '.png')); st = st.resize((st.width // 2, SIDE // 2), Image.NEAREST); cs.alpha_composite(st, (0, r * SIDE // 2))
        cs.save(os.path.join(HERE, 'out', 'looks', '_contact.png'))
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(len(done), 'strips,', sum(done.values()), 'icons,', f'{total / 1024:.0f} KB;', 'not cut:', bad)
