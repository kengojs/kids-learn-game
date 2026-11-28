"""Feed the registered courier parts to the installed Spine Animation AI skill."""
import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
REVIEW = ROOT / "public/assets/pixel-art-review"
OUTPUT = REVIEW / "spine-skill"
NAME = "tidepath-courier"
WEAPON_SLOT = "original-lantern-staff"
SWORD_ATTACHMENT = "courier-short-sword"
BONE_NAMES = {
    "hips": "hip", "chest": "torso", "shoulder_near": "right-upper-arm",
    "elbow_near": "right-lower-arm", "wrist_near": "right-hand",
    "shoulder_far": "left-upper-arm", "elbow_far": "left-lower-arm",
}


def bone_id(name):
    return BONE_NAMES.get(name, name)


def attack(original=False):
    # Canvas y points down; Spine y points up, so negate authored angles.
    poses = [
        (0, {}),
        (.28, {"chest": -8, "shoulder_near": 22, "elbow_near": -55, "wrist_near": -18, "cape": 11}),
        (.40, {"chest": -2, "shoulder_near": -5, "elbow_near": -25, "wrist_near": -8, "cape": 5}),
        (.52, {"chest": 9, "shoulder_near": -63, "elbow_near": 34, "wrist_near": 28, "cape": -17}),
        (.68, {"chest": 5, "shoulder_near": -44, "elbow_near": 42, "wrist_near": 48, "cape": -12}),
        (1.02, {}),
    ]
    if original:
        poses = [
            (0, {}),
            (.26, {"chest": -3, "head": 2, "shoulder_near": -19, "elbow_near": -24, "wrist_near": 17}),
            (.40, {"chest": -1, "head": 2, "shoulder_near": -38, "elbow_near": 5, "wrist_near": 16}),
            (.54, {"chest": 3, "head": -1, "shoulder_near": -42, "elbow_near": 45, "wrist_near": 44}),
            (.68, {"chest": 2, "shoulder_near": -20, "elbow_near": 35, "wrist_near": 27}),
            (1.10, {}),
        ]
    joints = sorted({joint for _, pose in poses for joint in pose})
    return {"bones": {
        bone_id(joint): {"rotate": [
            {"time": time, "angle": -pose.get(joint, 0), "curve": [0.25, 0, 0.75, 1]}
            for time, pose in poses
        ]}
        for joint in joints
    }}


def write_config(config_path, parts_dir, prefix, name, original):
    rig = json.loads((REVIEW / f"{prefix}.json").read_text(encoding="utf-8"))
    bones = []
    for joint_name, joint in rig["bones"].items():
        x, y = joint["offset"]
        bone = {"name": bone_id(joint_name), "x": x, "y": -y}
        if joint["parent"]:
            bone["parent"] = bone_id(joint["parent"])
        else:
            bone.update(x=0, y=0)
        bones.append(bone)

    slots, attachments, registered = [], {}, []
    with Image.open(REVIEW / f"{prefix}-atlas.png") as atlas:
        for part in rig["parts"]:
            identifier = re.sub(r"[^a-z0-9]+", "-", part["name"].lower()).strip("-")
            x, y, width, height = part["rect"]
            pivot_x, pivot_y = part["pivot"]
            atlas.crop((x, y, x + width, y + height)).save(parts_dir / f"{identifier}.png")
            registered.append((part, identifier))
            slot = {"name": identifier, "bone": bone_id(part["bone"])}
            if part["group"] != "bare":
                slot["attachment"] = identifier
            slots.append(slot)
            attachments[identifier] = {"width": width, "height": height,
                                 "x": width / 2 - pivot_x, "y": pivot_y - height / 2}
    config = {
        "skeleton": {"name": name, "width": rig["size"][0], "height": rig["size"][1]},
        "bones": bones, "slots": slots, "attachments": attachments, "animations": ["idle"],
        "custom_animations": {"attack": attack(original)},
    }
    config_path.write_text(json.dumps(config, indent=2), encoding="utf-8")
    return registered


def write_sword_attachment(parts_dir):
    from courier_detail import GRIP, sword
    from courier_original_spine import JOINTS

    image = sword()
    left, top, right, bottom = image.getchannel("A").getbbox()
    cropped = image.crop((left, top, right, bottom))
    cropped.save(parts_dir / f"{SWORD_ATTACHMENT}.png")
    # The sword drawing uses GRIP in its own source frame. Its crop pivot
    # is placed on the original lantern's grip bone by the attachment offset.
    width, height = cropped.size
    assert JOINTS["grip"][0] == "wrist_near"
    return {"width": width, "height": height,
            "x": width / 2 - (GRIP[0] - left), "y": GRIP[1] - top - height / 2}


def add_sword_attachment(skeleton, sword_region):
    data = json.loads(skeleton.read_text(encoding="utf-8"))
    for skin in data["skins"]:
        skin["attachments"][WEAPON_SLOT][SWORD_ATTACHMENT] = sword_region
    skeleton.write_text(json.dumps(data, indent=2), encoding="utf-8")


def export(skill_path, reference_image):
    scripts = skill_path / "scripts"
    output, name, prefix = OUTPUT, NAME, "courier-rig-generated"
    if reference_image:
        from courier_original_spine import JOINTS, make_original_parts
        from export_courier_rig import export as export_review
        output = REVIEW / "spine-original"
        prefix = "courier-rig-original"
        export_review(make_original_parts(reference_image), prefix, "TIDEPATH COURIER / ORIGINAL PNG", JOINTS)
    output.mkdir(parents=True, exist_ok=True)

    def run(script, *args):
        subprocess.run([sys.executable, "-X", "utf8", str(scripts / script), *map(str, args)], check=True)

    with tempfile.TemporaryDirectory(prefix="courier-spine-") as temporary:
        work = Path(temporary)
        parts = work / "parts"
        parts.mkdir()
        config = work / "config.json"
        registered = write_config(config, parts, prefix, name, bool(reference_image))
        skeleton = output / f"{name}.json"
        atlas = output / f"{name}.atlas"
        texture = output / f"{name}.png"
        run("build_spine_json.py", "--config", config, "--output", skeleton)
        if reference_image:
            from courier_skin_masks import finalize_masks_and_skins, write_skin_textures
            masks, variants = write_skin_textures(registered, prefix, REVIEW, parts, output)
            sword_region = write_sword_attachment(parts)
        run("make_atlas.py", "--parts", parts, "--output", output, "--name", name)
        # Keep the official player from smoothing the native sprite pixels.
        atlas.write_text(atlas.read_text(encoding="utf-8").replace("Linear,Linear", "Nearest,Nearest"), encoding="utf-8")
        if reference_image:
            finalize_masks_and_skins(skeleton, atlas, texture, output, masks, variants)
            add_sword_attachment(skeleton, sword_region)
        run("generate_spine_player.py", "--skeleton", skeleton, "--atlas", atlas,
            "--atlas-image", texture, "--output", output / "official-preview.html",
            "--animation", "attack", "--title", "Tidepath Courier - Spine 4.2")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skill-dir", type=Path, default=Path.home() / ".codex/skills/spine-animation-ai")
    parser.add_argument("--reference-image", type=Path, help="Export from this original courier PNG")
    args = parser.parse_args()
    export(args.skill_dir, args.reference_image)
