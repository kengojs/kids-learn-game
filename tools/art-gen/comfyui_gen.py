"""Make pixel-art sprites and action keyframes with a ComfyUI server (MiniMax H3 Image).

Trial tool (2026-12-10). The project's rule is still: new characters, pets, monsters and
animation are made with PixelLab (pixellab_gen.py, pixellab-workflow.md). Use this one only
when the user asks for ComfyUI.

The server defaults to the LAN machine; override with --host or the COMFYUI_URL env var.
Every generated picture gets a matching .json record (prompt, seed, size, workflow, timing)
so it can be made again. Previews are fetched as webp (the LAN link is slow); add --png for
the full PNG.

Workflow (production/qa/evidence/comfyui/snore_clock_v5/README.md):
  1. draft  : 1024 px text-to-image, several seeds, pick one
  2. edit   : the picked draft as <Picture 1>, one prompt per pose -> action keyframes
  3. anim   : snap all keyframes to one pixel grid and palette -> 192 px frames, strips, GIFs
  (snap   : one picture -> 128 px still; refine: img2img to 2048, optional, softens pixels)

Usage:
    python tools/art-gen/comfyui_gen.py stats
    python tools/art-gen/comfyui_gen.py draft --prompt-file tools/art-gen/prompts/comfyui-snore_clock.txt \
        --seeds 101,102,103 --out tools/art-gen/out/comfyui/snore_clock
    python tools/art-gen/comfyui_gen.py edit --prompt-file tools/art-gen/prompts/comfyui-snore_clock.txt \
        --base-seed 305 --edits tools/art-gen/prompts/comfyui-snore_clock-edits.json \
        --names attack_strike,hit_recoil --seeds 11,12 --out tools/art-gen/out/comfyui/snore_clock
    python tools/art-gen/comfyui_gen.py anim --dir tools/art-gen/out/comfyui/snore_clock \
        --picks tools/art-gen/prompts/comfyui-snore_clock-picks.json
    python tools/art-gen/comfyui_gen.py snap draft_1024_305.webp still_128.png

Timing on the LAN server (RTX 5070 Ti 16 GB): the first run after a ComfyUI start loads the models,
about 5 minutes. With 103 GB RAM (2026-12-10 afternoon) the models then stay loaded: a draft takes
~7 s and an edit 15-33 s, even when the prompt changes. (With the earlier 34 GB RAM every new prompt
text reloaded the models, ~4 minutes, so all seeds of one prompt went in one call.)
The server must be started with --listen 0.0.0.0 --port 8188, or the LAN cannot reach it.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

HOST = os.environ.get("COMFYUI_URL", "http://192.168.11.144:8188")
UNET = "minimax_h3_image_pruned_int8_convrot.safetensors"
CLIP = "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors"
VAE = "minimax_h3_image_vae_fp16.safetensors"
SAMPLER = {"steps": 6, "cfg": 1.0, "sampler_name": "euler", "scheduler": "simple"}  # fixed by the distilled model
CLIENT = "yuling-comfyui-gen"


# ---------------------------------------------------------------- server

def _get(path: str, timeout: int = 30) -> bytes:
    """GET from the server, retrying: the LAN link drops now and then."""
    for attempt in range(8):
        try:
            return urllib.request.urlopen(HOST + path, timeout=timeout).read()
        except OSError as e:
            print(f"  retry {attempt + 1} ({type(e).__name__})", flush=True)
            time.sleep(5)
    sys.exit(f"ComfyUI unreachable: {HOST}{path}")


def _post(path: str, body: dict) -> dict:
    req = urllib.request.Request(HOST + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    for attempt in range(4):
        try:
            return json.load(urllib.request.urlopen(req, timeout=60))
        except urllib.error.HTTPError as e:
            sys.exit(f"ComfyUI refused the workflow: {e.read().decode(errors='replace')[:800]}")
        except OSError as e:
            print(f"  retry {attempt + 1} ({type(e).__name__})", flush=True)
            time.sleep(5)
    sys.exit("could not submit the workflow")


def run(graph: dict, label: str) -> tuple[str, float]:
    """Queue a workflow, wait for it, return (output filename, server seconds)."""
    pid = _post("/prompt", {"prompt": graph, "client_id": CLIENT})["prompt_id"]
    t0 = time.time()
    while True:
        h = json.loads(_get("/history/" + pid)).get(pid)
        if h and (h["status"].get("completed") or h["status"].get("status_str") == "error"):
            break
        time.sleep(3)
    if h["status"].get("status_str") == "error":
        err = next(m[1] for m in h["status"]["messages"] if m[0] == "execution_error")
        sys.exit(f"{label}: {err['node_type']} failed: {err['exception_message'][:400]}")
    ts = {m[0]: m[1].get("timestamp", 0) for m in h["status"]["messages"]}
    secs = (ts.get("execution_success", 0) - ts.get("execution_start", 0)) / 1000
    fn = [i for o in h["outputs"].values() for i in o.get("images", [])][-1]["filename"]
    print(f"{label}: {secs:.1f}s on server, {time.time() - t0:.0f}s wall", flush=True)
    return fn, secs


def fetch(fn: str, dest: Path, png: bool) -> None:
    """Download an output picture: webp preview, or the full PNG with png=True."""
    q = {"filename": fn, "type": "output", "subfolder": ""}
    if not png:
        q["preview"] = "webp;90"
    dest.write_bytes(_get("/view?" + urllib.parse.urlencode(q), timeout=900))


def save(fn: str, out: Path, stem: str, png: bool, record: dict) -> Path:
    """Fetch the picture(s) and write the .json record next to them."""
    out.mkdir(parents=True, exist_ok=True)
    dest = out / f"{stem}.webp"
    fetch(fn, dest, False)
    if png:
        fetch(fn, out / f"{stem}.png", True)
    (out / f"{stem}.json").write_text(json.dumps({**record, "server_file": fn, "host": HOST}, indent=1, ensure_ascii=False),
                                      encoding="utf-8")
    print(f"  -> {dest}", flush=True)
    return dest


# ---------------------------------------------------------------- graphs

def text_to_image(prompt: str, size: int, seed: int, prefix: str) -> dict:
    """The H3 Image text-to-image graph (node 8 = decoded picture)."""
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": UNET, "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": CLIP, "type": "minimax"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": VAE}},
        "5": {"class_type": "MiniMaxH3ImageConditioning",
              "inputs": {"clip": ["2", 0], "vae": ["3", 0], "width": size, "height": size, "prompt": prompt}},
        "6": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["5", 0]}},
        "7": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["5", 0], "negative": ["6", 0],
                                                   "latent_image": ["5", 1], "seed": seed, "denoise": 1.0, **SAMPLER}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["3", 0]}},
        "9": {"class_type": "SaveImage", "inputs": {"images": ["8", 0], "filename_prefix": prefix}},
    }


def add_edit(g: dict, text: str, size: int, seed: int, prefix: str) -> dict:
    """Edit node 8's picture as <Picture 1> (rebuilding the draft in-graph is free: ComfyUI caches it)."""
    g.pop("9", None)
    g.update({
        "20": {"class_type": "MiniMaxH3ImageConditioning",
               "inputs": {"clip": ["2", 0], "vae": ["3", 0], "width": size, "height": size, "prompt": text,
                          "images.image_1": ["8", 0]}},
        "21": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["20", 0]}},
        "22": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["20", 0], "negative": ["21", 0],
                                                    "latent_image": ["20", 1], "seed": seed, "denoise": 1.0, **SAMPLER}},
        "23": {"class_type": "VAEDecode", "inputs": {"samples": ["22", 0], "vae": ["3", 0]}},
        "24": {"class_type": "SaveImage", "inputs": {"images": ["23", 0], "filename_prefix": prefix}},
    })
    return g


