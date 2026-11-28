"""Bake a transparent PNG attack sequence and a display GIF from the original Spine export."""
import json
import re
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageDraw


REVIEW = Path(__file__).resolve().parents[2] / "public/assets/pixel-art-review"
SOURCE = REVIEW / "spine-original"
OUTPUT = REVIEW / "sword-sequence"
SKELETON = "tidepath-courier"
SIZE = (224, 216)
ROOT = (86, 201)
SWORD = "courier-short-sword"
WEAPON_SLOT = "original-lantern-staff"
# Timings are review values in milliseconds, including a brief hold at impact.
TIMELINE = [
    (0, 100, "站姿"), (.08, 75, "起手"), (.17, 75, "收剑"), (.26, 105, "蓄势"),
    (.31, 55, "启动"), (.36, 40, "前挥"), (.40, 40, "加速"), (.445, 40, "扫击"),
    (.49, 40, "扫击"), (.54, 90, "命中"), (.58, 50, "随势"), (.63, 55, "随势"),
    (.70, 65, "收剑"), (.77, 65, "收势"), (.84, 70, "收势"), (.91, 75, "归位"),
    (.99, 75, "归位"), (1.10, 175, "站姿"),
]


def cubic(t, a, b, c, d):
    u = 1 - t
    return u**3*a + 3*u*u*t*b + 3*u*t*t*c + t**3*d


def sample(track, time, key="value", index=0):
    if not track or time < track[0]["time"]:
        return 0
    for a, b in zip(track, track[1:]):
        if time >= b["time"]:
            continue
        start, end = a.get(key, 0), b.get(key, 0)
        curve = a.get("curve")
        if curve == "stepped":
            return start
        if not curve:
            return start + (end - start) * (time - a["time"]) / (b["time"] - a["time"])
        x1, y1, x2, y2 = curve[index:index+4]
        lo, hi = 0.0, 1.0
        for _ in range(16):
            t = (lo + hi) / 2
            if cubic(t, a["time"], x1, x2, b["time"]) < time:
                lo = t
            else:
                hi = t
        return cubic((lo + hi) / 2, start, y1, y2, end)
    return track[-1].get(key, 0)


def point(transform, x, y):
    px, py, angle = transform
    c, s = cos(angle), sin(angle)
    return px + x * c - y * s, py + x * s + y * c


def pose_at(skeleton, time):
    tracks = skeleton["animations"]["attack"]["bones"]
    pose = {}
    for bone in skeleton["bones"]:
        name = bone["name"]
        parent = pose.get(bone.get("parent"), (*ROOT, 0))
        move = tracks.get(name, {}).get("translate")
        x, y = point(parent, bone.get("x", 0) + sample(move, time, "x"),
                     -bone.get("y", 0) - sample(move, time, "y", 4))
        angle = parent[2] - radians(bone.get("rotation", 0) + sample(tracks.get(name, {}).get("rotate"), time))
        pose[name] = (x, y, angle)
    return pose


def draw_attachment(frame, image, pivot, transform):
    x, y, angle = transform
    x, y = round(x), round(y)
    c, s = cos(angle), sin(angle)
    ox, oy = pivot
    part = image.transform(frame.size, Image.Transform.AFFINE,
                           (c, s, ox - x*c - y*s, -s, c, oy + x*s - y*c),
                           Image.Resampling.NEAREST)
    frame.alpha_composite(part)


def read_parts(skeleton):
    atlas_text = (SOURCE / f"{SKELETON}.atlas").read_text(encoding="utf-8")
    regions = {name: (int(x), int(y), int(x)+int(w), int(y)+int(h))
               for name, x, y, w, h in re.findall(
                   r"^([\w-]+)\n +rotate: false\n +xy: (\d+), (\d+)\n +size: (\d+), (\d+)", atlas_text, re.M)}
    skin = next(s["attachments"] for s in skeleton["skins"] if s["name"] == "dusk")
    parts = []
    with Image.open(SOURCE / f"{SKELETON}.png") as atlas:
        for slot in skeleton["slots"]:
            key = slot.get("attachment")
            if not key:
                continue
            if slot["name"] == WEAPON_SLOT:
                key = SWORD
            spec = skin[slot["name"]][key]
            image = atlas.crop(regions[spec.get("path", key)]).convert("RGBA")
            parts.append((slot["bone"], image, (image.width / 2 - spec["x"], image.height / 2 + spec["y"])))
    return parts


def swept_arc(frame, skeleton, time):
    if not .40 <= time <= .63:
        return
    # Local tip of the supplied short sword, measured relative to the grip.
    end = min(time, .59)
    start = max(.36, time - .095)
    values = [start + (end - start) * i / 8 for i in range(9)]
    grips = [pose_at(skeleton, t)["grip"] for t in values]
    edges = [(round(x), round(y)) for x, y in (point(grip, 31, -47) for grip in grips)]
    inner = [(round(x), round(y)) for x, y in (point(grip, 25, -36) for grip in reversed(grips))]
    draw = ImageDraw.Draw(frame)
    draw.polygon(edges + inner, fill="#8467be" if time >= .58 else "#a88df2")
    if time <= .58:
        draw.line(edges[2:], fill="#ead9ff", width=2, joint="curve")
    if time == .54:
        x, y = edges[-1]
        draw.line((x-6, y, x+10, y), fill="#fff3bc", width=2)
        draw.line((x+2, y-7, x+2, y+6), fill="#fff3bc", width=2)
        draw.point((x+12,y-5), fill="#e8b875")


def main():
    skeleton = json.loads((SOURCE / f"{SKELETON}.json").read_text(encoding="utf-8"))
    parts = read_parts(skeleton)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    images, metadata = [], []
    sheet = Image.new("RGBA", (SIZE[0] * 6, SIZE[1] * 3))
    for index, (seconds, duration, phase) in enumerate(TIMELINE):
        pose = pose_at(skeleton, seconds)
        frame = Image.new("RGBA", SIZE)
        swept_arc(frame, skeleton, seconds)
        for bone, image, pivot in parts:
            draw_attachment(frame, image, pivot, pose[bone])
        name = f"frame-{index+1:02d}.png"
        frame.save(OUTPUT / name)
        sheet.paste(frame, (SIZE[0]*(index % 6), SIZE[1]*(index // 6)))
        images.append(frame)
        metadata.append({"file": name, "durationMs": duration, "phase": phase})
    sheet.save(OUTPUT / "sheet.png")
    (OUTPUT / "frames.json").write_text(json.dumps({"size": SIZE, "frames": metadata}, ensure_ascii=False, indent=2)
                                         + "\n", encoding="utf-8")

    previews = []
    for frame in images:
        backdrop = Image.new("RGB", SIZE, "#29364b")
        ImageDraw.Draw(backdrop).line((23, ROOT[1]+1, 200, ROOT[1]+1), fill="#647384")
        backdrop.paste(frame, mask=frame.getchannel("A"))
        previews.append(backdrop.resize((448, 432), Image.Resampling.NEAREST))
    frames = [frame.quantize(colors=128, dither=Image.Dither.NONE) for frame in previews]
    frames[0].save(OUTPUT / "sword-attack.gif", save_all=True, append_images=frames[1:],
                   duration=[duration for _, duration, _ in TIMELINE], loop=0, disposal=2)
    print(f"{len(images)} transparent PNG frames, sheet, and looping GIF")


if __name__ == "__main__":
    main()
