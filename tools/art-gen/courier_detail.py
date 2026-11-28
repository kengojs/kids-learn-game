"""Split the approved courier design into registered, recolorable pixel layers."""
from collections import deque
from math import cos, hypot, radians, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw


SIZE = (224, 216)
GRIP = (125, 99)
SHOULDER = (105, 94)
ELBOW = (111, 108)
ROOT = (86, 201)
SOURCE = Path(__file__).with_name("source") / "tidepath-courier.png"

# Masks are traced in source pixel coordinates, from front to back.
REGIONS = {
    "eyes": [[(87, 48), (91, 48), (90, 54), (87, 54)],
             [(102, 48), (106, 48), (105, 54), (102, 54)]],
    "accessory": [[(62, 60), (67, 61), (69, 65), (67, 68), (63, 66)]],
    "hand": [[(118, 97), (121, 94), (124, 91), (130, 92), (134, 94), (132, 98),
             (131, 102), (128, 107), (122, 106), (118, 104)]],
    "weapon": [[(125, 51), (158, 48), (160, 98), (134, 98), (132, 107),
                (124, 136), (116, 135), (115, 127), (118, 113), (121, 104),
                (124, 94), (127, 81), (129, 75), (126, 70)]],
    "hair_back": [[(45, 58), (62, 60), (66, 62), (70, 64), (66, 69), (58, 70),
                   (55, 79), (46, 79), (45, 70)]],
    "hair_front": [[(46, 43), (49, 34), (55, 23), (71, 24), (69, 16), (80, 8),
                    (112, 9), (127, 25), (125, 38), (124, 48), (118, 59), (112, 63),
                    (108, 65), (105, 60), (109, 51), (107, 44), (103, 45), (100, 52),
                    (97, 54), (96, 47), (92, 40), (90, 35), (86, 35), (82, 43),
                    (80, 48), (80, 55), (84, 58), (79, 59), (77, 54), (74, 51),
                    (71, 50), (70, 56), (65, 60), (60, 58), (54, 60), (48, 54)]],
    "face": [[(69, 46), (106, 36), (112, 46), (113, 55), (111, 61), (106, 66),
              (105, 70), (93, 74), (82, 68), (77, 65), (66, 61), (67, 53)]],
    "boots": [[(56, 173), (111, 173), (117, 203), (57, 203)]],
    "cape": [[(0, 94), (55, 94), (67, 87), (79, 84), (72, 91), (65, 96),
              (58, 101), (54, 115), (54, 121), (55, 127), (57, 138), (61, 148),
              (63, 153), (61, 159), (62, 167), (59, 173), (0, 173)]],
    "cape_mantle": [[(56, 94), (59, 79), (65, 73), (70, 71), (80, 72), (86, 75),
              (94, 79), (101, 75), (108, 78), (112, 92), (106, 89), (98, 84),
              (93, 85), (83, 91), (74, 95), (62, 101)]],
    "arm": [[(105, 94), (113, 92), (122, 91), (123, 99), (121, 105),
             (119, 112), (115, 116), (109, 117), (103, 114), (101, 108), (102, 100)]],
    "outfit": [[(53, 107), (59, 94), (71, 82), (77, 70), (100, 69), (108, 81),
                (110, 92), (119, 95), (119, 106), (110, 116), (113, 126),
                (120, 150), (104, 160), (93, 149), (64, 155), (53, 139), (52, 121)]],
}


def split_source():
    source = Image.new("RGBA", SIZE)
    with Image.open(SOURCE) as file:
        source.alpha_composite(file.convert("RGBA"))
    remaining = source.getchannel("A")
    layers = {}
    for slot, polygons in REGIONS.items():
        mask = Image.new("L", SIZE)
        draw = ImageDraw.Draw(mask)
        for polygon in polygons:
            draw.polygon(polygon, fill=255)
        layer = source.copy()
        layer.putalpha(ImageChops.multiply(remaining, mask))
        layers[slot] = layer
        remaining = ImageChops.subtract(remaining, mask)
    layers["body"] = source.copy()
    layers["body"].putalpha(remaining)
    remove_specks(layers["weapon"])
    return layers


