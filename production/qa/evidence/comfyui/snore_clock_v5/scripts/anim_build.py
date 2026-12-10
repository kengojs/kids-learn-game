"""Assemble ComfyUI edit keyframes into pixel-snapped animation previews.

usage: python -I anim_build.py <anim_dir> <picks.json>
picks.json: {"base": "base_305.webp", "grid": 7.75,
             "actions": {"idle": [["base_305.webp", 250], ["idle_squash_11.webp", 250], ...], ...}}
All frames share one grid origin and one palette (taken from the base), so
pixels do not swim or flicker between frames. Output in <anim_dir>/out/.
"""
import sys, json, os
from collections import deque
import numpy as np
from PIL import Image

d = sys.argv[1]
cfg = json.load(open(sys.argv[2], encoding='utf-8'))
out = os.path.join(d, 'out'); os.makedirs(out, exist_ok=True)
P = cfg['grid']; CANVAS = 192


def load(fn):
    return np.asarray(Image.open(os.path.join(d, fn)).convert('RGB').resize((1024, 1024), Image.NEAREST)).astype(np.int16)


def bg_mask(rgb):
    H, W, _ = rgb.shape
    nw = (rgb.min(axis=2) >= 232) & ((rgb.max(axis=2) - rgb.min(axis=2)) <= 22)
    bg = np.zeros((H, W), bool)
    q = deque([(y, x) for x in range(W) for y in (0, H - 1)] + [(y, x) for y in range(H) for x in (0, W - 1)])
    while q:
        y, x = q.popleft()
        if bg[y, x] or not nw[y, x]:
            continue
        bg[y, x] = True
        if x > 0: q.append((y, x - 1))
        if x < W - 1: q.append((y, x + 1))
        if y > 0: q.append((y - 1, x))
        if y < H - 1: q.append((y + 1, x))
    return bg


def phase(rgb, axis):
    """grid origin along an axis: circular mean of strong-edge positions mod P"""
    dd = np.abs(np.diff(rgb, axis=axis)).sum(axis=2) > 60
    prof = dd.sum(axis=1 - axis)
    idx = np.nonzero(prof > prof.mean() + prof.std())[0] + 1
    ang = 2 * np.pi * (idx % P) / P
    return (np.angle(np.exp(1j * ang).mean()) % (2 * np.pi)) * P / (2 * np.pi)


base = load(cfg['base'])
ox, oy = phase(base, 1), phase(base, 0)
n = int((1024 - max(ox, oy)) // P)


def snap(rgb):
    bg = bg_mask(rgb)
    cells = np.zeros((n, n, 4), np.uint8)
    r = max(1, int(P * 0.25))
    for j in range(n):
        cy = int(oy + (j + 0.5) * P)
        for i in range(n):
            cx = int(ox + (i + 0.5) * P)
            sl = (slice(cy - r, cy + r + 1), slice(cx - r, cx + r + 1))
            if bg[sl].mean() > 0.5:
                continue
            cells[j, i, :3] = np.median(rgb[sl][~bg[sl]], axis=0)
            cells[j, i, 3] = 255
    return Image.fromarray(cells, 'RGBA')


# shared palette from every keyframe used, built per colour family so small
# accent colours (blue cap, teal hands, yellow sound arcs, red mouth) keep their own entries
base_cells = snap(base)
used = sorted({fr[0] for seq in cfg['actions'].values() for fr in seq})
cells_by_fn = {fn: snap(load(fn)) for fn in used}
px = np.concatenate([np.asarray(c)[np.asarray(c)[..., 3] > 0][:, :3] for c in cells_by_fn.values()]).astype(np.uint8)
hsv = np.asarray(Image.fromarray(px[None, :, :], 'RGB').convert('HSV'))[0].astype(int)
h, s, v = hsv[:, 0], hsv[:, 1], hsv[:, 2]
groups = {
    'neutral': (s < 50) | (v < 45),                                  # outline, whites, greys
    'brass': (s >= 50) & (v >= 45) & (h >= 14) & (h <= 45),          # body
    'warm': (s >= 50) & (v >= 45) & ((h < 14) | (h > 220)),          # cheeks, mouth
    'accent': (s >= 50) & (v >= 45) & (h > 45) & (h <= 220),         # yellow arcs, teal, blue
}
budget = {'neutral': 10, 'brass': 22, 'warm': 6, 'accent': 10}
pal = []
for g, m in groups.items():
    if m.sum() == 0:
        continue
    k = min(budget[g], len(np.unique(px[m], axis=0)))
    qi = Image.fromarray(px[m][None, :, :], 'RGB').quantize(colors=k, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal += qi.getpalette()[:3 * k]
pal_img = Image.new('P', (1, 1)); pal_img.putpalette(pal + pal[:3] * (256 - len(pal) // 3))


def to_pal(im):
    a = im.getchannel('A')
    q = im.convert('RGB').quantize(palette=pal_img, dither=Image.Dither.NONE).convert('RGBA')
    q.putalpha(a)
    return q


# common placement: the base's feet sit 6 px above the canvas bottom, centred on the base
bb = base_cells.getbbox()
dx = (CANVAS - (bb[2] - bb[0])) // 2 - bb[0]
dy = CANVAS - 6 - bb[3]
cache = {}
light = (235, 228, 210, 255)
for act, seq in cfg['actions'].items():
    frames, durs = [], []
    for k, fr in enumerate(seq):
        fn, ms = fr[0], fr[1]
        ox_, oy_ = (fr[2], fr[3]) if len(fr) > 3 else (0, 0)  # whole-body nudge in pixels
        if fn not in cache:
            cache[fn] = to_pal(cells_by_fn[fn])
        c = Image.new('RGBA', (CANVAS, CANVAS), (0, 0, 0, 0))
        c.alpha_composite(cache[fn], (dx + ox_, dy + oy_))
        c.save(os.path.join(out, f'{act}_{k:02d}.png'))
        frames.append(c); durs.append(ms)
    strip = Image.new('RGBA', (CANVAS * len(frames), CANVAS), (0, 0, 0, 0))
    for k, f in enumerate(frames):
        strip.alpha_composite(f, (k * CANVAS, 0))
    strip.save(os.path.join(out, f'{act}_strip.png'))
    gif = []
    for f in frames:
        g = Image.new('RGBA', (CANVAS, CANVAS), light); g.alpha_composite(f)
        gif.append(g.convert('RGB').resize((CANVAS * 2, CANVAS * 2), Image.NEAREST))
    gif[0].save(os.path.join(out, f'{act}.gif'), save_all=True, append_images=gif[1:], duration=durs, loop=0, disposal=2)
    print(act, len(frames), 'frames')

# still 128 for the game's portrait slot: base cells fitted to 104 tall
st = to_pal(base_cells).crop(bb)
if st.height > 120 or st.width > 120:  # only shrink when it must: nearest at odd ratios doubles/drops pixels
    s = min(120 / st.height, 120 / st.width)
    st = st.resize((round(st.width * s), round(st.height * s)), Image.NEAREST)
c = Image.new('RGBA', (128, 128), (0, 0, 0, 0)); c.alpha_composite(st, ((128 - st.width) // 2, 124 - st.height))
c.save(os.path.join(out, 'still_128.png'))
print('grid', P, 'origin', round(ox, 2), round(oy, 2), 'cells', n, 'palette', len(pal_img.getpalette()) // 3)
