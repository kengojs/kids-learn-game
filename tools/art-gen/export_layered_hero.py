"""Export the original Tidepath Courier review sample on the native pixel grid."""
import json
from pathlib import Path

from PIL import Image, ImageDraw

from courier_detail import POSES, ROOT as FOOT_ROOT, SIZE, SLEEVE_SLOTS, detailed_anchors, make_parts


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/assets/pixel-art-review"
FRAMES = [
    ("idle", "rest"), ("idle", "breathe"),
    ("attack", "windup"), ("attack", "windup"), ("attack", "swing"),
    ("attack", "swing"), ("attack", "impact"), ("attack", "follow"),
    ("attack", "recover"), ("attack", "recover"), ("attack", "rest"),
    ("hit", "recoil"), ("hit", "recover"),
    ("cast", "windup"), ("cast", "charge"), ("cast", "charge"),
    ("cast", "charge"), ("cast", "aim"), ("cast", "aim"),
    ("cast", "release"), ("cast", "follow"), ("cast", "recover"),
    ("cast", "recover"), ("cast", "recover"), ("cast", "rest"),
]
MOTIONS = {
    "idle": {"frames": [0, 1], "fps": 3, "loop": True, "events": {}},
    "attack": {"frames": list(range(2, 11)), "fps": 14, "loop": False,
               "durationMs": [95, 110, 62, 45, 83, 67, 78, 92, 100],
               "events": {"windup": 2, "hit": 6, "recover": 8}},
    "hit": {"frames": [11, 12], "fps": 8, "loop": False,
            "events": {"hitStart": 11, "recover": 12}},
    "cast": {"frames": list(range(13, 25)), "fps": 12, "loop": False,
             "durationMs": [85, 100, 115, 115, 72, 58, 95, 75, 83, 96, 105, 100],
             "events": {"charge": 14, "release": 19, "recover": 21}},
}
SLOTS = {
    "cape": ["short"], "hair_back": ["teal", "copper"], "body": ["standard"],
    "boots": ["traveler"], "outfit": ["courier", "scout"], "cape_mantle": ["short"],
    **{slot: ["courier", "scout"] for slot in SLEEVE_SLOTS},
    "weapon": ["wand", "sword"], "hand": ["wand", "sword"],
    "face": ["warm"], "eyes": ["gold", "blue"], "hair_front": ["teal", "copper"],
    "accessory": ["pin"], "spell_fx": ["wand", "sword"],
}
SLOT_FOLLOWS = {"cape_mantle": "cape", "hand": "weapon", "spell_fx": "weapon",
                **dict.fromkeys(SLEEVE_SLOTS, "outfit")}
LOOKS = [
    {"cape": "short", "hair_back": "teal", "body": "standard", "boots": "traveler",
     "outfit": "courier", "weapon": "wand", "face": "warm",
     "eyes": "gold", "hair_front": "teal", "accessory": "pin"},
    {"cape": None, "hair_back": "copper", "body": "standard", "boots": "traveler",
     "outfit": "scout", "weapon": "sword", "face": "warm",
     "eyes": "blue", "hair_front": "copper", "accessory": None},
]


def export():
    OUT.mkdir(parents=True, exist_ok=True)
    if len(FRAMES) != len(POSES):
        raise ValueError("Every animation frame needs a matching pose")
    manifest = {
        "id": "tidepath_courier", "version": 4, "template": "human_standard",
        "source": "Layered adaptation of the original Tidepath Courier reference",
        "frameSize": SIZE, "referenceBodySize": [48, 64], "facing": "right",
        "frames": [{"state": state, "pose": pose, "anchors": detailed_anchors(i)}
                   for i, (state, pose) in enumerate(FRAMES)],
        "motions": MOTIONS, "drawOrder": list(SLOTS), "slotFollows": SLOT_FOLLOWS,
        "parts": {}, "looks": LOOKS,
    }
    parts = make_parts(SLOTS)
    for slot, variants in SLOTS.items():
        manifest["parts"][slot] = {}
        for variant in variants:
            name = f"{slot}_{variant}.png"
            frames = parts[slot, variant]
            strip = Image.new("RGBA", (SIZE[0] * len(frames), SIZE[1]))
            for i, frame in enumerate(frames):
                strip.paste(frame, (i * SIZE[0], 0))
            strip.save(OUT / name)
            manifest["parts"][slot][variant] = {
                "file": name, "slot": slot, "compatibleTemplates": ["human_standard"],
                "motions": list(MOTIONS),
                "paletteChannel": {"hair_front": "hair", "hair_back": "hair", "eyes": "iris",
                                   "outfit": "cloth"}.get(slot),
            }

    # Native-size review plate showing both looks in five poses.
    sheet = Image.new("RGB", (1354, 518), "#202d3a")
    labels = ["IDLE", "WINDUP", "IMPACT", "CAST RELEASE", "HIT"]
    draw = ImageDraw.Draw(sheet)
    draw.text((22, 16), "TIDEPATH COURIER  /  MODULAR SPRITE REVIEW", fill="#fff0cc")
    for column, (frame, label) in enumerate(zip((0, 3, 6, 19, 11), labels)):
        draw.text((45 + 266 * column, 42), label, fill="#f0c975")
        for row, look in enumerate(LOOKS):
            composed = Image.new("RGBA", SIZE)
            for slot in SLOTS:
                variant = look.get(SLOT_FOLLOWS.get(slot, slot))
                if variant is not None:
                    composed.alpha_composite(parts[slot, variant][frame])
            art = composed
            x, y = 35 + 266 * column, 57 + 225 * row
            draw.rectangle((x, y, x + SIZE[0] - 1, y + SIZE[1] - 1), fill="#ecddba" if row == 0 else "#354e61")
            baseline = y + FOOT_ROOT[1] + 1
            draw.line((x, baseline, x + SIZE[0] - 1, baseline), fill="#b7a684" if row == 0 else "#587184")
            sheet.paste(art, (x, y), art)
    sheet.save(OUT / "review.png")
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    export()
