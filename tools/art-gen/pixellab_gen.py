"""Generate pixel art with the PixelLab API (text -> image, pixflux model).

The API token is read from the PIXELLAB_API_KEY environment variable (on Windows
also from the user environment saved by `setx`). It is never printed or saved.

Each run writes the PNG and a matching `.json` record (prompt, options, seed,
usage) so a picture can be regenerated with the same settings.

Usage:
    python tools/art-gen/pixellab_gen.py --prompt-file tools/art-gen/prompts/pixellab-hero-test.txt \
        --size 64 --direction east --seed 101 --out tools/art-gen/out/pixellab/hero_test_101.png
    python tools/art-gen/pixellab_gen.py --character --prompt-file tools/art-gen/prompts/pixellab-hero-test.txt \
        --size 64 --seed 101 --out tools/art-gen/out/pixellab/hero_test_v3
    python tools/art-gen/pixellab_gen.py --balance
    python tools/art-gen/pixellab_gen.py --animate-image public/assets/chars/angry_bunny.png --canvas 192 \
        --anim-action "$(cat tools/art-gen/prompts/pixellab-angry_bunny-attack.txt)" --frames 10 \
        --out tools/art-gen/out/pixellab/angry_bunny/anim/attack
    python tools/art-gen/pixellab_gen.py --vfx "$(cat tools/art-gen/prompts/pixellab-vfx-fireball.txt)" \
        --vfx-name fireball --out tools/art-gen/out/pixellab/vfx/fireball

Costs (trial generations): pixflux image ~1; create-character-v3 from text = 1 + ceil(s*s*8/65536)
(2 at 64 px). API reference: https://api.pixellab.ai/v2/openapi.json, https://www.pixellab.ai/llms.txt
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.pixellab.ai/v2"


def api_key() -> str:
    """Return the PixelLab token from the process or Windows user environment."""
    key = os.environ.get("PIXELLAB_API_KEY")
    if not key and sys.platform == "win32":
        import winreg

        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as reg:
                key, _ = winreg.QueryValueEx(reg, "PIXELLAB_API_KEY")
        except OSError:
            key = None
    if not key:
        sys.exit("PIXELLAB_API_KEY is not set")
    return key


def call(method: str, path: str, body: dict | None = None) -> dict:
    """Send one request to the PixelLab v2 API and return the JSON reply."""
    req = urllib.request.Request(
        API + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": f"Bearer {api_key()}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        sys.exit(f"PixelLab {e.code}: {e.read().decode(errors='replace')[:500]}")


def make_character(body: dict, out_dir: Path) -> None:
    """Create an 8-direction character (create-character-v3), wait for it, save every rotation PNG."""
    import time

    reply = call("POST", "/create-character-v3", body)
    cid, job = reply["character_id"], reply["background_job_id"]
    print(f"character {cid} queued (job {job}) usage={reply.get('usage')}")
    for _ in range(120):  # up to ~10 minutes
        time.sleep(5)
        st = call("GET", f"/background-jobs/{job}")
        if st["status"] == "completed":
            break
        if st["status"] == "failed":
            sys.exit(f"PixelLab job failed: {json.dumps(st.get('last_response'))[:500]}")
    else:
        sys.exit(f"timed out; character {cid} may still finish (--fetch {cid})")
    save_character(cid, out_dir, {"endpoint": "create-character-v3", "request": body, "usage": reply.get("usage")})


def save_character(cid: str, out_dir: Path, record: dict | None = None) -> None:
    """Download every rotation PNG of an existing character into out_dir (no generation cost)."""
    detail = call("GET", f"/characters/{cid}")
    out_dir.mkdir(parents=True, exist_ok=True)
    urls = detail.get("rotation_urls") or {}
    for direction, url in urls.items():
        if url:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (art-gen)"})
            with urllib.request.urlopen(req, timeout=60) as r:
                (out_dir / f"{direction}.png").write_bytes(r.read())
    record = dict(record or {}, character_id=cid, prompt=detail.get("prompt"),
                  size=detail.get("size"), view=detail.get("view"))
    (out_dir / "character.json").write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"saved {len([u for u in urls.values() if u])} directions to {out_dir}")


def animate(cid: str, template: str | None, directions: list[str], out_dir: Path, name: str | None = None,
            action: str | None = None, frames: int = 8, mode: str | None = None) -> None:
    """Animate an existing character, wait, save frames as <name>/<direction>_NN.png.

    With `template` a skeleton template is used (cheap); with `action` a v3 custom animation is drawn
    from the text (`frames` 4-16, even).
    """
    import time

    if action:
        body = {"character_id": cid, "mode": "v3", "action_description": action,
                "frame_count": frames, "directions": directions}
    else:
        body = {"character_id": cid, "template_animation_id": template, "directions": directions}
        if mode:  # e.g. "skeleton-v3": same template on the character's own skeleton, keeps details closer
            body["mode"] = mode
    if name:
        body["animation_name"] = name
    reply = call("POST", "/characters/animations", body)
    group = reply.get("animation_group_id")
    print(f"animation {template or action[:40]} queued for {reply['directions']} (group {group})")
    for job in reply["background_job_ids"]:
        for _ in range(120):
            time.sleep(5)
            st = call("GET", f"/background-jobs/{job}")
            if st["status"] == "completed":
                break
            if st["status"] == "failed":
                sys.exit(f"PixelLab job failed: {json.dumps(st.get('last_response'))[:500]}")
        else:
            sys.exit(f"timed out on job {job}")
    save_animations(cid, out_dir, only_group=group, folder_name=name)


def wait_job(job: str, minutes: int = 10) -> dict:
    """Poll a background job until it is done; return its last_response."""
    import time

    for _ in range(minutes * 12):
        time.sleep(5)
        st = call("GET", f"/background-jobs/{job}")
        if st["status"] == "completed":
            return st.get("last_response") or {}
        if st["status"] == "failed":
            sys.exit(f"PixelLab job failed: {json.dumps(st.get('last_response'))[:500]}")
    sys.exit(f"timed out waiting for job {job}")


def animate_image(still: Path, action: str, frames: int, canvas: int, out_dir: Path, seed: int | None,
                  job: str | None = None) -> None:
    """Animate one of our own pictures (animate-with-text-v3): the still is padded, centred, onto a canvas x canvas
    transparent square so a lunge or a fall has room, sent as the first frame, and the frames come back the same size
    (out_dir/east_NN.png). The padded still is saved as out_dir/first.png. Pixel art is never rescaled.
    job: an already queued job (its id is in the log) whose frames never arrived, e.g. the network dropped while
    waiting: its frames are collected without a new (paid) request."""
    from io import BytesIO

    from PIL import Image

    im = Image.open(still).convert("RGBA")
    assert im.width <= canvas and im.height <= canvas, (im.size, canvas)
    pad = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    pad.alpha_composite(im, ((canvas - im.width) // 2, (canvas - im.height) // 2))
    buf = BytesIO()
    pad.save(buf, "PNG")
    body = {"first_frame": {"type": "base64", "base64": base64.b64encode(buf.getvalue()).decode(), "format": "png"},
            "action": action, "frame_count": frames, "no_background": True}
    if seed is not None:
        body["seed"] = seed
    reply = {"background_job_id": job} if job else call("POST", "/animate-with-text-v3", body)
    print(f"animation queued (job {reply['background_job_id']}) usage={reply.get('usage')}")
    res = wait_job(reply["background_job_id"])
    out_dir.mkdir(parents=True, exist_ok=True)
    pad.save(out_dir / "first.png")
    images = res.get("images") or []
    for i, img in enumerate(images):
        data = (img.get("base64") if isinstance(img, dict) else img).split(",", 1)[-1]
        (out_dir / f"east_{i:02d}.png").write_bytes(base64.b64decode(data))
    record = {"endpoint": "animate-with-text-v3", "still": str(still), "canvas": canvas, "action": action,
              "frame_count": frames, "seed": seed, "usage": reply.get("usage")}
    (out_dir / "animation.json").write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"saved {len(images)} frames to {out_dir}")


def edit_image(src: Path, description: str, out: Path, seed: int | None) -> None:
    """Change one thing on one of our own pictures (edit-image-pixen, 1 generation): pose, look and pixel style stay,
    only what `description` asks for changes, e.g. swapping the weapon in the hand. The picture must be at most 256 px
    a side with sides a multiple of 4 (our 128 px stills are). Writes out (PNG) and out.json (the request record)."""
    from io import BytesIO

    from PIL import Image

    im = Image.open(src).convert("RGBA")
    assert im.width % 4 == 0 and im.height % 4 == 0 and max(im.size) <= 256, im.size
    buf = BytesIO()
    im.save(buf, "PNG")
    body: dict = {"image": {"base64": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()},
                  "description": description, "no_background": True}
    if seed is not None:
        body["seed"] = seed
    reply = call("POST", "/edit-image-pixen", body)
    print(f"edit queued (job {reply.get('background_job_id')}) usage={reply.get('usage')}")
    res = wait_job(reply["background_job_id"])
    img = res.get("image") or (res.get("images") or [None])[0]
    if not img:
        sys.exit(f"no image in reply: {json.dumps(res)[:300]}")
    data = (img.get("base64") if isinstance(img, dict) else img).split(",", 1)[-1]
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(base64.b64decode(data))
    record = {"endpoint": "edit-image-pixen", "source": str(src), "description": description, "seed": seed,
              "usage": reply.get("usage")}
    out.with_suffix(".json").write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"saved {out}")


def make_vfx(description: str, out_dir: Path, name: str | None, sprite: Path | None) -> None:
    """Make an animated effect (/vfx, lite artist: 1 generation for a new effect up to 128 px) and download its files
    (the GIF, the spritesheet PNG and its JSON with frame times and the anchor) into out_dir."""
    body: dict = {"description": description, "artist": "lite"}
    if name:
        body["name"] = name
    if sprite:
        body["sprite"] = {"type": "base64", "base64": base64.b64encode(sprite.read_bytes()).decode(), "format": "png"}
    reply = call("POST", "/vfx", body)
    print(f"effect queued (job {reply.get('background_job_id')}) quoted={reply.get('quoted_generations')}")
    res = wait_job(reply["background_job_id"])
    out_dir.mkdir(parents=True, exist_ok=True)
    files = res.get("files") or {}
    for fname, url in (files.items() if isinstance(files, dict) else ((f.get("name"), f.get("url")) for f in files)):
        if url and fname:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (art-gen)"})
            with urllib.request.urlopen(req, timeout=60) as r:
                (out_dir / Path(fname).name).write_bytes(r.read())
    record = {k: res.get(k) for k in ("effect_id", "name", "edit_url", "message", "canvas", "frames", "fps", "loop", "anchor")}
    record.update(description=description, quoted=reply.get("quoted_generations"))
    (out_dir / "effect.json").write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"saved effect to {out_dir}: {res.get('message', '')[:200]}")


def save_animations(cid: str, out_dir: Path, only_group: str | None = None, folder_name: str | None = None) -> None:
    """Download the frames of a character's animations (no generation cost).

    Folders are named after the animation, or `folder_name` (the server may ignore animation_name).
    """
    detail = call("GET", f"/characters/{cid}")
    for grp in detail.get("animations") or []:
        if only_group and grp.get("animation_group_id") != only_group:
            continue
        label = folder_name or grp.get("display_name") or grp["animation_type"]
        folder = out_dir / "".join(c if c.isalnum() or c in "-_" else "_" for c in label)[:40]
        folder.mkdir(parents=True, exist_ok=True)
        for d in grp["directions"]:
            for i, url in enumerate(d["frames"]):
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (art-gen)"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    (folder / f"{d['direction']}_{i:02d}.png").write_bytes(r.read())
            print(f"saved {d['frame_count']} frames {folder.name}/{d['direction']}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--balance", action="store_true", help="print credits and trial generations, then exit")
    ap.add_argument("--character", action="store_true",
                    help="create an 8-direction character (create-character-v3); --out is then a folder")
    ap.add_argument("--fetch", metavar="CHARACTER_ID", help="download an existing character's rotations into --out")
    ap.add_argument("--animate", metavar="CHARACTER_ID", help="animate a character with --anim-template into --out")
    ap.add_argument("--anim-template", help="skeleton template, e.g. breathing-idle, walking, attack, running, bark")
    ap.add_argument("--anim-action", help="custom v3 animation from text instead of a template")
    ap.add_argument("--frames", type=int, default=8, help="frame count for --anim-action (4-16, even)")
    ap.add_argument("--anim-mode", help="template mode override, e.g. skeleton-v3 (2-4 gen, keeps details)")
    ap.add_argument("--anim-name", help="folder / display name for the animation")
    ap.add_argument("--directions", default="east", help="comma list, e.g. east,west,south")
    ap.add_argument("--fetch-animations", metavar="CHARACTER_ID", help="download all animations of a character")
    ap.add_argument("--group", help="with --fetch-animations: only this animation_group_id (use --anim-name for its folder)")
    ap.add_argument("--animate-image", metavar="PNG",
                    help="animate one of our own pictures with --anim-action (animate-with-text-v3) into --out")
    ap.add_argument("--job", help="with --animate-image: collect this already queued job instead of a new request")
    ap.add_argument("--canvas", type=int, default=192, help="with --animate-image: square canvas the still is padded to")
    ap.add_argument("--edit-image", metavar="PNG",
                    help="change one of our own pictures as --prompt/--prompt-file says (edit-image-pixen, 1 gen) into --out")
    ap.add_argument("--vfx", metavar="DESCRIPTION", help="make an animated effect (lite artist) into --out")
    ap.add_argument("--vfx-name", help="with --vfx: the effect's name")
    ap.add_argument("--sprite", help="with --vfx: our character PNG the effect is made around")
    ap.add_argument("--prompt", help="text description")
    ap.add_argument("--prompt-file", help="file holding the text description")
    ap.add_argument("--size", type=int, default=64, help="square size, 16-400 (transparent up to 200x200)")
    ap.add_argument("--width", type=int)
    ap.add_argument("--height", type=int)
    ap.add_argument("--view", default="side", choices=["side", "low top-down", "high top-down"])
    ap.add_argument("--direction", default="east")
    ap.add_argument("--outline", default="single color black outline")
    ap.add_argument("--shading", default="basic shading")
    ap.add_argument("--detail", default="medium detail")
    ap.add_argument("--palette", help="PNG whose colours are forced as the palette")
    ap.add_argument("--template", default="mannequin",
                    help="v3 skeleton: mannequin (two legs), bear, cat, dog, horse, lion (four legs), custom")
    ap.add_argument("--seed", type=int)
    ap.add_argument("--out", help="output PNG path")
    a = ap.parse_args()

    if a.balance:
        print(json.dumps(call("GET", "/balance"), indent=2))
        return
    if a.animate:
        animate(a.animate, a.anim_template, a.directions.split(","), Path(a.out), a.anim_name,
                a.anim_action, a.frames, a.anim_mode)
        return
    if a.animate_image:
        if not a.anim_action or not a.out:
            ap.error("--animate-image needs --anim-action and --out")
        animate_image(Path(a.animate_image), a.anim_action, a.frames, a.canvas, Path(a.out), a.seed, a.job)
        return
    if a.edit_image:
        text = a.prompt or (Path(a.prompt_file).read_text(encoding="utf-8").strip() if a.prompt_file else None)
        if not text or not a.out:
            ap.error("--edit-image needs --prompt/--prompt-file and --out")
        edit_image(Path(a.edit_image), text, Path(a.out), a.seed)
        return
    if a.vfx:
        if not a.out:
            ap.error("--vfx needs --out")
        make_vfx(a.vfx, Path(a.out), a.vfx_name, Path(a.sprite) if a.sprite else None)
        return
    if a.fetch_animations:
        save_animations(a.fetch_animations, Path(a.out), a.group, a.anim_name)
        return
    if a.fetch:
        save_character(a.fetch, Path(a.out or f"tools/art-gen/out/pixellab/{a.fetch}"))
        return
    prompt = a.prompt or (Path(a.prompt_file).read_text(encoding="utf-8").strip() if a.prompt_file else None)
    if not prompt or not a.out:
        ap.error("--prompt/--prompt-file and --out are required")

    if a.character:
        body = {"description": prompt, "image_size": {"width": a.width or a.size, "height": a.height or a.size},
                "view": a.view, "outline": a.outline, "detail": a.detail, "no_background": True,
                "template_id": a.template}
        if a.seed is not None:
            body["seed"] = a.seed
        make_character(body, Path(a.out))
        return

    body = {
        "description": prompt,
        "image_size": {"width": a.width or a.size, "height": a.height or a.size},
        "view": a.view,
        "direction": a.direction,
        "outline": a.outline,
        "shading": a.shading,
        "detail": a.detail,
        "no_background": True,
    }
    if a.seed is not None:
        body["seed"] = a.seed
    if a.palette:
        body["color_image"] = {"type": "base64", "base64": base64.b64encode(Path(a.palette).read_bytes()).decode()}

    reply = call("POST", "/create-image-pixflux", body)
    data = reply["image"]["base64"].split(",", 1)[-1]
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(base64.b64decode(data))
    record = {k: v for k, v in body.items() if k != "color_image"}
    record.update(palette=a.palette, usage=reply.get("usage"), model="pixflux")
    out.with_suffix(".json").write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"saved {out}  usage={reply.get('usage')}")


if __name__ == "__main__":
    main()
