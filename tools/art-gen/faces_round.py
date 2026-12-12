"""头像 (2026-12-12): cut the picked tela portraits round for the game, and draw a review sheet.

    python tools/art-gen/faces_round.py sheet            # review sheet of every draft -> production/qa/evidence/faces/drafts.png
    python tools/art-gen/faces_round.py cut [--pick id=seed,...]   # round 192 px PNGs -> public/assets/faces/<id>.png

Drafts live in tools/art-gen/out/comfyui/faces/<id>/ (comfyui_gen.py draft --png, seeds 11 and 12). The default pick
is seed 11; --pick overrides one face at a time. The list of faces is tools/art-gen/prompts/faces/faces.json.
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DRAFTS = ROOT / "tools/art-gen/out/comfyui/faces"
FACES = json.loads((ROOT / "tools/art-gen/prompts/faces/faces.json").read_text(encoding="utf-8"))
OUT = ROOT / "public/assets/faces"
EVIDENCE = ROOT / "production/qa/evidence/faces"
SIZE = 192


def draft(fid: str, seed: str) -> Path | None:
    """the draft picture for one face and seed (PNG if fetched, else the webp preview)"""
    for p in sorted((DRAFTS / fid).glob(f"*{seed}.png")) + sorted((DRAFTS / fid).glob(f"*{seed}.webp")):
        return p
    return None


def round_cut(src: Path, size: int = SIZE) -> Image.Image:
    """centre square crop, scaled to `size`, outside of the circle made clear (smooth edge from a 4x mask)"""
    im = Image.open(src).convert("RGBA")
    s = min(im.size)
    im = im.crop(((im.width - s) // 2, (im.height - s) // 2, (im.width + s) // 2, (im.height + s) // 2))
    im = im.resize((size, size), Image.LANCZOS)
    big = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(big).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    im.putalpha(big.resize((size, size), Image.LANCZOS))
    return im


def sheet() -> None:
    """two columns per face (seed 11, seed 12), name under each, white background"""
    cell, cols = 200, 8
    rows = (len(FACES) * 2 + cols - 1) // cols
    out = Image.new("RGB", (cols * cell, rows * (cell + 24)), "white")
    d = ImageDraw.Draw(out)
    try:
        font = ImageFont.truetype("msyh.ttc", 16)
    except OSError:
        font = ImageFont.load_default()
    i = 0
    for f in FACES:
        for seed in ("11", "12"):
            p = draft(f["id"], seed)
            x, y = (i % cols) * cell, (i // cols) * (cell + 24)
            if p:
                out.paste(round_cut(p, cell - 10), (x + 5, y + 5), round_cut(p, cell - 10))
            d.text((x + 8, y + cell), f"{f['name']} {seed}", fill="black", font=font)
            i += 1
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    out.save(EVIDENCE / "drafts.png")
    print("sheet:", EVIDENCE / "drafts.png")


def cut(picks: dict[str, str]) -> None:
    """write every face's round PNG, and a sheet of the finished set"""
    OUT.mkdir(parents=True, exist_ok=True)
    done = []
    for f in FACES:
        p = draft(f["id"], picks.get(f["id"], "11"))
        if not p:
            print("missing draft:", f["id"])
            continue
        round_cut(p).save(OUT / f"{f['id']}.png", optimize=True)
        done.append(f)
    cols, cell = 8, SIZE
    rows = (len(done) + cols - 1) // cols
    s = Image.new("RGBA", (cols * cell, rows * cell), (250, 246, 236, 255))
    for i, f in enumerate(done):
        im = Image.open(OUT / f"{f['id']}.png")
        s.alpha_composite(im, ((i % cols) * cell, (i // cols) * cell))
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    s.save(EVIDENCE / "faces.png")
    print(f"cut {len(done)} faces -> {OUT}; sheet {EVIDENCE / 'faces.png'}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["sheet", "cut"])
    ap.add_argument("--pick", default="", help="id=seed,id=seed")
    a = ap.parse_args()
    if a.cmd == "sheet":
        sheet()
    else:
        cut(dict(x.split("=") for x in a.pick.split(",") if x))
