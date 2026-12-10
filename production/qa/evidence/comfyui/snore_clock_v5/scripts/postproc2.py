"""Snap a 'fake pixel art' render to its real pixel grid and make a 128x128 RGBA sprite.

usage: python -I postproc2.py <in> <out.png> [--height 104] [--colors 32] [--grid N]
Steps: key out the white background (flood fill from the border, so white
inside the monster stays), estimate the block size from colour-edge spacing,
take the median colour of each block's centre, cut the palette, clean stray
alpha, fit onto a 128 canvas with feet 4 px above the bottom.
"""
import sys, argparse
from collections import deque, Counter
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--height', type=int, default=104)
ap.add_argument('--colors', type=int, default=32)
ap.add_argument('--grid', type=float, default=0)
a = ap.parse_args()

rgb = np.asarray(Image.open(a.src).convert('RGB')).astype(np.int16)
H, W, _ = rgb.shape

# 1. background: near-white connected to the border
nearwhite = (rgb.min(axis=2) >= 232) & ((rgb.max(axis=2) - rgb.min(axis=2)) <= 22)
bg = np.zeros((H, W), bool)
q = deque([(y, x) for x in range(W) for y in (0, H - 1)] + [(y, x) for y in range(H) for x in (0, W - 1)])
while q:
    y, x = q.popleft()
    if bg[y, x] or not nearwhite[y, x]:
        continue
    bg[y, x] = True
    if x > 0: q.append((y, x - 1))
    if x < W - 1: q.append((y, x + 1))
    if y > 0: q.append((y - 1, x))
    if y < H - 1: q.append((y + 1, x))

# 2. grid size: distances between strong colour edges along rows/cols cluster at multiples of the block
def edge_period():
    diffs = []
    for axis in (0, 1):
        d = np.abs(np.diff(rgb, axis=axis)).sum(axis=2) > 60
        prof = d.sum(axis=1 - axis)
        idx = np.nonzero(prof > prof.mean() + prof.std())[0]
        diffs += list(np.diff(idx))
    best, score = 8, -1
    for p in np.arange(4, 40, 0.25):
        s = sum(np.exp(-((dd / p - round(dd / p)) ** 2) * 50) for dd in diffs if dd >= p * 0.75) / (1 + 0.02 * p)
        if s > score:
            best, score = p, s
    return best
grid = a.grid or edge_period()

ys, xs = np.nonzero(~bg)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
gh, gw = int(round((y1 - y0) / grid)), int(round((x1 - x0) / grid))
small = np.zeros((gh, gw, 4), np.uint8)
for j in range(gh):
    for i in range(gw):
        cy, cx = y0 + (j + 0.5) * (y1 - y0) / gh, x0 + (i + 0.5) * (x1 - x0) / gw
        r = max(1, int(grid * 0.25))
        sl = (slice(int(cy) - r, int(cy) + r + 1), slice(int(cx) - r, int(cx) + r + 1))
        if bg[sl].mean() > 0.5:
            continue
        block = rgb[sl][~bg[sl]]
        small[j, i, :3] = np.median(block, axis=0)
        small[j, i, 3] = 255
img = Image.fromarray(small, 'RGBA')

# 3. palette
alpha = img.getchannel('A')
q_rgb = img.convert('RGB').quantize(colors=a.colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
img = q_rgb.convert('RGBA'); img.putalpha(alpha)

# 4. fit to 128 canvas (nearest, only if needed)
if img.height > a.height or img.width > 120:
    s = min(a.height / img.height, 120 / img.width)
    img = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.NEAREST)
canvas = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
canvas.alpha_composite(img, ((128 - img.width) // 2, 128 - 4 - img.height))
canvas.save(a.out)
print(f'grid {grid:.2f}px -> {gw}x{gh} cells, placed {img.width}x{img.height}, colours {len(canvas.getcolors(4096) or [])}')
