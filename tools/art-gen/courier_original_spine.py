"""Partition the supplied courier PNG into registered Spine attachments."""
from collections import deque

from PIL import Image, ImageChops, ImageDraw


SIZE = (224, 216)
ORIGIN = (86, 201)
# The rest pose is drawn on a 192 px reference height, with room to swing right.
JOINTS = {
    "root": (None, *ORIGIN),
    "hips": ("root", 85, 143),
    "chest": ("hips", 92, 142),
    "head": ("chest", 92, 66),
    "cape": ("chest", 62, 93),
    "shoulder_near": ("chest", 110, 100),
    "elbow_near": ("shoulder_near", 116, 106),
    "wrist_near": ("elbow_near", 126, 99),
    "grip": ("wrist_near", 126, 99),
}
MASKS = (
    ("Original head and hair", "head", [(40,0),(124,0),(124,54),(117,61),(105,67),(102,71),
                                       (87,71),(78,66),(66,67),(64,74),(43,81)]),
    ("Original grip hand", "wrist_near", [(116,100),(120,94),(124,91),(131,91),(135,94),
                                        (133,100),(131,104),(128,108),(120,107)]),
    ("Original lantern staff", "grip", [(125,50),(160,50),(160,99),(135,99),(131,110),
                                       (121,137),(115,138),(115,126),(120,105),(124,92),(129,77)]),
    ("Original forearm sleeve", "elbow_near", [(111,103),(112,95),(121,93),(123,101),
                                             (122,109),(118,115),(114,114)]),
    ("Original upper sleeve", "shoulder_near", [(106,96),(112,94),(117,98),(117,109),
                                               (114,115),(108,116),(105,108)]),
    ("Original cape tail", "cape", [(0,96),(56,94),(61,92),(58,100),(54,113),(53,127),
                                    (57,141),(64,152),(63,163),(57,173),(0,173)]),
    ("Original trousers and boots", "hips", [(0,153),(65,153),(68,152),(90,152),(91,149),
                                             (100,150),(118,151),(224,151),(224,216),(0,216)]),
)


def remove_detached_fragments(mask):
    """Keep the main connected silhouette when a contour crosses an adjacent item."""
    points = {(x, y) for y in range(mask.height) for x in range(mask.width) if mask.getpixel((x, y))}
    groups = []
    while points:
        pending = deque([points.pop()])
        component = []
        while pending:
            x, y = pending.popleft()
            component.append((x, y))
            for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, 1), (1, -1), (-1, -1)):
                neighbor = x + dx, y + dy
                if neighbor in points:
                    points.remove(neighbor)
                    pending.append(neighbor)
        groups.append(component)
    trimmed = Image.new("L", mask.size)
    draw = ImageDraw.Draw(trimmed)
    for component in groups:
        if len(component) >= 5:
            draw.point(component, fill=255)
    return trimmed


def source_frame(path):
    with Image.open(path) as file:
        source = file.convert("RGBA")
    alpha = source.getchannel("A").point(lambda value: 255 if value >= 128 else 0)
    opaque = alpha.getbbox()
    if not opaque:
        raise ValueError("The source image has no visible pixels")
    source = source.crop(opaque)
    source.thumbnail((150, 192), Image.Resampling.LANCZOS)
    source.putalpha(source.getchannel("A").point(lambda value: 255 if value >= 128 else 0))
    frame = Image.new("RGBA", SIZE)
    frame.alpha_composite(source, (25, 202 - source.height))
    return frame


def make_original_parts(path):
    frame = source_frame(path)
    remaining = frame.getchannel("A")
    parts = {}
    for name, bone, polygon in MASKS:
        mask = Image.new("L", SIZE)
        ImageDraw.Draw(mask).polygon(polygon, fill=255)
        alpha = ImageChops.multiply(mask, remaining)
        if bone in {"grip", "wrist_near"}:
            alpha = remove_detached_fragments(alpha)
        layer = frame.copy()
        layer.putalpha(alpha)
        parts[bone] = (name, bone, layer, None, JOINTS[bone][1:])
        remaining = ImageChops.subtract(remaining, alpha)
    torso = frame.copy()
    torso.putalpha(remaining)
    parts["chest"] = ("Original coat and sash", "chest", torso, None, JOINTS["chest"][1:])
    result = [parts[bone] for bone in ("hips", "cape", "chest", "head", "shoulder_near",
                                      "elbow_near", "grip", "wrist_near")]
    assembled = Image.new("RGBA", SIZE)
    for _, _, layer, _, _ in result:
        assembled.alpha_composite(layer)
    if assembled.tobytes() != frame.tobytes():
        raise ValueError("The rest pose must exactly reconstruct the normalized source")
    return result
