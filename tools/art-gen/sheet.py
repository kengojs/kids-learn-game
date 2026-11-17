"""All finished sprites (out/*-256.png) on one sheet with their names: python sheet.py [out.png] [--cols 8]"""
import glob, os, sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
dst = next((a for a in sys.argv[1:] if a.endswith('.png')), os.path.join(HERE, 'out', '_sheet.png'))
cols = int(sys.argv[sys.argv.index('--cols') + 1]) if '--cols' in sys.argv else 8
files = sorted(f for f in glob.glob(os.path.join(HERE, 'out', '*-256.png')))
cell, lab = 256, 18
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cell, rows * (cell + lab)), (143, 209, 138))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    x, y = (i % cols) * cell, (i // cols) * (cell + lab)
    im = Image.open(f).convert('RGBA')
    sheet.paste(im, (x, y), im)
    d.text((x + 6, y + cell + 2), os.path.basename(f)[:-8], fill=(40, 30, 20))
sheet.save(dst)
print(dst, len(files), 'sprites')
