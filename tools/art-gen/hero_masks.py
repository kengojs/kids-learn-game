"""Colour masks for the hero looks, so the player can recolour hair, robe and cape (GDD 创建勇者, ASSETS.md 主角换色).

For each look id it writes a grey mask the size of the picture, one value per pixel:
  0 = keep, 85 = hair, 170 = clothes (the robe), 255 = cape
  public/assets/chars/mask/<file>.png        for the still (128 x 128)
  public/assets/chars/mask/anim/<file>.png   for the PixelLab frame sheet, when the look has one (chars-anim.ts)
and regenerates src/ui/hero-masks.ts (which looks have masks), read by ui/pixel.ts.

How a pixel is sorted: its colour family first (blue = robe, saturated red = cape, the look's hair colours = hair;
near-black outlines, skin, gold trim, boots and weapons stay). On the still the hair is also cut by place: hair-coloured
pixels only count in the head (the boy's brown hair shares colours with his boots and the staff), and red in the head
(mouth, the girl's bow) stays. Each animation frame then takes, for every family pixel, the sort of the nearest pixel of
the same family in the frame before (the first frame is the still), so the hair stays hair while it moves.

usage:
  python tools/art-gen/hero_masks.py                       # every hero look
  python tools/art-gen/hero_masks.py --id hero@sword --preview out.png
"""
from __future__ import annotations

import argparse
import colorsys
import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CHARS = os.path.join(ROOT, 'public', 'assets', 'chars')
ANIM_REG = os.path.join(os.path.dirname(__file__), 'pixellab-anim.json')
WEAPONS = ('', '@sword', '@blade', '@hammer', '@bow')
# look -> its hair colours (HLS hue range in degrees, saturation range, lightness range)
HAIR = {
    'hero': ((5, 32), (0.45, 1.0), (0.15, 0.60)),             # spiky brown-orange
    'hero:avatar_02': ((255, 345), (0.10, 0.45), (0.10, 0.40)),  # dark plum ponytail
}
# looks whose hair has very dark navy / plum shades (the ponytail's tip): hair grows this many px into them
DARK_GROW = {'hero:avatar_02': 6}
# boxes (x0, y0, x1, y1 on the game's still) where hair-coloured pixels are a weapon, per look, when the rules miss
NOT_HAIR: dict[str, list[tuple[int, int, int, int]]] = {
    'hero:avatar_02@hammer': [(16, 18, 43, 56)],  # the hammer head's dark bands, over her shoulder
}
KEEP, HAIR_L, CLOTHES, CAPE = 0, 1, 2, 3
VALUE = {KEEP: 0, HAIR_L: 85, CLOTHES: 170, CAPE: 255}
RADIUS = 14  # px a family pixel may have moved since the frame before
HAIR_RADIUS = 20  # the head moves fastest (fainting)
BIAS = 1  # px in favour of hair when a hair-coloured pixel is between hair and a staff / boot
STILL = 128


def looks() -> list[str]:
    return [base + w for base in HAIR for w in WEAPONS]


def file_of(look: str) -> str:
    return look.replace(':', '_')


def families(rgba: np.ndarray, hair) -> np.ndarray:
    """per pixel: 0 none, 1 hair colour, 2 robe blue, 3 cape red"""
    h, w = rgba.shape[:2]
    out = np.zeros((h, w), np.uint8)
    (h0, h1), (s0, s1), (l0, l1) = hair
    for y, x in zip(*np.nonzero(rgba[..., 3] > 0)):
        r, g, b = (rgba[y, x, :3] / 255).tolist()
        hu, li, sa = colorsys.rgb_to_hls(r, g, b)
        hu *= 360
        # darker navy is outline / hair shade: kept; the robe's shadow turns violet when fainting (up to 280)
        if (200 <= hu <= 265 or (hu <= 280 and sa >= 0.45)) and sa >= 0.15 and 0.19 <= li <= 0.62:
            out[y, x] = CLOTHES
        elif (hu >= 330 or hu <= 8) and sa >= 0.45 and 0.15 <= li <= 0.60:
            out[y, x] = CAPE
        if h0 <= hu <= h1 and s0 <= sa <= s1 and l0 <= li <= l1:
            out[y, x] = HAIR_L  # hair wins (the girl's plum hair sits next to the cape's hues)
    return out