def remove_specks(image):
    alpha = image.getchannel("A")
    pending = {(x, y) for y in range(SIZE[1]) for x in range(SIZE[0]) if alpha.getpixel((x, y))}
    while pending:
        first = pending.pop()
        component = [first]
        queue = deque([first])
        while queue:
            x, y = queue.popleft()
            for neighbor in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if neighbor in pending:
                    pending.remove(neighbor)
                    queue.append(neighbor)
                    component.append(neighbor)
        if len(component) < 9:
            for pixel in component:
                alpha.putpixel(pixel, 0)
    image.putalpha(alpha)


def recolor(image, slot, variant):
    if variant not in {"copper", "blue", "scout"}:
        return image.copy()
    pixels = []
    for r, g, b, a in image.getdata():
        if a and slot.startswith("hair") and b >= r - 4 and g > r * 1.1:
            light = g / 150
            r, g, b = min(255, round(30 + light * 128)), round(22 + light * 63), round(26 + light * 38)
        elif a and slot == "eyes" and r > g * 1.1 and 20 < r < 155:
            r, g, b = round(r * .48), min(255, round(r * 1.25 + 17)), min(255, round(r * 1.5 + 28))
        elif a and slot == "outfit" and r > 112 and r > g > b and g > r * .69:
            r, g, b = round(r * .48), round(g * .69), round(b * .68 + 12)
        pixels.append((r, g, b, a))
    result = Image.new("RGBA", SIZE)
    result.putdata(pixels)
    return result


def sword():
    image = Image.new("RGBA", SIZE)
    d = ImageDraw.Draw(image)
    d.polygon([(123, 94), (143, 59), (155, 52), (154, 66), (134, 101)],
              fill="#c3d6d5", outline="#242c34", width=2)
    d.polygon([(128, 95), (150, 57), (151, 63), (132, 98)], fill="#7394a4")
    d.line([(130, 91), (150, 57)], fill="#f4f1cd", width=2)
    d.line([(131, 92), (117, 114)], fill="#2b2025", width=8)
    d.line([(129, 95), (119, 111)], fill="#81513a", width=4)
    d.polygon([(119, 91), (122, 88), (137, 98), (136, 103), (131, 103), (119, 96)],
              fill="#c18a48", outline="#32242b")
    d.point((125, 94), fill="#ffe4a4")
    return image


# Torso offset, weapon angle, hand position, elbow position. Feet are planted.
POSES = [
    (0, 0, 0, GRIP, ELBOW), (0, 1, 0, GRIP, ELBOW),
    (-2, 1, 15, (122, 94), (109, 107)),
    (-5, 1, 38, (115, 83), (103, 102)),
    (-4, 0, 22, (122, 83), (108, 102)),
    (1, -1, -23, (133, 87), (119, 101)),
    (6, -1, -61, (143, 93), (126, 100)),
    (5, 0, -75, (141, 103), (123, 105)),
    (3, 1, -46, (135, 106), (119, 109)),
    (1, 1, -20, (129, 102), (114, 110)),
    (0, 0, 0, GRIP, ELBOW),
    (-7, 2, 12, (120, 104), (108, 113)), (0, 0, 0, GRIP, ELBOW),
    (-1, 0, 9, (120, 95), (109, 108)),
    (-3, 0, 18, (116, 86), (104, 106)),
    (-3, -1, 26, (115, 76), (101, 101)),
    (-2, -2, 16, (121, 74), (103, 98)),
    (0, -2, 1, (128, 76), (109, 97)),
    (3, -2, -21, (136, 82), (116, 98)),
    (5, -1, -47, (142, 91), (124, 101)),
    (4, 0, -52, (141, 97), (124, 106)),
    (3, 0, -43, (138, 103), (121, 109)),
    (2, 1, -28, (134, 104), (118, 111)),
    (1, 1, -13, (128, 101), (113, 109)),
    (0, 0, 0, GRIP, ELBOW),
]


def shear_at(y, dx):
    return round(dx * max(0, min(1, (174 - y) / 100)))


def shift(point, dx, dy):
    x, y = point
    return x + shear_at(y, dx), y + shear_at(y, dy)


def wrist_pose(index):
    dx, dy, angle, hand, _ = POSES[index]
    return shift(hand, dx, dy), angle


SLEEVE_SLOTS = ("sleeve_upper", "sleeve_forearm", "sleeve_shoulder", "sleeve_cuff")
SLEEVE_PALETTES = {
    "courier": ("#664830", "#b59a73", "#edcda0", "#426d66"),
    "scout": ("#30443b", "#577464", "#91a98a", "#c19d62"),
}