def add_refine(g: dict, prompt: str, big: int, denoise: float, seed: int, prefix: str) -> dict:
    """Img2img: upscale node 8 (nearest) to big px and resample it with partial denoise."""
    g.pop("9", None)
    g.update({
        "10": {"class_type": "ImageScale", "inputs": {"image": ["8", 0], "upscale_method": "nearest-exact",
                                                      "width": big, "height": big, "crop": "disabled"}},
        "11": {"class_type": "VAEEncode", "inputs": {"pixels": ["10", 0], "vae": ["3", 0]}},
        "12": {"class_type": "MiniMaxH3ImageConditioning",
               "inputs": {"clip": ["2", 0], "vae": ["3", 0], "width": big, "height": big, "prompt": prompt}},
        "13": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["12", 0]}},
        "14": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["12", 0], "negative": ["13", 0],
                                                    "latent_image": ["11", 0], "seed": seed, "denoise": denoise, **SAMPLER}},
        "15": {"class_type": "VAEDecode", "inputs": {"samples": ["14", 0], "vae": ["3", 0]}},
        "16": {"class_type": "SaveImage", "inputs": {"images": ["15", 0], "filename_prefix": prefix}},
    })
    return g


# ---------------------------------------------------------------- pixel snapping

def background(rgb: np.ndarray) -> np.ndarray:
    """Mask of near-white pixels connected to the border (white inside the sprite stays)."""
    h, w, _ = rgb.shape
    white = (rgb.min(axis=2) >= 232) & ((rgb.max(axis=2) - rgb.min(axis=2)) <= 22)
    bg = np.zeros((h, w), bool)
    q = deque([(y, x) for x in range(w) for y in (0, h - 1)] + [(y, x) for y in range(h) for x in (0, w - 1)])
    while q:
        y, x = q.popleft()
        if bg[y, x] or not white[y, x]:
            continue
        bg[y, x] = True
        if x > 0: q.append((y, x - 1))
        if x < w - 1: q.append((y, x + 1))
        if y > 0: q.append((y - 1, x))
        if y < h - 1: q.append((y + 1, x))
    return bg