def still_labels(rgba: np.ndarray, hair, look: str = '') -> np.ndarray:
    fam = families(rgba, hair)
    ys = np.nonzero(rgba[..., 3] > 0)[0]
    top, bottom = ys.min(), ys.max()
    head = top + int((bottom - top) * 0.36)  # the head: the top ~36% of the body
    lab = fam.copy()
    # hair: the biggest connected patch of hair colour in the head (drops staff tops, boots, belts)
    cand = (fam == HAIR_L)
    cand[head:] = False
    comp, n = ndimage.label(cand, structure=np.ones((3, 3)))
    lab[fam == HAIR_L] = KEEP
    if n:
        sizes = ndimage.sum(cand, comp, range(1, n + 1))
        big = 1 + int(np.argmax(sizes))
        cx = ndimage.center_of_mass(cand, comp, range(1, n + 1))
        # a second big patch near the first is hair too (the ponytail); a patch off to the side is a weapon top
        # (measured: ponytail 66-90% of the hair, 23-27 px off; staff top / hammer head 26-29%, 29-35 px off), and small
        # patches above the hair's middle are spiky tips cut off by the outline
        keep = [i + 1 for i, s in enumerate(sizes)
                if (s >= sizes.max() * 0.4 and abs(cx[i][1] - cx[big - 1][1]) <= 32)
                or (s <= 20 and cx[i][0] < cx[big - 1][0] and abs(cx[i][1] - cx[big - 1][1]) <= 24)]
        lab[np.isin(comp, keep or [big])] = HAIR_L
        # and hair colour just below the head that touches it (the ponytail / locks over the shoulders)
        below = (fam == HAIR_L)
        grown = ndimage.binary_propagation(lab == HAIR_L, mask=below, structure=np.ones((3, 3)))
        lab[grown] = HAIR_L
        lab[(lab == HAIR_L) & ~blobby(lab == HAIR_L)] = KEEP
    thin_steel(lab, fam)
    # small blue-ish patches touching the hair and not the robe are the hair's dark shade (the ponytail's tip)
    comp, n = ndimage.label(fam == CLOTHES, structure=np.ones((3, 3)))
    near_hair = ndimage.binary_dilation(lab == HAIR_L, iterations=1)
    for i in range(1, n + 1):
        part = comp == i
        if part.sum() < 40 and (part & near_hair).any():
            lab[part] = HAIR_L
    # red in the head is the mouth or a hair bow, not the cape
    face = np.zeros_like(cand)
    face[:head] = True
    red_head = (fam == CAPE) & face
    comp, n = ndimage.label(fam == CAPE, structure=np.ones((3, 3)))
    for i in range(1, n + 1):
        part = comp == i
        if (part & red_head).sum() == part.sum():  # a red patch wholly in the head
            lab[part] = KEEP
        elif np.nonzero(part)[0].min() >= top + (bottom - top) * 0.8:  # one wholly at the feet: red-brown boots
            lab[part] = KEEP
    for x0, y0, x1, y1 in NOT_HAIR.get(look, []):  # weapon parts drawn in the hair's colours
        box = lab[y0:y1, x0:x1]
        box[box == HAIR_L] = KEEP
    return lab


