"""Put a PixelLab character (pixellab_gen.py output) into the game with its real animation frames.

Writes, for one character id:
  public/assets/chars/<id>.png        the still (128 x 128, feet near the bottom edge like the other HD art)
  public/assets/chars/anim/<id>.png   every pose's frames in one grid sheet (FRAME x FRAME cells, COLS per row,
                                      so the texture stays far below the 4096 px limit of phones)
and records the character in tools/art-gen/pixellab-anim.json, from which src/ui/chars-anim.ts is regenerated
(ui/pixel.ts plays those frames instead of the shifted-pixel poses it makes for the other characters).

PixelLab's v3 animation frames are 160 x 160 with the 128 x 128 still centred in them (16 px margin), at the same
pixel scale, so the still and the frames line up when both are drawn centred.

usage:
  python tools/art-gen/export_pixellab_anim.py --id leaf_star_fox --src tools/art-gen/out/pixellab/pet_test_v3 \
      --rel 0.6 --poses idle=idle2:8,walk=walk2:12,attack=attack2:18:5,cast=cast:16:10,hit=hurt:18

Each pose is pose=folder:fps[:impact]. impact = the frame (from 0) where the blow lands or the spell leaves; the battle
waits for it before the hit or the spell effect (ui/actor.ts act). Without it the battle takes a bit past half way.
A die pose (fainting, held on its last frame) is optional; without it the fall is a code motion.

A monster or hero animated from its own game picture (pixellab_gen.py --animate-image, 192 x 192 frames) passes that
picture as --still; the frame size is read from the frame files:
  python tools/art-gen/export_pixellab_anim.py --id angry_bunny --src tools/art-gen/out/pixellab/angry_bunny \
      --still public/assets/chars/angry_bunny.png --rel 1 --poses idle=idle:8,attack=attack:16:7,hit=hit:16,die=die:12
"""
from __future__ import annotations

import argparse
import glob
import json
import os

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REGISTRY = os.path.join(os.path.dirname(__file__), 'pixellab-anim.json')
STILL, COLS = 128, 8  # frames: 160 from a PixelLab character, the --canvas (192) from --animate-image
POSES = ('idle', 'walk', 'attack', 'cast', 'hit', 'die')


def shifted(img: Image.Image, dy: int) -> Image.Image:
    """the same picture moved dy px down (transparent above), same size"""
    out = Image.new('RGBA', img.size, (0, 0, 0, 0))
    out.alpha_composite(img.convert('RGBA'), (0, dy))
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--id', required=True, help="sprite / pet id (e.g. hero@sword, hero:avatar_02)")
    ap.add_argument('--src', required=True, help='character folder from pixellab_gen.py (<dir>.png, anim/<name>/)')
    ap.add_argument('--dir', default='east', help='direction drawn (east = faces right)')
    ap.add_argument('--rel', type=float, default=0.6, help="height relative to the hero (the pets are 0.55-0.8)")
    ap.add_argument('--poses', required=True, help='pose=folder:fps[:impact],...  poses: ' + ', '.join(POSES))
    ap.add_argument('--shift', type=int, default=None, help='px to move down (default: feet to 2 px above the edge; 0 with --still)')
    ap.add_argument('--still', default=None, help='the still to use instead of <src>/<dir>.png: the game picture that '
                    '--animate-image animated (e.g. public/assets/chars/angry_bunny.png); kept where it is by default')
    a = ap.parse_args()

    still = Image.open(a.still or os.path.join(a.src, f'{a.dir}.png')).convert('RGBA')
    assert still.size == (STILL, STILL), still.size
    dy = a.shift if a.shift is not None else 0 if a.still else STILL - 2 - still.getbbox()[3]

    frames: list[Image.Image] = []
    FRAME = 0  # every frame the same square size, the still centred in it at the same pixel scale
    poses: dict[str, list[int]] = {}
    for part in a.poses.split(','):
        pose, rest = part.split('=')
        folder, fps, *impact = rest.split(':')
        assert pose in POSES, pose
        files = sorted(glob.glob(os.path.join(a.src, 'anim', folder, f'{a.dir}_*.png')))
        assert files, f'no frames in anim/{folder}'
        start = len(frames)
        for f in files:
            im = Image.open(f).convert('RGBA')
            FRAME = FRAME or im.width
            assert im.size == (FRAME, FRAME), (f, im.size)
            frames.append(shifted(im, dy))
        poses[pose] = [start, len(files), int(fps)] + ([int(impact[0])] if impact else [])

    rows = (len(frames) + COLS - 1) // COLS
    sheet = Image.new('RGBA', (COLS * FRAME, rows * FRAME), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.alpha_composite(f, ((i % COLS) * FRAME, (i // COLS) * FRAME))
    os.makedirs(os.path.join(ROOT, 'public', 'assets', 'chars', 'anim'), exist_ok=True)
    fname = a.id.replace(':', '_')  # 'hero:avatar_02' -> hero_avatar_02.png (ui/pixel.ts artFile)
    target = os.path.join(ROOT, 'public', 'assets', 'chars', f'{fname}.png')
    if dy or not a.still or os.path.abspath(a.still) != os.path.abspath(target):  # the game's own still, unmoved: leave it
        shifted(still, dy).save(target, optimize=True)
    sheet.save(os.path.join(ROOT, 'public', 'assets', 'chars', 'anim', f'{fname}.png'), optimize=True)

    reg = json.load(open(REGISTRY, encoding='utf-8')) if os.path.exists(REGISTRY) else {}
    reg[a.id] = {'rel': a.rel, 'left': a.dir in ('west', 'south-west', 'north-west'), 'frame': FRAME, 'cols': COLS,
                 'poses': poses, 'src': os.path.relpath(a.src, ROOT).replace('\\', '/')}
    json.dump(reg, open(REGISTRY, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)

    lines = ['/* Generated by tools/art-gen/export_pixellab_anim.py from tools/art-gen/pixellab-anim.json: characters made with',
             '   PixelLab that have real animation frames. Each one has a still (assets/chars/<id>.png, joined into CHARS_HD',
             '   by ui/pixel.ts) and a grid sheet of frames (assets/chars/anim/<id>.png, `frame` px cells, `cols` per row).',
             '   poses: pose -> [first frame, frame count, frames per second, impact frame?]; idle and walk loop, die holds',
             '   its last frame, the others play once. impact = the frame (from the pose\'s first) where the blow lands or',
             '   the spell leaves (ui/actor.ts act). */',
             'export const CHARS_ANIM: Record<string, { rel: number; left: boolean; frame: number; cols: number;'
             ' poses: Partial<Record<\'idle\' | \'walk\' | \'attack\' | \'cast\' | \'hit\' | \'die\', [number, number, number, number?]>> }> = {']
    for cid, e in reg.items():
        ps = ', '.join(f'{p}: [{", ".join(str(x) for x in v)}]' for p, v in e['poses'].items())
        lines.append(f"  '{cid}': {{ rel: {e['rel']}, left: {str(e['left']).lower()}, frame: {e['frame']}, cols: {e['cols']}, poses: {{ {ps} }} }},")
    lines.append('};\n')
    open(os.path.join(ROOT, 'src', 'ui', 'chars-anim.ts'), 'w', encoding='utf-8').write('\n'.join(lines))
    print(f'{a.id}: {len(frames)} frames, sheet {sheet.size}, moved down {dy} px; poses {poses}')


if __name__ == '__main__':
    main()
