"""Fit the snapped gem stills (public/assets/gems/*.png) into one 128 px icon size per grade: crop to the stone,
scale (nearest) so the longer side is 80 / 98 / 116 px for grade 1 / 2 / 3, centre. Run after comfyui_gen.py snap."""
import glob, re
from PIL import Image

SIDE = {1: 80, 2: 98, 3: 116}
for f in glob.glob('public/assets/gems/*.png'):
    im = Image.open(f).convert('RGBA')
    box = im.getbbox()
    if not box:
        continue
    im = im.crop(box)
    lv = int(re.search(r'_(\d)\.png$', f).group(1))
    k = SIDE[lv] / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.NEAREST)
    out = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
    out.alpha_composite(im, ((128 - im.width) // 2, (128 - im.height) // 2))
    out.save(f)
    print(f, im.size)
