"""Contact sheet: python -I sheet.py <dir> <glob> <out.png> [cell_px]"""
import sys, glob, os
from PIL import Image, ImageDraw
d, pat, out = sys.argv[1], sys.argv[2], sys.argv[3]
cell = int(sys.argv[4]) if len(sys.argv) > 4 else 384
fs = sorted(glob.glob(os.path.join(d, pat)))
cols = min(len(fs), 4 if cell <= 300 else 3)
rows = (len(fs) + cols - 1) // cols
sheet = Image.new('RGB', (cell * cols, (cell + 16) * rows), (200, 200, 200))
for i, f in enumerate(fs):
    im = Image.open(f).convert('RGBA')
    im.thumbnail((cell, cell), Image.LANCZOS)
    bg = Image.new('RGBA', im.size, (235, 228, 210, 255)); bg.alpha_composite(im)
    x, y = (i % cols) * cell, (i // cols) * (cell + 16)
    sheet.paste(bg.convert('RGB'), (x, y + 16))
    ImageDraw.Draw(sheet).text((x + 4, y + 2), os.path.basename(f), fill=(0, 0, 0))
sheet.save(os.path.join(d, out))
