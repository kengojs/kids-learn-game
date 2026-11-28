"""Turn an image-model picture into clean pixel art for the game.

usage: python pixelize.py IN.png OUT.png [--size 256] [--colors 32] [--grid N] [--palette ui]

- the background (the colour at the corners, e.g. flat green or white) becomes transparent (flood fill from the edges);
- the figure is cropped, centred and fitted into a SIZE x SIZE square, standing on the bottom edge (2 px margin);
- it is shrunk onto that grid by averaging each cell (or, with --grid N, first onto the model's own N-px "fake pixel" grid);
- colours are cut down to COLORS (no dithering), edge alpha made hard, and a 4x preview is written next to it;
- with --palette ui every colour is snapped to the locked cream storybook UI palette (design/pixel-art-system.md 4.3).
"""
import argparse
from collections import deque
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--size', type=int, default=256)
ap.add_argument('--colors', type=int, default=32)
ap.add_argument('--tol', type=int, default=60, help='how far from the corner colour still counts as background')
ap.add_argument('--up', type=int, default=0, help='fixed whole-number enlargement (same pixel size for every sprite); 0 = biggest that fits')
ap.add_argument('--palette', default='', help="'ui' = snap every colour to the cream storybook UI palette")
ap.add_argument('--grid', default='auto', help="the model's pixel size in the source ('auto' = measure it, 0 = ignore)")
a = ap.parse_args()

im = Image.open(a.src).convert('RGBA')
w, h = im.size
px = im.load()

# background: flood fill from every edge pixel that is close to the average corner colour
corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
# the corners most of the others agree with (an object touching one corner must not spoil the background colour)
d = lambda c, e: abs(c[0] - e[0]) + abs(c[1] - e[1]) + abs(c[2] - e[2])
agree = max(([e for e in corners if d(c, e) <= a.tol] for c in corners), key=len)
bg = tuple(sum(c[i] for c in agree) // len(agree) for i in range(3))
near = lambda c: abs(c[0] - bg[0]) + abs(c[1] - bg[1]) + abs(c[2] - bg[2]) <= a.tol
seen = bytearray(w * h)
q = deque()
for x in range(w):
    q.append((x, 0)); q.append((x, h - 1))
for y in range(h):
    q.append((0, y)); q.append((w - 1, y))
while q:
    x, y = q.popleft()
    i = y * w + x
    if seen[i] or not near(px[x, y]):
        continue
    seen[i] = 1
    px[x, y] = (0, 0, 0, 0)
    if x > 0: q.append((x - 1, y))
    if x < w - 1: q.append((x + 1, y))
    if y > 0: q.append((x, y - 1))
    if y < h - 1: q.append((x, y + 1))

def measure_grid(img):
    """the source's 'fake pixel' size: the step that best explains where colours change along rows"""
    from collections import Counter
    g = img.convert('RGB'); W, H = g.size; q = g.load(); runs = Counter()
    for y in range(0, H, 3):
        n = 1
        for x in range(1, W):
            c, d = q[x, y], q[x - 1, y]
            if abs(c[0] - d[0]) + abs(c[1] - d[1]) + abs(c[2] - d[2]) > 60:
                if 2 <= n <= 60: runs[n] += 1
                n = 1
            else: n += 1
    best, score = 0, -1
    for step in [s / 20 for s in range(60, 320)]:  # 3.0 … 15.95
        sc = sum(c for r, c in runs.items() if abs(r / step - round(r / step)) < 0.18 and round(r / step) >= 1) - 0.02 * sum(runs.values()) * step
        if sc > score: best, score = step, sc
    return best

# a saturated key colour (flat green / magenta) also goes where the fill cannot reach (gaps between staff and body),
# and green fringes left by the model are pulled back to neutral
if max(bg) - min(bg) > 150:
    for y in range(h):
        for x in range(w):
            c = px[x, y]
            if c[3] and near(c): px[x, y] = (0, 0, 0, 0)
            elif c[3] and bg[1] > 200 and c[1] > max(c[0], c[2]) + 40 and c[1] > 180: px[x, y] = (0, 0, 0, 0)

box = im.getbbox()
fig = im.crop(box)
fw, fh = fig.size
inner = a.size - 4
grid = measure_grid(im) if a.grid == 'auto' else float(a.grid)
if grid >= 2:
    # back onto the model's own pixel grid, then a whole-number enlargement that fits the square
    nw0, nh0 = max(1, round(fw / grid)), max(1, round(fh / grid))
    native = fig.resize((nw0, nh0), Image.BOX)
    up = a.up or max(1, int(min(inner / nw0, inner / nh0)))
    if up * max(nw0, nh0) > inner:  # too big for the square at this scale: shrink the art grid to fit
        f = inner / (up * max(nw0, nh0))
        native = native.resize((max(1, int(nw0 * f)), max(1, int(nh0 * f))), Image.BOX)
    small = native.resize((native.width * up, native.height * up), Image.NEAREST)
    print(f'source pixel ≈ {grid:.2f} px -> figure {native.width}x{native.height} art pixels, shown x{up}')
else:
    k = min(inner / fw, inner / fh)
    small = fig.resize((max(1, round(fw * k)), max(1, round(fh * k))), Image.BOX)  # average each cell
nw, nh = small.size

# hard alpha, then a limited palette with no dithering
alpha = small.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
rgb = Image.new('RGB', small.size, bg)
rgb.paste(small.convert('RGB'), mask=alpha)
if a.palette == 'ui':
    # the locked UI palette (src/ui/kit.ts UI): every pixel goes to its nearest entry, no dithering
    UI = [0x3b2414, 0xfbf3e0, 0xead8b4, 0xc9a26b, 0x9a7448, 0xfff7e6, 0xfffaf0, 0x4a2e1a, 0x8a6a48, 0xf3e3c3,
          0x7a4e2e, 0xc9443a, 0xe8892b, 0xf5c242, 0x6aa443, 0x2fa3b8]  # the cream storybook UI palette  # + the cream storybook button colours
    pimg = Image.new('P', (1, 1))
    flat = [v for c in UI for v in ((c >> 16) & 255, (c >> 8) & 255, c & 255)]
    pimg.putpalette(flat + flat[:3] * (256 - len(UI)))
    pal = rgb.quantize(palette=pimg, dither=Image.Dither.NONE).convert('RGB')
else:
    pal = rgb.quantize(colors=a.colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
out_fig = pal.convert('RGBA'); out_fig.putalpha(alpha)

out = Image.new('RGBA', (a.size, a.size), (0, 0, 0, 0))
out.paste(out_fig, ((a.size - nw) // 2, a.size - 2 - nh), out_fig)
out.save(a.dst)
out.resize((a.size * 4, a.size * 4), Image.NEAREST).save(a.dst.replace('.png', '@4x.png'))
print(f'{a.dst}: {a.size}x{a.size}, figure {nw}x{nh}, {"UI palette" if a.palette == "ui" else str(a.colors) + " colours"}, background {bg}')
