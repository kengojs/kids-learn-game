"""Make the lossless WebP copies of the character art the game downloads (design/ASSETS.md, "WebP copies").

The PNG files stay the art source: every art-gen script keeps writing and reading PNG. The game fetches the WebP copy
next to each PNG instead (about a fifth of the size, the same pixels: lossless, `exact` keeps the colour of see-through
pixels the colour masks read). The web build drops the PNGs that have a copy (vite.config.ts), so the server and the
Android app carry only the WebP.

Folders: public/assets/chars (stills, anim/ frame sheets, mask/ colour masks) and public/assets/looks (outfit strips).
Only PNGs that changed since their copy was made are converted again (sha1 in webp-manifest.json, next to this
script); copies whose PNG is gone are removed. tests/unit/webp-copies.test.ts fails when a copy is missing or stale.

Usage (after exporting new art, before committing):  python tools/art-gen/to_webp.py   [--check] [--force]
"""
import argparse
import hashlib
import io
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'public'
FOLDERS = ['assets/chars', 'assets/looks']
MANIFEST = Path(__file__).with_name('webp-manifest.json')


def sha1(p: Path) -> str:
    return hashlib.sha1(p.read_bytes()).hexdigest()


def convert(png: str) -> str:
    """write <name>.webp next to the PNG (lossless, identical RGBA), checking the pixels came back the same"""
    src = Path(png)
    im = Image.open(src)
    im.load()
    rgba = im.convert('RGBA')
    buf = io.BytesIO()
    rgba.save(buf, 'WEBP', lossless=True, method=6, exact=True, quality=100)
    back = Image.open(io.BytesIO(buf.getvalue())).convert('RGBA')
    if back.tobytes() != rgba.tobytes():
        raise RuntimeError(f'{src}: the WebP copy does not give the same pixels')
    src.with_suffix('.webp').write_bytes(buf.getvalue())
    return png


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true', help='only report missing or stale copies (exit 1 if any)')
    ap.add_argument('--force', action='store_true', help='convert every PNG again')
    a = ap.parse_args()

    old = json.loads(MANIFEST.read_text(encoding='utf-8')) if MANIFEST.exists() else {}
    pngs = sorted(p for f in FOLDERS for p in (PUBLIC / f).rglob('*.png'))
    rel = lambda p: p.relative_to(PUBLIC).as_posix()
    hashes = {rel(p): sha1(p) for p in pngs}
    todo = [p for p in pngs if a.force or old.get(rel(p)) != hashes[rel(p)] or not p.with_suffix('.webp').exists()]
    orphans = [w for f in FOLDERS for w in (PUBLIC / f).rglob('*.webp') if not w.with_suffix('.png').exists()]

    if a.check:
        for p in todo: print('stale or missing:', rel(p).replace('.png', '.webp'))
        for w in orphans: print('no PNG for:', rel(w))
        return 1 if todo or orphans else 0

    for w in orphans:
        w.unlink()
        print('removed', rel(w))
    if todo:
        with ProcessPoolExecutor() as ex:
            for i, done in enumerate(ex.map(convert, [str(p) for p in todo], chunksize=4), 1):
                if i % 50 == 0 or i == len(todo): print(f'{i}/{len(todo)}', rel(Path(done)))
    MANIFEST.write_text(json.dumps(hashes, indent=0, sort_keys=True) + '\n', encoding='utf-8', newline='\n')
    png_mb = sum(p.stat().st_size for p in pngs) / 1e6
    webp_mb = sum(p.with_suffix('.webp').stat().st_size for p in pngs) / 1e6
    print(f'{len(pngs)} pictures: PNG {png_mb:.1f} MB -> WebP {webp_mb:.1f} MB ({len(todo)} converted now)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
