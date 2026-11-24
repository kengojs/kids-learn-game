"""Put the gen_hd.py pictures into the game: python export_hd.py

- icons  -> public/assets/hd/icon/<name>.png (96 x 96, the model's own fine pixel grid, 48 colours)
- equip  -> public/assets/equip/<id>.png (96 x 96, replaces the old 48 x 48 icons)
- frames -> public/assets/hd/frame/<name>.png, cropped to the frame, plus the nine-slice border widths it measures
- bgs    -> public/assets/hd/bg/<name>.png at the model's pixel grid (about 640 wide; the game draws them 2x, nearest)
and writes src/ui/art-hd.ts (the lists and the emoji -> icon map) for the game to load.
"""
import os, subprocess, sys
from collections import deque, Counter
from PIL import Image
from gen import HERE
from gen_hd import ICONS, FRAMES, BGS, raw_path
from gen_items import ITEMS

GAME = os.path.join(HERE, '..', '..')
PUB = os.path.join(GAME, 'public', 'assets')
for d in ('hd/icon', 'hd/frame', 'hd/bg', 'equip'): os.makedirs(os.path.join(PUB, d), exist_ok=True)


def pixelize(raw, out, size, colors):
    subprocess.run([sys.executable, 'pixelize.py', raw, out, '--size', str(size), '--up', '1', '--colors', str(colors)],
                   cwd=HERE, check=True, capture_output=True)
    os.remove(out.replace('.png', '@4x.png'))


def fit_icon(path, side=96):
    """pixelize.py stands the object on the bottom edge; icons sit in the middle"""
    im = Image.open(path).convert('RGBA'); box = im.getchannel('A').getbbox()
    if not box: return
    obj = im.crop(box); c = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    c.paste(obj, ((side - obj.width) // 2, (side - obj.height) // 2)); c.save(path)


icons, equips = {}, []
for e, (name, _) in ICONS.items():
    raw = raw_path('icon', name)
    if not os.path.exists(raw): print('missing icon', name); continue
    out = os.path.join(PUB, 'hd', 'icon', name + '.png')
    pixelize(raw, out, 96, 48); fit_icon(out); icons[e] = name
for iid in ITEMS:
    raw = raw_path('equip', iid)
    if not os.path.exists(raw): print('missing equip', iid); continue
    out = os.path.join(PUB, 'equip', iid + '.png')
    pixelize(raw, out, 96, 48); fit_icon(out); equips.append(iid)


def measure_grid(im):
    """the source's fake-pixel size: the commonest run length of equal colours along rows"""
    g = im.convert('RGB'); W, H = g.size; q = g.load(); runs = Counter()
    for y in range(0, H, 5):
        n = 1
        for x in range(1, W):
            c, d = q[x, y], q[x - 1, y]
            if abs(c[0] - d[0]) + abs(c[1] - d[1]) + abs(c[2] - d[2]) > 40:
                if 2 <= n <= 12: runs[n] += 1
                n = 1
            else: n += 1
    if not runs: return 1.0
    best = max(range(2, 13), key=lambda s: sum(v for k, v in runs.items() if k % s == 0 or abs(k / s - round(k / s)) < 0.15) * (1 + s * 0.04))
    return float(best)


frames = {}
for name in FRAMES:
    raw = raw_path('frame', name)
    if not os.path.exists(raw): print('missing frame', name); continue
    out = os.path.join(PUB, 'hd', 'frame', name + '.png')
    pixelize(raw, out, 640, 32)
    im = Image.open(out).convert('RGBA'); im = im.crop(im.getchannel('A').getbbox()); im.save(out)
    w, h = im.size; px = im.load(); cx, cy = w // 2, h // 2; mid = px[cx, cy]
    same = lambda c: c[3] > 0 and abs(c[0] - mid[0]) + abs(c[1] - mid[1]) + abs(c[2] - mid[2]) < 36

    def inset(points):  # first run of 3 middle-coloured pixels walking in from the edge
        for i in range(len(points) - 3):
            if all(same(px[p]) for p in points[i:i + 3]): return i + 1
        return len(points) // 3
    L = inset([(x, cy) for x in range(w)]); R = inset([(x, cy) for x in range(w - 1, -1, -1)])
    T = inset([(cx, y) for y in range(h)]); B = inset([(cx, y) for y in range(h - 1, -1, -1)])
    frames[name] = (w, h, L, R, T, B)

bgs = {}
for name in BGS:
    raw = raw_path('bg', name)
    if not os.path.exists(raw): print('missing bg', name); continue
    im = Image.open(raw).convert('RGB')
    if name.startswith('stage_'):  # cutscene stages (GDD §10.8): a 640 x 267 band (2.4 : 1), shown 3x = 1920 x 800
        th = round(im.width * 267 / 640); top = round((im.height - th) * 0.55); im = im.crop((0, top, im.width, top + th))
        g = measure_grid(im); g = max(2.0, min(g, 3.0))
        small = im.resize((round(im.width / g), round(im.height / g)), Image.BOX).resize((640, 267), Image.BOX)
        small.save(os.path.join(PUB, 'hd', 'bg', name + '.png'), optimize=True)
        bgs[name] = small.size
        continue
    if name != 'portrait':  # screens are 16:10: cut the 3:2 picture's top and bottom evenly
        th = round(im.width * 10 / 16); top = (im.height - th) // 2; im = im.crop((0, top, im.width, top + th))
    g = measure_grid(im); g = max(2.0, min(g, 3.0))
    small = im.resize((round(im.width / g), round(im.height / g)), Image.BOX)
    if name != 'portrait': small = small.resize((640, 400), Image.BOX) if abs(small.width - 640) > 40 else small.resize((640, 400), Image.NEAREST)
    small.save(os.path.join(PUB, 'hd', 'bg', name + '.png'), optimize=True)
    bgs[name] = small.size

L = ['/* Generated by tools/art-gen/export_hd.py: the high-detail UI art made with an image model (gen_hd.py).',
     '   Icons replace emoji pictures (96 x 96, public/assets/hd/icon); frames are nine-slice textures with their border',
     '   widths (w, h, left, right, top, bottom) in texture pixels; backgrounds are drawn 2x (public/assets/hd/bg). */',
     'export const ICONS_HD: Record<string, string> = {']
L += [f"  '{e}': '{n}'," for e, n in icons.items()]
L += ['};', 'export const FRAMES_HD: Record<string, [w: number, h: number, l: number, r: number, t: number, b: number]> = {']
L += [f"  {n}: [{', '.join(map(str, v))}]," for n, v in frames.items()]
L += ['};', 'export const BGS_HD: Record<string, [w: number, h: number]> = {']
L += [f"  {n}: [{v[0]}, {v[1]}]," for n, v in bgs.items()]
L += ['};', '']
open(os.path.join(GAME, 'src', 'ui', 'art-hd.ts'), 'w', encoding='utf-8').write('\n'.join(L))
print(len(icons), 'icons,', len(equips), 'equipment,', len(frames), 'frames', frames, ',', len(bgs), 'backgrounds')
