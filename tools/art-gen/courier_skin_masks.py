"""Export atlas-aligned color IDs and baked colors for the original courier."""
import colorsys
import json
import re

from PIL import Image


CHANNELS = {
    "hair": (1, "#326071"), "skin": (2, "#c78552"), "coat": (3, "#ead2a3"),
    "cape": (4, "#b55e43"), "sash": (5, "#376769"), "lantern": (6, "#54d0c3"),
}
PRESETS = {
    "forest": {"hair": "#47654a", "coat": "#9ab979", "cape": "#4f8669",
               "sash": "#b1855c", "lantern": "#b2e77f"},
    "dusk": {"hair": "#67577f", "skin": "#a56756", "coat": "#d6b5e4",
             "cape": "#67588f", "sash": "#b0759d", "lantern": "#c19dff"},
}


def mask_channel(x, y, red, green, blue):
    hue, sat, value = colorsys.rgb_to_hsv(red / 255, green / 255, blue / 255)
    warm = .038 <= hue <= .125 and sat > .34 and value > .22
    teal = .43 <= hue <= .67 and sat > .24 and value > .16
    if 135 <= x <= 154 and 77 <= y <= 97 and teal:
        return "lantern"
    if y <= 78 and x < 122 and teal:
        return "hair"
    if warm and (
        (70 <= x <= 108 and 37 <= y <= 68)
        or (119 <= x <= 133 and 92 <= y <= 106)
        or (54 <= x <= 66 and 118 <= y <= 133)
    ):
        return "skin"
    if 66 <= x <= 119 and 99 <= y <= 158 and teal:
        return "sash"
    red_cloth = (hue <= .062 or hue > .95) and sat > .34 and value > .19
    if y >= 71 and ((x <= 58 and y <= 165) or (x <= 111 and y < 101)) and red_cloth:
        return "cape"
    cream = .066 <= hue <= .18 and .14 < sat < .58 and value > .36
    if 51 <= x <= 121 and 69 <= y <= 151 and cream:
        return "coat"
    return None


def rgb(hex_color):
    return tuple(int(hex_color[offset:offset+2], 16) for offset in (1, 3, 5))


def luma(rgb_color):
    return sum(component * factor for component, factor in zip(rgb_color, (.2126, .7152, .0722)))


def tint(pixel, reference, target):
    ref_light, target_light = luma(reference), luma(target)
    delta = (target_light - ref_light) * .42
    strength = .65 + min(luma(pixel) / 100, 1) * .35
    shifts = [(target[i] - target_light) - (reference[i] - ref_light) for i in range(3)]
    return tuple(max(0, min(255, round(source + delta + strength * shift)))
                 for source, shift in zip(pixel, shifts))


def apply_palette(image, mask, colors):
    changes = {
        number: (rgb(default), rgb(colors[key]))
        for key, (number, default) in CHANNELS.items() if key in colors
    }
    result = image.copy()
    output = result.load()
    for y in range(image.height):
        for x in range(image.width):
            pixel = output[x, y]
            operation = changes.get(mask.getpixel((x, y)))
            if pixel[3] and operation:
                output[x, y] = (*tint(pixel[:3], *operation), pixel[3])
    return result


def write_skin_textures(parts, prefix, source_dir, parts_dir, output):
    """Build masks using bind-pose pixels before the skill packs the regions."""
    rig = json.loads((source_dir / f"{prefix}.json").read_text(encoding="utf-8"))
    joint_positions = {}
    for name, bone in rig["bones"].items():
        px, py = joint_positions.get(bone["parent"], (0, 0))
        x, y = bone["offset"]
        joint_positions[name] = (px + x, py + y)
    masks = {}
    variants = {name: {} for name in PRESETS}
    for part, identifier in parts:
        with Image.open(parts_dir / f"{identifier}.png") as file:
            sprite = file.convert("RGBA")
        bx, by = joint_positions[part["bone"]]
        px, py = part["pivot"]
        mask = Image.new("L", sprite.size)
        pixels = mask.load()
        for x in range(sprite.width):
            for y in range(sprite.height):
                color = sprite.getpixel((x,y))
                if not color[3]:
                    continue
                channel = mask_channel(bx - px + x, by - py + y, *color[:3])
                if channel:
                    pixels[x, y] = CHANNELS[channel][0]
        masks[identifier] = mask
        for preset, colors in PRESETS.items():
            variant = apply_palette(sprite, mask, colors)
            if variant.tobytes() != sprite.tobytes():
                region = f"{preset}-{identifier}"
                variant.save(parts_dir / f"{region}.png")
                variants[preset][identifier] = region
    (output / "color-palettes.json").write_text(json.dumps({
        "channels": {key: {"id": number, "base": color} for key, (number, color) in CHANNELS.items()},
        "presets": {"original": {}, **PRESETS},
    }, indent=2), encoding="utf-8")
    return masks, variants


def finalize_masks_and_skins(skeleton, atlas, texture, output, masks, variants):
    with Image.open(texture) as file:
        packed = Image.new("L", file.size)
    for region, x, y, width, height in re.findall(
        r"^([\w-]+)\n +rotate: false\n +xy: (\d+), (\d+)\n +size: (\d+), (\d+)",
        atlas.read_text(encoding="utf-8"), flags=re.M,
    ):
        if region in masks:
            assert masks[region].size == (int(width), int(height))
            packed.paste(masks[region], (int(x), int(y)))
    packed.save(output / "color-mask.png")
    data = json.loads(skeleton.read_text(encoding="utf-8"))
    default = data["skins"][0]["attachments"]
    for name, replacements in variants.items():
        data["skins"].append({"name": name, "attachments": {
            slot: {identifier: {**region, "path": replacements.get(identifier, identifier)}
                   for identifier, region in attachments.items()}
            for slot, attachments in default.items()
        }})
    skeleton.write_text(json.dumps(data, indent=2), encoding="utf-8")