def _edges(rgb: np.ndarray, axis: int) -> np.ndarray:
    d = np.abs(np.diff(rgb, axis=axis)).sum(axis=2) > 60
    prof = d.sum(axis=1 - axis)
    return np.nonzero(prof > prof.mean() + prof.std())[0] + 1


def grid_period(rgb: np.ndarray) -> float:
    """Block size of a 'fake pixel art' render: the period the strong colour edges fall on."""
    gaps = np.concatenate([np.diff(_edges(rgb, a)) for a in (0, 1)])
    best, score = 8.0, -1.0
    for p in np.arange(4, 40, 0.25):
        g = gaps[gaps >= p * 0.75]
        s = np.exp(-((g / p - np.round(g / p)) ** 2) * 50).sum() / (1 + 0.02 * p)
        if s > score:
            best, score = float(p), s
    return best


def grid_origin(rgb: np.ndarray, p: float, axis: int) -> float:
    """Grid phase along an axis: circular mean of edge positions modulo the period."""
    ang = 2 * np.pi * (_edges(rgb, axis) % p) / p
    return float((np.angle(np.exp(1j * ang).mean()) % (2 * np.pi)) * p / (2 * np.pi))


def load_rgb(path: Path, size: int = 1024) -> np.ndarray:
    return np.asarray(Image.open(path).convert("RGB").resize((size, size), Image.NEAREST)).astype(np.int16)


