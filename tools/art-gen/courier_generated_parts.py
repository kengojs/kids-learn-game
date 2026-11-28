"""Register generated artwork to the shared courier bind pose."""
from math import hypot

from PIL import Image


def read_sheet(path, columns, rows, row_edges=None):
    with Image.open(path) as image:
        sheet = image.convert("RGBA")
    alpha = sheet.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
    sheet.putalpha(alpha)
    edges = row_edges or [sheet.height * row // rows for row in range(rows + 1)]
    return [
        trim(sheet.crop((sheet.width * col // columns, edges[row],
                         sheet.width * (col + 1) // columns, edges[row + 1])))
        for row in range(rows) for col in range(columns)
    ]


def trim(image):
    box = image.getchannel("A").getbbox()
    if not box:
        raise ValueError("Missing transparent rig attachment")
    return image.crop(box)


def placed(image, size, box):
    x, y, width, height = box
    frame = Image.new("RGBA", size)
    frame.alpha_composite(image.resize((width, height), Image.Resampling.NEAREST), (x, y))
    return frame


def along_bone(image, size, source_axis, start, end, thickness=1):
    """Map two landmarks on the cropped image to the joint centres in the rest pose."""
    (ax, ay), (bx, by) = source_axis
    x, y = ax * image.width, ay * image.height
    vx, vy = bx * image.width - x, by * image.height - y
    dx, dy = end[0] - start[0], end[1] - start[1]
    source_length, target_length = hypot(vx, vy), hypot(dx, dy)
    u, v = dx / target_length, dy / target_length
    # Inverse mapping: sample along and perpendicular to the source bone.
    a = (vx * u + vy * v / thickness) / target_length
    b = (vx * v - vy * u / thickness) / target_length
    c = (vy * u - vx * v / thickness) / target_length
    d = (vy * v + vx * u / thickness) / target_length
    assert source_length > 0
    return image.transform(
        size, Image.Transform.AFFINE,
        (a, b, x - a * start[0] - b * start[1], c, d, y - c * start[0] - d * start[1]),
        resample=Image.Resampling.NEAREST,
    )


def register_generated(parts, output, size, bones):
    anatomy = read_sheet(output / "courier-anatomy-study.png", 4, 3)
    costume = read_sheet(output / "courier-costume-study.png", 4, 3, (0, 395, 695, 1086))
    fixes = read_sheet(output / "courier-parts-corrections.png", 3, 1)
    # The correction sheet provides the head, coat trunk and glove without baked-in overlaps.
    boxes = {
        "Cape": (costume[9], (25, 76, 65, 90)),
        "Base torso": (anatomy[3], (65, 77, 47, 64)),
        "Coat torso": (fixes[1], (65, 70, 48, 83)),
        "Belt": (costume[10], (66, 119, 40, 32)),
        "Back hair": (anatomy[2], (48, 10, 70, 67)),
        "Head and eyes": (fixes[0], (65, 17, 51, 61)),
        "Front hair": (anatomy[1], (52, 9, 66, 45)),
        "Hat": (costume[11], (61, 10, 60, 31)),
        "Far boot": (costume[8], (62, 175, 24, 25)),
        "Near boot": (costume[8], (86, 175, 29, 25)),
        "Far glove": (fixes[2], (50, 123, 17, 19)),
        "Near glove": (fixes[2], (123, 92, 17, 19)),
        "Far bare hand": (anatomy[6], (51, 124, 17, 18)),
        "Near bare hand": (anatomy[7], (124, 94, 17, 18)),
    }
    # The two generated trouser and leg plates provide one attachment per type.
    # Share the shapes between both legs and register to each side's own joints.
    limbs = {}
    for side in ("far", "near"):
        label = side.title()
        near = side == "near"
        for part, image, axis, start, end, thickness in (
            ("base thigh", anatomy[10], ((.56,.14),(.49,.83)), "hip", "knee", .75),
            ("base shin", anatomy[11], ((.53,.13),(.52,.85)), "knee", "ankle", .8),
            ("trouser thigh", costume[6], ((.59,.15),(.43,.85)), "hip", "knee", .9),
            ("trouser shin", costume[7], ((.56,.14),(.49,.84)), "knee", "ankle", .95),
            ("base upper arm", anatomy[4 if near else 8],
                ((.68,.15),(.29,.81)) if near else ((.39,.13),(.66,.82)), "shoulder", "elbow", 1),
            ("base forearm", anatomy[5 if near else 9],
                ((.65,.13),(.28,.84)) if near else ((.29,.16),(.72,.83)), "elbow", "wrist", 1),
            ("upper sleeve", costume[1 if near else 4],
                ((.66,.16),(.37,.84)) if near else ((.64,.14),(.37,.84)), "shoulder", "elbow", 1.04),
            ("forearm sleeve", costume[2 if near else 5],
                ((.78,.16),(.24,.77)) if near else ((.19,.27),(.72,.71)), "elbow", "wrist", 1),
        ):
            limbs[f"{label} {part}"] = along_bone(
                image, size, axis, bones[f"{start}_{side}"][1:], bones[f"{end}_{side}"][1:], thickness
            )
    result = []
    for name, bone, original, group, pivot in parts:
        if name in boxes:
            image, box = boxes[name]
            art = placed(image, size, box)
        else:
            art = limbs.get(name, original)
        if name in ("Front hair", "Back hair"):
            group = "hair"
        result.append((name, bone, art, group, pivot))
    # The illustrated coat has a visible far armhole. The upper sleeve caps it.
    index = next(i for i, part in enumerate(result) if part[0] == "Far upper sleeve")
    shoulder = result.pop(index)
    index = next(i for i, part in enumerate(result) if part[0] == "Coat torso")
    result.insert(index + 1, shoulder)
    return result