def shifted(m: np.ndarray, dy: int, dx: int) -> np.ndarray:
    """a mask moved by (dy, dx), empty where it moved in from outside"""
    out = np.zeros_like(m)
    h, w = m.shape
    out[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return out


def head_move(prev: np.ndarray, cur: np.ndarray, hair: np.ndarray, reach: int = 24) -> tuple[int, int]:
    """how far the head moved between two frames: the shift that best lays last frame's head (the hair and 6 px around)
    on this frame's pixels"""
    ys, xs = np.nonzero(hair)
    if not len(ys):
        return 0, 0
    h, w = hair.shape
    y0, y1, x0, x1 = max(ys.min() - 6, 0), min(ys.max() + 7, h), max(xs.min() - 6, 0), min(xs.max() + 7, w)
    tpl = prev[y0:y1, x0:x1].astype(int)
    on = tpl[..., 3] > 0
    best, move = -1, (0, 0)
    for dy in range(-reach, reach + 1, 2):
        for dx in range(-reach, reach + 1, 2):
            a0, a1, b0, b1 = y0 + dy, y1 + dy, x0 + dx, x1 + dx
            if a0 < 0 or b0 < 0 or a1 > h or b1 > w:
                continue
            win = cur[a0:a1, b0:b1].astype(int)
            score = (on & (win[..., 3] > 0) & (np.abs(win[..., :3] - tpl[..., :3]).sum(-1) < 60)).sum() - 0.02 * (dy * dy + dx * dx)
            if score > best:
                best, move = score, (dy, dx)
    return move


def grow_dark(lab: np.ndarray, rgba: np.ndarray, depth: int) -> np.ndarray:
    """hair spreads up to `depth` px into touching dark navy / plum shades that are not sorted yet (not black outlines,
    not next to skin)"""
    if not depth or not (lab == HAIR_L).any():
        return lab
    px = rgba.astype(float) / 255
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    mx, mn = px[..., :3].max(-1), px[..., :3].min(-1)
    li = (mx + mn) / 2
    d = np.where(mx > mn, mx - mn, 1)
    hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    sat = np.where(mx > mn, (mx - mn) / np.where(li > 0.5, 2 - mx - mn, np.maximum(mx + mn, 1e-6)), 0)
    skin = (hue >= 15) & (hue <= 50) & (li > 0.55) & (sat > 0.4)
    near_face = ndimage.binary_dilation(skin, iterations=3)  # eyes and face lines stay as they are
    dark = (rgba[..., 3] > 0) & (lab == KEEP) & (li >= 0.08) & (li < 0.42) & (hue >= 225) & (hue <= 345) & ~near_face
    hair = lab == HAIR_L
    for _ in range(depth):
        hair = hair | (ndimage.binary_dilation(hair, structure=np.ones((3, 3))) & dark)
    out = lab.copy()
    out[hair] = HAIR_L
    return out


def grow_robe(lab: np.ndarray, rgba: np.ndarray, depth: int = 3) -> np.ndarray:
    """the robe spreads up to `depth` px into its own deep navy shadow (darker than the robe colours, e.g. a crouch)"""
    if not (lab == CLOTHES).any():
        return lab
    px = rgba.astype(float) / 255
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    mx, mn = px[..., :3].max(-1), px[..., :3].min(-1)
    li = (mx + mn) / 2
    d = np.where(mx > mn, mx - mn, 1)
    hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    dark = (rgba[..., 3] > 0) & (lab == KEEP) & (li >= 0.08) & (li < 0.19) & (hue >= 215) & (hue <= 260)
    robe = lab == CLOTHES
    for _ in range(depth):
        robe = robe | (ndimage.binary_dilation(robe, structure=np.ones((3, 3))) & dark)
    out = lab.copy()
    out[robe] = CLOTHES
    return out


def follow(prev_lab: np.ndarray, prev_fam: np.ndarray, fam: np.ndarray, prev_px: np.ndarray, px: np.ndarray) -> np.ndarray:
    """a frame's sorts from the frame before: each family pixel takes the nearest same-family pixel's sort"""
    lab = np.zeros_like(fam)
    # hair: nearer to last frame's hair than to last frame's other hair-coloured pixels (a little in favour of hair, so it
    # does not wear away frame by frame)
    here = fam == HAIR_L
    if here.any() and (prev_lab == HAIR_L).any():
        dy, dx = head_move(prev_px, px, prev_lab == HAIR_L)  # where last frame's hair is now (the head drops when fainting)
        d_hair = ndimage.distance_transform_edt(~shifted(prev_lab == HAIR_L, dy, dx))
        other = shifted((prev_fam == HAIR_L) & (prev_lab != HAIR_L), dy, dx)
        d_other = ndimage.distance_transform_edt(~other) if other.any() else np.full(fam.shape, 1e9)
        hair = here & (d_hair <= HAIR_RADIUS) & (d_hair <= d_other + BIAS)
        lab[hair] = HAIR_L
        lab[hair & ~blobby(hair)] = KEEP  # a staff or handle passing through the hair stays itself
    # robe blue is only ever the robe or a thin steel edge, so each frame decides that itself: carrying a blade's KEEP
    # from frame to frame let it eat the robe as the blades swept across it (the two daggers)
    lab[fam == CLOTHES] = CLOTHES
    thin_steel(lab, fam)
    for f in (CAPE,):
        here = fam == f
        if not here.any():
            continue
        src = prev_fam == f
        if not src.any():
            lab[here] = KEEP if f == HAIR_L else f
            continue
        dist, (iy, ix) = ndimage.distance_transform_edt(~src, return_indices=True)
        got = prev_lab[iy, ix]
        far = dist > RADIUS
        lab[here & ~far] = got[here & ~far]
        lab[here & far] = KEEP if f == HAIR_L else f
    return lab


def thin_steel(lab: np.ndarray, fam: np.ndarray) -> None:
    """thin robe-coloured lines away from the robe are a blade's steel edge: they stay as they are (in place)"""
    comp, n = ndimage.label(fam == CLOTHES, structure=np.ones((3, 3)))
    for i in range(1, n + 1):
        part = comp == i
        if part.sum() < 40 and not blobby(part).any():
            lab[part] = KEEP


def blobby(m: np.ndarray) -> np.ndarray:
    """the parts of a mask that are blobs (hair), not thin lines (a staff, a bow string), plus 2 px around them"""
    return m & ndimage.binary_dilation(ndimage.binary_opening(m, structure=np.ones((3, 3))), iterations=3)


def to_img(lab: np.ndarray) -> Image.Image:
    v = np.zeros(lab.shape, np.uint8)
    for k, val in VALUE.items():
        v[lab == k] = val
    return Image.fromarray(v, 'L')


def preview(rgba: np.ndarray, lab: np.ndarray) -> Image.Image:
    tint = {HAIR_L: (255, 0, 255), CLOTHES: (0, 255, 0), CAPE: (0, 200, 255)}
    out = rgba.copy()
    for k, c in tint.items():
        m = lab == k
        out[m, :3] = (out[m, :3] * 0.3 + np.array(c) * 0.7).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def run(look: str, reg: dict, prev_path: str | None) -> dict:
    base = look.split('@')[0]
    hair = HAIR[base]
    still = np.array(Image.open(os.path.join(CHARS, file_of(look) + '.png')).convert('RGBA'))
    grow = DARK_GROW.get(base, 0)
    lab0 = grow_robe(grow_dark(still_labels(still, hair, look), still, grow), still)
    os.makedirs(os.path.join(CHARS, 'mask', 'anim'), exist_ok=True)
    to_img(lab0).save(os.path.join(CHARS, 'mask', file_of(look) + '.png'), optimize=True)
    shown = [preview(still, lab0)]
    a = reg.get(look)
    if a:
        sheet = np.array(Image.open(os.path.join(CHARS, 'anim', file_of(look) + '.png')).convert('RGBA'))
        F, cols = a['frame'], a['cols']
        out = np.zeros(sheet.shape[:2], np.uint8)
        off = (F - STILL) // 2
        fam0 = np.zeros((F, F), np.uint8)
        start0 = np.zeros((F, F), np.uint8)
        fam0[off:off + STILL, off:off + STILL] = families(still, hair)
        start0[off:off + STILL, off:off + STILL] = lab0
        still0 = np.zeros((F, F, 4), np.uint8)
        still0[off:off + STILL, off:off + STILL] = still
        for pose, (start, n, *_r) in a['poses'].items():
            pl, pf, pp = start0, fam0, still0
            for i in range(start, start + n):
                y, x = (i // cols) * F, (i % cols) * F
                fr = sheet[y:y + F, x:x + F]
                fam = families(fr, hair)
                lab = grow_robe(grow_dark(follow(pl, pf, fam, pp, fr), fr, grow), fr)
                out[y:y + F, x:x + F] = lab
                # a flash frame (a spell lighting the whole body) loses most hair colours: the next frame follows the
                # last frame that still had its hair instead
                if (lab == HAIR_L).sum() >= 0.5 * (pl == HAIR_L).sum():
                    pl, pf, pp = lab, fam, fr
                if i in (start + n // 2,):
                    shown.append(preview(fr, lab))
        to_img(out).save(os.path.join(CHARS, 'mask', 'anim', file_of(look) + '.png'), optimize=True)
    if prev_path:
        w = sum(s.width for s in shown)
        img = Image.new('RGBA', (w, max(s.height for s in shown)), (235, 230, 215, 255))
        x = 0
        for s in shown:
            img.alpha_composite(s, (x, 0))
            x += s.width
        img.resize((img.width * 2, img.height * 2), Image.NEAREST).save(prev_path)
    return {'anim': bool(a)}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--id', help='one look (default: all)')
    ap.add_argument('--preview', help='write a picture of the sorting (magenta hair, green robe, cyan cape)')
    a = ap.parse_args()
    reg = json.load(open(ANIM_REG, encoding='utf-8')) if os.path.exists(ANIM_REG) else {}
    done = {}
    for look in ([a.id] if a.id else looks()):
        if not os.path.exists(os.path.join(CHARS, file_of(look) + '.png')):
            continue
        done[look] = run(look, reg, a.preview)
        print(look, 'mask', '+ frames' if done[look]['anim'] else '')
    if a.id:
        return
    lines = ['/* Generated by tools/art-gen/hero_masks.py: hero looks with colour masks (assets/chars/mask/<file>.png, and',
             '   mask/anim/<file>.png for the frame sheet when anim is true). Mask values: 85 hair, 170 clothes, 255 cape. */',
             'export const HERO_MASKS: Record<string, { anim: boolean }> = {']
    lines += [f"  '{k}': {{ anim: {str(v['anim']).lower()} }}," for k, v in done.items()]
    lines.append('};\n')
    open(os.path.join(ROOT, 'src', 'ui', 'hero-masks.ts'), 'w', encoding='utf-8').write('\n'.join(lines))


if __name__ == '__main__':
    main()