def snap_cells(rgb: np.ndarray, p: float, ox: float, oy: float) -> Image.Image:
    """One output pixel per grid cell: median colour of the cell's centre, transparent on background."""
    bg = background(rgb)
    n = int((rgb.shape[0] - max(ox, oy)) // p)
    cells = np.zeros((n, n, 4), np.uint8)
    r = max(1, int(p * 0.25))
    for j in range(n):
        cy = int(oy + (j + 0.5) * p)
        for i in range(n):
            cx = int(ox + (i + 0.5) * p)
            sl = (slice(cy - r, cy + r + 1), slice(cx - r, cx + r + 1))
            if bg[sl].mean() > 0.5:
                continue
            cells[j, i, :3] = np.median(rgb[sl][~bg[sl]], axis=0)
            cells[j, i, 3] = 255
    return Image.fromarray(cells, "RGBA")


def family_palette(images: list[Image.Image], budget: dict[str, int]) -> Image.Image:
    """Palette built per colour family, so small accents (blue cap, teal hands, yellow arcs) survive."""
    px = np.concatenate([np.asarray(c)[np.asarray(c)[..., 3] > 0][:, :3] for c in images]).astype(np.uint8)
    h, s, v = np.asarray(Image.fromarray(px[None], "RGB").convert("HSV"))[0].astype(int).T
    groups = {
        "neutral": (s < 50) | (v < 45),
        "body": (s >= 50) & (v >= 45) & (h >= 14) & (h <= 45),
        "warm": (s >= 50) & (v >= 45) & ((h < 14) | (h > 220)),
        "accent": (s >= 50) & (v >= 45) & (h > 45) & (h <= 220),
    }
    pal: list[int] = []
    for g, m in groups.items():
        if not m.any():
            continue
        k = min(budget[g], len(np.unique(px[m], axis=0)))
        q = Image.fromarray(px[m][None], "RGB").quantize(colors=k, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        pal += q.getpalette()[: 3 * k]
    img = Image.new("P", (1, 1))
    img.putpalette(pal + pal[:3] * (256 - len(pal) // 3))
    return img


def to_palette(im: Image.Image, pal: Image.Image) -> Image.Image:
    a = im.getchannel("A")
    q = im.convert("RGB").quantize(palette=pal, dither=Image.Dither.NONE).convert("RGBA")
    q.putalpha(a)
    return q


def fit_still(cells: Image.Image, limit: int = 120) -> Image.Image:
    """Centre on a 128 canvas, feet 4 px up; shrink (nearest) only if it does not fit."""
    st = cells.crop(cells.getbbox())
    if st.height > limit or st.width > limit:
        s = min(limit / st.height, limit / st.width)
        st = st.resize((round(st.width * s), round(st.height * s)), Image.NEAREST)
    c = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    c.alpha_composite(st, ((128 - st.width) // 2, 124 - st.height))
    return c


BUDGET = {"neutral": 10, "body": 22, "warm": 6, "accent": 10}


# ---------------------------------------------------------------- commands

def read_prompt(a) -> str:
    text = a.prompt or Path(a.prompt_file).read_text(encoding="utf-8")
    return " ".join(text.split())


def seeds(s: str) -> list[int]:
    return [int(x) for x in s.split(",") if x.strip()]


def cmd_stats(a) -> None:
    st = json.loads(_get("/system_stats"))
    for d in st["devices"]:
        print(f"{d['name']}: {d['vram_free'] / 1e9:.1f} / {d['vram_total'] / 1e9:.1f} GB VRAM free")
    print(f"RAM free {st['system']['ram_free'] / 1e9:.1f} / {st['system']['ram_total'] / 1e9:.1f} GB, "
          f"ComfyUI {st['system']['comfyui_version']}")
    for folder in ("checkpoints", "diffusion_models", "text_encoders", "vae", "loras"):
        print(f"{folder}: {json.loads(_get('/models/' + folder))}")
    q = json.loads(_get("/queue"))
    print(f"queue: {len(q['queue_running'])} running, {len(q['queue_pending'])} pending")


def cmd_draft(a) -> None:
    prompt = read_prompt(a)
    for s in seeds(a.seeds):
        stem = f"draft_{a.size}_{s}"
        fn, secs = run(text_to_image(prompt, a.size, s, f"yuling_{stem}"), stem)
        save(fn, Path(a.out), stem, a.png, {"mode": "draft", "prompt": prompt, "size": a.size, "seed": s,
                                            "sampler": SAMPLER, "seconds": secs})


def cmd_edit(a) -> None:
    prompt = read_prompt(a)
    edits = json.loads(Path(a.edits).read_text(encoding="utf-8"))
    for name in (a.names.split(",") if a.names else list(edits)):
        for s in seeds(a.seeds):
            stem = f"{name}_{s}"
            g = add_edit(text_to_image(prompt, a.size, a.base_seed, "yuling_tmp"), edits[name], a.size, s, f"yuling_{stem}")
            fn, secs = run(g, stem)
            save(fn, Path(a.out), stem, a.png, {"mode": "edit", "base_prompt": prompt, "base_seed": a.base_seed,
                                                "edit": edits[name], "size": a.size, "seed": s, "seconds": secs})


def cmd_refine(a) -> None:
    prompt = read_prompt(a)
    stem = f"refine_{a.base_seed}_{a.big}_d{round(a.denoise * 100)}"
    g = add_refine(text_to_image(prompt, a.size, a.base_seed, "yuling_tmp"), prompt, a.big, a.denoise,
                   a.seed if a.seed is not None else a.base_seed, f"yuling_{stem}")
    fn, secs = run(g, stem)
    save(fn, Path(a.out), stem, a.png, {"mode": "refine", "prompt": prompt, "size": a.size, "base_seed": a.base_seed,
                                        "big": a.big, "denoise": a.denoise, "seconds": secs})


def cmd_snap(a) -> None:
    rgb = load_rgb(Path(a.src), Image.open(a.src).width)
    p = a.grid or grid_period(rgb)
    cells = snap_cells(rgb, p, grid_origin(rgb, p, 1), grid_origin(rgb, p, 0))
    still = fit_still(to_palette(cells, family_palette([cells], BUDGET)))
    still.save(a.out)
    bb = cells.getbbox()
    print(f"grid {p:.2f}px, sprite {bb[2] - bb[0]}x{bb[3] - bb[1]} cells -> {a.out}")


def cmd_anim(a) -> None:
    """picks.json: {"base": "draft_1024_305.webp", "grid": 7.75 (optional), "canvas": 192,
    "actions": {"attack": [["draft_1024_305.webp", 120], ["attack_windup_11.webp", 260, -6, 0], ...]}}
    Each frame: [file, milliseconds, optional dx, dy whole-body nudge in pixels]."""
    d = Path(a.dir)
    cfg = json.loads(Path(a.picks).read_text(encoding="utf-8"))
    canvas = cfg.get("canvas", 192)
    base = load_rgb(d / cfg["base"])
    p = cfg.get("grid") or grid_period(base)
    ox, oy = grid_origin(base, p, 1), grid_origin(base, p, 0)
    used = sorted({fr[0] for seq in cfg["actions"].values() for fr in seq} | {cfg["base"]})
    cells = {fn: snap_cells(load_rgb(d / fn), p, ox, oy) for fn in used}
    pal = family_palette(list(cells.values()), cfg.get("palette", BUDGET))
    frames_pal = {fn: to_palette(c, pal) for fn, c in cells.items()}
    bb = cells[cfg["base"]].getbbox()
    dx, dy = (canvas - (bb[2] - bb[0])) // 2 - bb[0], canvas - 6 - bb[3]
    out = d / "out"
    out.mkdir(exist_ok=True)
    bgcol = (235, 228, 210, 255)
    for act, seq in cfg["actions"].items():
        frames, durs = [], []
        for k, fr in enumerate(seq):
            nx, ny = (fr[2], fr[3]) if len(fr) > 3 else (0, 0)
            c = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
            c.alpha_composite(frames_pal[fr[0]], (dx + nx, dy + ny))
            c.save(out / f"{act}_{k:02d}.png")
            frames.append(c)
            durs.append(fr[1])
        strip = Image.new("RGBA", (canvas * len(frames), canvas), (0, 0, 0, 0))
        for k, f in enumerate(frames):
            strip.alpha_composite(f, (k * canvas, 0))
        strip.save(out / f"{act}_strip.png")
        gif = []
        for f in frames:
            g = Image.new("RGBA", f.size, bgcol)
            g.alpha_composite(f)
            gif.append(g.convert("RGB").resize((canvas * 2, canvas * 2), Image.NEAREST))
        gif[0].save(out / f"{act}.gif", save_all=True, append_images=gif[1:], duration=durs, loop=0)
        print(f"{act}: {len(frames)} frames")
    fit_still(frames_pal[cfg["base"]]).save(out / "still_128.png")
    print(f"grid {p:.2f}px origin ({ox:.2f}, {oy:.2f}) -> {out}")


def main() -> None:
    global HOST
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", help=f"ComfyUI URL (default {HOST})")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("stats", help="GPU, RAM, models and queue")

    def gen_args(p, seeds_default=None):
        p.add_argument("--prompt", help="prompt text")
        p.add_argument("--prompt-file", help="file holding the prompt")
        p.add_argument("--size", type=int, default=1024, help="square draft size (1024: ~7 s; model native is 4096)")
        p.add_argument("--out", required=True, help="output folder, e.g. tools/art-gen/out/comfyui/<id>")
        p.add_argument("--png", action="store_true", help="also fetch the full PNG (slow on the LAN)")

    p = sub.add_parser("draft", help="text-to-image, one picture per seed")
    gen_args(p)
    p.add_argument("--seeds", required=True, help="comma list, e.g. 101,102,103")

    p = sub.add_parser("edit", help="action keyframes: edit the base draft with prompts from a JSON file")
    gen_args(p)
    p.add_argument("--base-seed", type=int, required=True, help="seed of the picked draft (same prompt and size)")
    p.add_argument("--edits", required=True, help='JSON {"name": "Edit <Picture 1>: ..."}')
    p.add_argument("--names", help="comma list of edit names (default: all)")
    p.add_argument("--seeds", default="11,12", help="comma list")

    p = sub.add_parser("refine", help="img2img the base draft at a larger size (optional; softens pixel edges)")
    gen_args(p)
    p.add_argument("--base-seed", type=int, required=True)
    p.add_argument("--big", type=int, default=2048)
    p.add_argument("--denoise", type=float, default=0.35)
    p.add_argument("--seed", type=int)

    p = sub.add_parser("snap", help="one picture -> 128 px transparent still on its real pixel grid")
    p.add_argument("src")
    p.add_argument("out")
    p.add_argument("--grid", type=float, help="block size in px (default: detected)")

    p = sub.add_parser("anim", help="snap picked keyframes into 192 px frames, strips and GIF previews")
    p.add_argument("--dir", required=True, help="folder holding the keyframes")
    p.add_argument("--picks", required=True, help="picks JSON (see cmd_anim)")

    a = ap.parse_args()
    if a.host:
        HOST = a.host.rstrip("/")
    if a.cmd in ("draft", "edit", "refine") and not (a.prompt or a.prompt_file):
        ap.error("give --prompt or --prompt-file")
    {"stats": cmd_stats, "draft": cmd_draft, "edit": cmd_edit, "refine": cmd_refine,
     "snap": cmd_snap, "anim": cmd_anim}[a.cmd](a)


if __name__ == "__main__":
    main()
