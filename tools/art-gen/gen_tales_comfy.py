"""故事屋 picture-book illustrations with the MiniMax H3 models: the LAN tela service by default (the project's image
service from 2026-12-12, tools/art-gen/tela-workflow.md), or the old LAN ComfyUI with --backend comfyui.
(The first three books were drawn with ChatGPT, gen_tales.py, which is no longer used.)

usage: python tools/art-gen/gen_tales_comfy.py <book id> [image ids...] [--seeds 1,2,3] [--ref <image id>] [--force]
                                               [--backend tela|comfyui] [--host <ComfyUI URL>]
       python tools/art-gen/gen_tales_comfy.py --export <image ids...>   (cut again after changing tales-crop.json)

Each prompt = the book's `style` + the look of every book character the picture names + the picture's own line from
assets/content-src/books/<book>.json (`images`), the same pieces gen_tales.py uses.
- Without --ref: text-to-image, 1536 x 768 (2:1, the reader's frame). Draw the cover this way with a few seeds and pick.
- With --ref <image id>: that already drawn picture goes in as <Picture 1>, so the characters and the style stay the
  same from picture to picture (draw the cover first, then the rest with --ref <cover>).
One seed: the picture goes to out/tales/<id>_raw.png and is cut to public/assets/tales/<id>.webp (1040 x 520).
Several seeds: each goes to out/tales/<id>_s<seed>.png for review; copy the one you like to <id>_raw.png and --export it.
Every picture gets a .json record (prompt, seed, size, server file) next to it.
Server: tela (TELA_URL, key in TELA_KEY; see comfyui_gen.py), or ComfyUI (COMFYUI_URL or --host).
"""
import json, os, shutil, sys
from io import BytesIO
from pathlib import Path

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import comfyui_gen as cg  # noqa: E402
import gen_tales as gt    # noqa: E402

W, H = 1536, 768

HEAD = ("Illustration for an original children's picture book (ages 6-10). Wide 2:1 landscape. "
        "Absolutely no text, letters, numbers or words anywhere (sound effects are drawn as burst shapes only). "
        "No human children or people. Keep the lower left corner free of important things. "
        "Keep every important thing away from the edges. Original design, not any existing cartoon character.")
REF = ("Use <Picture 1> only as the reference for the art style and for how the characters look: draw a NEW scene, "
       "with exactly the same painting style, colours and line work, and every character that also appears in "
       "<Picture 1> drawn exactly as it looks there (same shape, colours and details). Do not copy the layout of <Picture 1>.")


def prompt_for(b, iid, ref):
    scene = b['images'][iid]
    chars = gt.chars_in(b, scene)
    return ' '.join(f"{HEAD} {REF if ref else ''} Style: {b['style']}. Characters in this picture (keep their looks "
                    f"exactly): {chars} The picture: {scene}".split())


def graph(prompt, seed, prefix, ref_name=None):
    g = {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": cg.UNET, "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": cg.CLIP, "type": "minimax"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": cg.VAE}},
        "5": {"class_type": "MiniMaxH3ImageConditioning",
              "inputs": {"clip": ["2", 0], "vae": ["3", 0], "width": W, "height": H, "prompt": prompt}},
        "6": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["5", 0]}},
        "7": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["5", 0], "negative": ["6", 0],
                                                   "latent_image": ["5", 1], "seed": seed, "denoise": 1.0, **cg.SAMPLER}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["3", 0]}},
        "9": {"class_type": "SaveImage", "inputs": {"images": ["8", 0], "filename_prefix": prefix}},
    }
    if ref_name:
        g["30"] = {"class_type": "LoadImage", "inputs": {"image": ref_name}}
        g["5"]["inputs"]["images.image_1"] = ["30", 0]
    return g


def draw(b, iid, seed, ref, ref_name, dest):
    prompt = prompt_for(b, iid, ref)
    if cg.BACKEND == "tela":
        png, secs = cg.tela_generate(prompt, (W, H), seed, ref_name)
        print(f"{iid} seed {seed}: {secs:.0f}s", flush=True)
        Image.open(BytesIO(png)).convert('RGB').save(dest)
        dest.with_suffix('.json').write_text(json.dumps({"book": b['id'], "image": iid, "prompt": prompt, "seed": seed,
                                                         "size": [W, H], "ref": ref, "backend": "tela", "host": cg.TELA_URL,
                                                         "seconds": round(secs, 1)}, indent=1, ensure_ascii=False), encoding='utf-8')
        print(f"  -> {dest}", flush=True)
        return
    fn, secs = cg.run(graph(prompt, seed, f"yuling_tale_{iid}_{seed}", ref_name), f"{iid} seed {seed}")
    q = {"filename": fn, "type": "output", "subfolder": "", "preview": "webp;95"}
    import urllib.parse
    Image.open(BytesIO(cg._get("/view?" + urllib.parse.urlencode(q), timeout=900))).convert('RGB').save(dest)
    dest.with_suffix('.json').write_text(json.dumps({"book": b['id'], "image": iid, "prompt": prompt, "seed": seed,
                                                     "size": [W, H], "ref": ref, "server_file": fn, "host": cg.HOST,
                                                     "seconds": secs}, indent=1, ensure_ascii=False), encoding='utf-8')
    print(f"  -> {dest}", flush=True)


def main():
    args = sys.argv[1:]
    if args and args[0] == '--export':
        for iid in args[1:]: gt.export(iid); print(iid, 'exported')
        return
    if '--host' in args: cg.HOST = args[args.index('--host') + 1].rstrip('/')
    cg.BACKEND = args[args.index('--backend') + 1] if '--backend' in args else 'tela'
    if cg.BACKEND not in ('tela', 'comfyui'): sys.exit('--backend tela or comfyui')
    force = '--force' in args
    seeds = [int(s) for s in args[args.index('--seeds') + 1].split(',')] if '--seeds' in args else [1]
    ref = args[args.index('--ref') + 1] if '--ref' in args else None
    pos = [a for i, a in enumerate(args) if not a.startswith('--') and (i == 0 or args[i - 1] not in ('--seeds', '--ref', '--host', '--backend'))]
    b = gt.book(pos[0])
    ids = pos[1:] or list(b['images'])
    for i in ids:
        if i not in b['images']: sys.exit(f'{i}: no such picture in {pos[0]}')
    out = Path(gt.OUT); out.mkdir(parents=True, exist_ok=True); os.makedirs(gt.PUB, exist_ok=True)
    ref_name = None
    if ref:
        rp = out / f'{ref}_raw.png'
        if not rp.exists(): sys.exit(f'--ref {ref}: draw it first')
        ref_name = rp if cg.BACKEND == 'tela' else cg.upload(rp, f'yuling_tale_ref_{ref}.png')
    if cg.BACKEND == 'tela': cg.tela_wait_ready()
    for iid in ids:
        if iid == ref: continue
        if len(seeds) == 1:
            raw = out / f'{iid}_raw.png'
            if force or not raw.exists(): draw(b, iid, seeds[0], ref, ref_name, raw)
            gt.export(iid); print(iid, 'ok', flush=True)
        else:
            for s in seeds:
                dest = out / f'{iid}_s{s}.png'
                if force or not dest.exists(): draw(b, iid, s, ref, ref_name, dest)


if __name__ == '__main__':
    main()