def tailored_segment(draw, start, end, start_width, end_width, colors):
    """Draw cloth around a bone, with hard edges and a highlight along the sleeve."""
    shade, cloth, light, _ = colors
    vx, vy = end[0] - start[0], end[1] - start[1]
    length = hypot(vx, vy)
    ux, uy = vx / length, vy / length
    nx, ny = -uy, ux
    if ny > 0:
        nx, ny = -nx, -ny

    def point(t, side):
        width = start_width + (end_width - start_width) * t
        return round(start[0] + vx * t + nx * width * side), round(start[1] + vy * t + ny * width * side)

    draw.polygon([point(0, -1), point(0, 1), point(1, 1), point(1, -1)],
                 fill=shade, outline="#282229", width=2)
    draw.polygon([point(.06, -.30), point(.09, .66), point(.88, .71), point(.98, -.24)], fill=cloth)
    draw.line([point(.23, .48), point(.45, .58), point(.72, .50)], fill=light, width=2)
    draw.line([point(.77, -.54), point(.87, -.18)], fill=shade, width=2)


def draw_sleeve(index, slot, variant):
    dx, dy, _, hand, elbow = POSES[index]
    hand = shift(hand, dx, dy)
    elbow = shift(elbow, dx, dy)
    shoulder = shift(SHOULDER, dx, dy)
    image = Image.new("RGBA", SIZE)
    d = ImageDraw.Draw(image)
    colors = SLEEVE_PALETTES[variant]
    shade, cloth, light, trim = colors
    sx, sy = shoulder
    ex, ey = elbow
    hx, hy = hand
    vx, vy = hx - ex, hy - ey
    length = hypot(vx, vy)
    ux, uy = vx / length, vy / length
    if slot == "sleeve_shoulder":
        # This panel overlaps the torso seam when the arm changes direction.
        d.polygon([(sx - 8, sy - 5), (sx, sy - 8), (sx + 6, sy - 3), (sx + 7, sy + 3),
                   (sx + 2, sy + 7), (sx - 6, sy + 6), (sx - 8, sy + 2)],
                  fill=shade, outline="#282229", width=2)
        d.polygon([(sx - 6, sy - 3), (sx, sy - 6), (sx + 4, sy - 2),
                   (sx + 4, sy + 2), (sx - 4, sy + 4)], fill=cloth)
        d.line([(sx - 4, sy - 3), (sx, sy - 5), (sx + 2, sy - 3)], fill=light, width=2)
    elif slot == "sleeve_upper":
        # Round fabric volume remains behind the moving elbow.
        d.ellipse((ex - 7, ey - 7, ex + 7, ey + 7), fill=shade, outline="#282229", width=2)
        tailored_segment(d, shoulder, elbow, 7, 6, colors)
    elif slot == "sleeve_forearm":
        back = (ex - 3 * ux, ey - 3 * uy)
        wrist = (hx - 3 * ux, hy - 3 * uy)
        tailored_segment(d, back, wrist, 6.5, 5, colors)
    else:
        start = (hx - 7 * ux, hy - 7 * uy)
        end = (hx + ux, hy + uy)
        tailored_segment(d, start, end, 6, 5, (shade, trim, light, trim))
    return image


def fill_underlay(slot):
    image = Image.new("RGBA", SIZE)
    d = ImageDraw.Draw(image)
    if slot == "outfit":
        d.polygon([(61, 92), (66, 79), (74, 73), (84, 74), (95, 81), (105, 76),
                   (110, 88), (108, 105), (100, 115), (61, 112), (55, 107)],
                  fill="#b89a6e", outline="#33282a", width=2)
        d.polygon([(64, 91), (73, 77), (81, 77), (92, 84), (85, 96), (63, 105)],
                  fill="#e7cb98")
        d.line([(68, 84), (76, 80), (86, 84), (94, 88)], fill="#f5e0b7", width=2)
    else:
        d.polygon([(60, 62), (65, 59), (70, 61), (71, 66), (66, 70), (61, 68)],
                  fill="#23474f", outline="#202630")
        d.line([(62, 64), (65, 62), (68, 62)], fill="#3e7579", width=2)
        d.line([(64, 68), (67, 66), (70, 65)], fill="#172f39")
    return image


