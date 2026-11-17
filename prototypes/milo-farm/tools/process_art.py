"""Turn AI-generated character/scene images into app-ready assets.

For every image in art/raw/ (png/jpg/webp):
  1. remove the background: keep it if the image is already transparent, flood
     a plain white page from the edges (outlined drawings), else use rembg
  2. trim empty space, pad to a square, resize to 512 px  -> art/cutout/<name>.png
  3. trace to a flat-colour SVG with vtracer                -> art/svg/<name>.svg
     (import the SVG into Rive to split it into parts and rig it)

Already-processed files are skipped unless --force is given.

Usage:
  ~/.venvs/milo-tts/Scripts/python tools/process_art.py [--force] [--no-svg] [--size 512]
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAW, CUT, SVG = Path("art/raw"), Path("art/cutout"), Path("art/svg")
EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def white_border(img, share=0.9):
    """True when the image edge is almost all near-white, i.e. an outlined drawing on a white page."""
    rgb = np.asarray(img.convert("RGB")).astype(np.int16)
    edge = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    return (edge.min(axis=1) > 225).mean() >= share


def flood_cutout(img, white=228, grow_light=200):
    """Remove the white background by flooding from the image edges.

    Only white connected to the border is removed, so white areas enclosed by
    the outline (a cat's chest, a cow's body) stay. A thin light halo along the
    outline is also removed and the edge is softened by one pixel.
    """
    rgb = np.asarray(img.convert("RGB")).astype(np.int16)
    lo = rgb.min(axis=2)
    mask = Image.fromarray(np.where(lo > white, 255, 0).astype(np.uint8), "L").copy()  # copy: floodfill is a no-op on array-backed images
    w, h = mask.size
    seeds = [(x, y) for x in range(0, w, 8) for y in (0, h - 1)] + [(x, y) for y in range(0, h, 8) for x in (0, w - 1)]
    for s in seeds:
        if mask.getpixel(s) == 255:
            ImageDraw.floodfill(mask, s, 128)
    bg = np.asarray(mask) == 128
    light = lo > grow_light
    for _ in range(2):  # eat the anti-aliased halo between outline and page
        grown = bg.copy()
        grown[1:] |= bg[:-1]; grown[:-1] |= bg[1:]; grown[:, 1:] |= bg[:, :-1]; grown[:, :-1] |= bg[:, 1:]
        bg = grown & (light | bg)
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(0.7))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def already_transparent(img, min_share=0.05):
    """True when at least 5% of pixels are see-through, i.e. the background was removed upstream."""
    hist = img.getchannel("A").histogram()
    return sum(hist[:16]) / (img.width * img.height) >= min_share


def square(img, size, margin=0.06):
    bbox = img.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox:
        img = img.crop(bbox)
    side = int(max(img.size) * (1 + margin * 2))
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(img, ((side - img.width) // 2, (side - img.height) // 2), img)
    return canvas.resize((size, size), Image.LANCZOS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--no-svg", action="store_true")
    ap.add_argument("--size", type=int, default=512)
    ap.add_argument("--model", default="isnet-general-use", help="rembg model for photos/scenes, e.g. isnet-general-use or birefnet-general")
    ap.add_argument("--colors", type=int, default=16, help="palette size before tracing; fewer = fewer shapes, less detail")
    ap.add_argument("--method", choices=["auto", "flood", "model"], default="auto",
                    help="auto: flood white pages (outlined drawings), use the model otherwise")
    args = ap.parse_args()

    files = sorted(p for p in RAW.glob("*") if p.suffix.lower() in EXTS)
    if not files:
        print(f"no images in {RAW}/ - put generated pictures there first")
        return
    CUT.mkdir(parents=True, exist_ok=True)
    SVG.mkdir(parents=True, exist_ok=True)

    session = None

    for src in files:
        cut = CUT / (src.stem + ".png")
        if not cut.exists() or args.force:
            with Image.open(src) as im:
                im = im.convert("RGBA")
            if already_transparent(im):
                out, how = im, "kept alpha"  # e.g. ChatGPT export with a transparent background
            elif args.method in ("auto", "flood") and (args.method == "flood" or white_border(im)):
                out, how = flood_cutout(im), "white page flooded"
            else:
                if session is None:
                    from rembg import new_session  # imported late: loads the model
                    session = new_session(args.model)
                from rembg import remove
                out, how = remove(im, session=session), "bg removed"
            square(out, args.size).save(cut)
            print(f"cutout  {src.name} -> {cut} ({how})")
        if args.no_svg:
            continue
        svg = SVG / (src.stem + ".svg")
        if not svg.exists() or args.force:
            trace_svg(cut, svg, args.colors)
            text = svg.read_text(encoding="utf-8")
            print(f"svg     {cut.name} -> {svg} ({text.count('<path')} shapes)")


def trace_svg(cut, svg, colors=16):
    """Trace a cutout to a flat SVG with few shapes, so it can be split and rigged in Rive.

    Tracing the raw cutout gives ~500 shapes (every anti-aliased edge becomes a
    sliver). Reducing the picture to a small palette and a hard edge first brings
    that down to ~30-40 while keeping small details like eyes and the scarf.
    Octree keeps small colour areas that median-cut merges away.
    """
    import tempfile
    import vtracer
    with Image.open(cut) as im:
        im = im.convert("RGBA")
    alpha = im.getchannel("A").point(lambda v: 255 if v > 128 else 0)
    flat = im.convert("RGB").quantize(colors, method=Image.Quantize.FASTOCTREE).convert("RGBA")
    flat.putalpha(alpha)
    with tempfile.TemporaryDirectory() as tmp:
        tmp_png = Path(tmp) / "flat.png"
        flat.save(tmp_png)
        vtracer.convert_image_to_svg_py(str(tmp_png), str(svg), colormode="color", hierarchical="stacked",
                                        mode="spline", filter_speckle=10, color_precision=8,
                                        layer_difference=8, corner_threshold=60, path_precision=2)


if __name__ == "__main__":
    main()