def spell_effect(index, variant):
    image = Image.new("RGBA", SIZE)
    if not 14 <= index <= 22:
        return image
    d = ImageDraw.Draw(image)
    release = 19
    (x, y), angle = wrist_pose(min(index, release))
    tip_x, tip_y = (20, -17) if variant == "wand" else (30, -47)
    angle = radians(angle)
    x += round(tip_x * cos(angle) + tip_y * sin(angle))
    y += round(-tip_x * sin(angle) + tip_y * cos(angle))
    age = max(0, index - 19)
    if index < 19:
        cx, cy, radius = x, y, index - 11
    else:
        travel_per_frame = 7 if variant == "wand" else 3
        cx, cy, radius = x + age * travel_per_frame, y - age * 3, max(2, 9 - age * 2)
    bright = "#eaf9cd" if variant == "wand" else "#ffebaf"
    edge = "#5bbdb6" if variant == "wand" else "#ca9564"
    d.polygon([(cx, cy - radius), (cx + radius, cy), (cx, cy + radius), (cx - radius, cy)],
              outline=edge, width=2)
    d.line((cx - radius // 2, cy, cx + radius // 2, cy), fill=bright, width=2)
    d.line((cx, cy - radius // 2, cx, cy + radius // 2), fill=bright, width=2)
    for px, py in ((cx - radius - 3, cy - 3), (cx + radius + 2, cy + 4), (cx + 3, cy - radius - 4)):
        d.rectangle((px, py, px + 1, py + 1), fill=edge)
    return image


def sword_hand():
    image = Image.new("RGBA", SIZE)
    d = ImageDraw.Draw(image)
    d.polygon([(119, 97), (123, 94), (128, 94), (132, 98), (130, 103),
               (126, 105), (121, 103)], fill="#b96c43", outline="#34242a", width=2)
    d.line([(122, 98), (125, 96), (129, 98)], fill="#edaa70", width=2)
    d.line([(126, 100), (129, 101)], fill="#804430")
    return image


def pose_layer(image, slot, index):
    dx, dy, _, _, _ = POSES[index]
    if slot in {"weapon", "hand"}:
        (x, y), angle = wrist_pose(index)
        if slot == "hand":
            angle = round(angle * .65)
        image = image.rotate(angle, resample=Image.Resampling.NEAREST, center=GRIP)
        moved = Image.new("RGBA", SIZE)
        moved.alpha_composite(image, (x - GRIP[0], y - GRIP[1]))
        return moved
    if slot == "boots" or (not dx and not dy):
        return image
    result = Image.new("RGBA", SIZE)
    for output_y in range(174):
        candidates = range(max(0, output_y - abs(dy)), min(174, output_y + abs(dy) + 1))
        source_y = min(candidates, key=lambda y: abs(y + shear_at(y, dy) - output_y))
        row = image.crop((0, source_y, SIZE[0], source_y + 1))
        result.alpha_composite(row, (shear_at(source_y, dx), output_y))
    result.alpha_composite(image.crop((0, 174, SIZE[0], SIZE[1])), (0, 174))
    return result


def make_parts(slots):
    source = split_source()
    for slot in ("outfit", "hair_back"):
        fill = fill_underlay(slot)
        fill.alpha_composite(source[slot])
        source[slot] = fill

    def frames_for(slot, variant):
        if slot == "spell_fx":
            return [spell_effect(index, variant) for index in range(len(POSES))]
        if slot in SLEEVE_SLOTS:
            return [draw_sleeve(index, slot, variant) for index in range(len(POSES))]
        if slot == "weapon" and variant == "sword":
            art = sword()
        elif slot == "hand" and variant == "sword":
            art = sword_hand()
        else:
            art = recolor(source[slot], slot, variant)
        return [pose_layer(art, slot, index) for index in range(len(POSES))]

    return {
        (slot, variant): frames_for(slot, variant)
        for slot, variants in slots.items()
        for variant in variants
    }


def detailed_anchors(index):
    dx, dy, _, _, elbow = POSES[index]
    anchors = {
        "root": ROOT, "shadow": ROOT, "head": (88, 34), "face": (92, 51),
        "eye_L": (89, 51), "eye_R": (104, 51), "shoulder_main": SHOULDER,
        "elbow_main": elbow, "hand_off": (62, 123), "back": (69, 87), "hit": (92, 95),
    }
    return {
        name: shift(point, dx, dy) for name, point in anchors.items()
    } | {"hand_main": wrist_pose(index)[0], "weapon_grip": wrist_pose(index)[0]}
