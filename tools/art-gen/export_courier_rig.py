"""Export a layered courier rig, an atlas and a printable anchor diagram."""
import json
from pathlib import Path

from PIL import Image, ImageDraw

from courier_detail import split_source, fill_underlay, sword
from courier_generated_parts import register_generated


OUT = Path(__file__).resolve().parents[2] / "public/assets/pixel-art-review"
SIZE = (224, 216)
INK = "#2b2630"
BONES = {
    "root": (None, 85, 201), "hips": ("root", 85, 141),
    "chest": ("hips", 86, 95), "head": ("chest", 87, 65),
    "shoulder_far": ("chest", 71, 93), "elbow_far": ("shoulder_far", 61, 113),
    "wrist_far": ("elbow_far", 60, 132),
    "shoulder_near": ("chest", 104, 95), "elbow_near": ("shoulder_near", 115, 112),
    "wrist_near": ("elbow_near", 132, 102),
    "hip_far": ("hips", 74, 143), "knee_far": ("hip_far", 72, 166),
    "ankle_far": ("knee_far", 72, 186),
    "hip_near": ("hips", 93, 143), "knee_near": ("hip_near", 94, 166),
    "ankle_near": ("knee_near", 98, 186),
    "cape": ("chest", 70, 87), "hat": ("head", 90, 27),
    "belt": ("hips", 85, 126), "grip": ("wrist_near", 132, 102),
}


def blank():
    return Image.new("RGBA", SIZE)


def polygon(image, points, fill, outline=INK):
    ImageDraw.Draw(image).polygon(points, fill=fill, outline=outline, width=2)


def segment(start, end, half_width, fill, shadow, light):
    image = blank()
    draw = ImageDraw.Draw(image)
    path = (start, end)
    draw.line(path, fill=INK, width=2 * half_width + 3)
    for x, y in path:
        draw.ellipse((x-half_width-1, y-half_width-1, x+half_width+1, y+half_width+1), fill=INK)
    draw.line(path, fill=shadow, width=2 * half_width)
    for x, y in path:
        draw.ellipse((x-half_width, y-half_width, x+half_width, y+half_width), fill=shadow)
    draw.line([(x - 1, y - 2) for x, y in path], fill=fill, width=half_width + 2)
    draw.line([(x - 3, y - 3) for x, y in path], fill=light, width=2)
    return image


def make_parts():
    source = split_source()
    parts = []

    def add(name, bone, image, group=None, anchor=None):
        parts.append((name, bone, image, group, anchor or BONES[bone][1:]))

    add("Cape", "cape", source["cape"], "cape")
    for side in ("far", "near"):
        hip = BONES[f"hip_{side}"][1:]
        knee = BONES[f"knee_{side}"][1:]
        ankle = BONES[f"ankle_{side}"][1:]
        add(f"{side.title()} base thigh", f"hip_{side}", segment(hip, knee, 6, "#ad765e", "#70493d", "#d7986d"))
        add(f"{side.title()} base shin", f"knee_{side}", segment(knee, ankle, 5, "#c48660", "#804d3b", "#e1a778"))
        add(f"{side.title()} trouser thigh", f"hip_{side}",
            segment(hip, knee, 8, "#675459", "#463d48", "#997265"), "pants")
        add(f"{side.title()} trouser shin", f"knee_{side}",
            segment(knee, ankle, 7, "#675459", "#463d48", "#997265"), "pants")
        x, y = ankle
        foot = blank()
        polygon(foot, [(x-5,y-5),(x+4,y-5),(x+5,y+2),(x+11,y+7),(x+10,y+11),
                       (x-6,y+11),(x-7,y+7)], "#c48660")
        add(f"{side.title()} foot", f"ankle_{side}", foot)
        boot = blank()
        polygon(boot, [(x-8,y-8),(x+6,y-8),(x+7,y),(x+14,y+5),(x+15,y+13),
                       (x-9,y+13),(x-10,y+10)], "#5c413b")
        d = ImageDraw.Draw(boot)
        d.line((x-7,y-3,x+5,y-3), fill="#9f775a", width=3)
        d.line((x-6,y+9,x+12,y+9), fill="#886450", width=2)
        add(f"{side.title()} boot", f"ankle_{side}", boot, "boots")

    def sleeve(side):
        shoulder = BONES[f"shoulder_{side}"][1:]
        elbow = BONES[f"elbow_{side}"][1:]
        wrist = BONES[f"wrist_{side}"][1:]
        add(f"{side.title()} base upper arm", f"shoulder_{side}",
            segment(shoulder, elbow, 6, "#c78459", "#824d3b", "#e5a979"))
        add(f"{side.title()} base forearm", f"elbow_{side}",
            segment(elbow, wrist, 4, "#c78459", "#824d3b", "#e5a979"))
        add(f"{side.title()} upper sleeve", f"shoulder_{side}",
            segment(shoulder, elbow, 8, "#b99c72", "#65503d", "#ecd2a5"), "coat")
        add(f"{side.title()} forearm sleeve", f"elbow_{side}",
            segment(elbow, wrist, 6, "#b99c72", "#65503d", "#ecd2a5"), "coat")
        x,y = wrist
        glove = blank()
        polygon(glove, [(x-7,y-5),(x+4,y-7),(x+8,y-2),(x+6,y+6),(x-1,y+8),(x-7,y+4)], "#894f3e")
        ImageDraw.Draw(glove).line((x-4,y-3,x+4,y-4), fill="#d59264", width=2)
        if side == "near":
            blade = blank()
            blade.alpha_composite(sword(), (7, 3))
            add("Sword", "grip", blade, "sword")
        add(f"{side.title()} glove", f"wrist_{side}", glove, "glove")
        skin = blank()
        polygon(skin, [(x-6,y-4),(x+3,y-7),(x+7,y-2),(x+6,y+5),(x-1,y+7),(x-7,y+3)], "#ce8758")
        ImageDraw.Draw(skin).line((x-3,y-3,x+4,y-4), fill="#efaf76", width=2)
        add(f"{side.title()} bare hand", f"wrist_{side}", skin, "bare")

    sleeve("far")
    hips = blank()
    polygon(hips, [(69,128),(99,129),(103,148),(96,155),(85,152),(76,156),(68,147)],
            "#5a5363")
    add("Base shorts", "hips", hips)
    shirt = blank()
    polygon(shirt, [(69,90),(80,81),(91,81),(105,92),(104,115),(97,139),
                   (72,138),(69,117)], "#7a958d")
    ImageDraw.Draw(shirt).line([(75,88),(83,86),(92,87)],fill="#adc1a3",width=2)
    add("Base torso", "chest", shirt)
    torso = fill_underlay("outfit")
    torso.alpha_composite(source["outfit"])
    # Keep the coat and remove pixels assigned to the original baked-in arms.
    torso = torso.crop((64,70,112,153))
    coat = blank()
    coat.alpha_composite(torso,(64,70))
    polygon(coat, [(70,91),(78,82),(93,79),(102,85),(111,95),(108,112),(96,125),(70,113)], "#c6a674")
    d = ImageDraw.Draw(coat)
    d.line([(79,86),(86,92),(97,85)], fill="#f1d7a5", width=3)
    d.line([(88,94),(86,119)], fill="#704b3d", width=3)
    add("Coat torso", "chest", coat, "coat")
    belt = blank()
    polygon(belt, [(67,119),(101,122),(102,129),(69,127)], "#634234")
    d = ImageDraw.Draw(belt)
    d.rectangle((82,120,92,129), fill="#d8a85c", outline=INK, width=2)
    d.rectangle((85,123,89,126), fill="#573a37")
    add("Belt", "belt", belt, "belt")

    hair_back = fill_underlay("hair_back")
    hair_back.alpha_composite(source["hair_back"])
    add("Back hair", "head", hair_back, "hair")
    head = blank()
    for layer in ("body", "face", "eyes"):
        head.alpha_composite(source[layer].crop((63, 32, 115, 71)), (63, 32))
    add("Head and eyes", "head", head)
    add("Front hair", "head", source["hair_front"], "hair")
    hat = blank()
    polygon(hat, [(70,32),(72,28),(76,17),(90,14),(101,22),(108,31),(114,34),
                  (108,39),(77,39),(68,37)], "#396065")
    d = ImageDraw.Draw(hat)
    d.line([(75,31),(95,28),(106,32)], fill="#dfac67", width=3)
    d.line([(77,24),(86,19),(94,19)], fill="#78a29a", width=2)
    add("Hat", "hat", hat, "hat")
    sleeve("near")
    return parts


def export(parts, prefix, title, joints=BONES):
    atlas = Image.new("RGBA", (640, 360))
    entries = []
    x, y, row = 0, 0, 0
    for name, bone, image, group, (px, py) in parts:
        left, top, right, bottom = image.getbbox()
        width, height = right - left, bottom - top
        if x + width + 2 > atlas.width:
            x, y, row = 0, y + row + 2, 0
        if y + height > atlas.height:
            raise ValueError("Rig atlas is full")
        atlas.paste(image.crop((left, top, right, bottom)), (x, y))
        entries.append({"name": name, "bone": bone, "rect": [x,y,width,height],
                        "pivot": [px-left,py-top], "group": group})
        x += width + 2
        row = max(row, height)
    atlas.crop((0, 0, atlas.width, y + row)).save(OUT / f"{prefix}-atlas.png")
    bones = {}
    for name, (parent, x, y) in joints.items():
        _, bx, by = joints[parent] if parent else (None, 0, 0)
        bones[name] = {"parent": parent, "offset": [x-bx, y-by]}
    (OUT / f"{prefix}.json").write_text(json.dumps({"size": SIZE, "bones": bones, "parts": entries}, indent=2),
                                         encoding="utf-8")

    plate = Image.new("RGB", (1010, max(510, 70 + ((len(parts) + 3) // 4) * 95)), "#223341")
    d = ImageDraw.Draw(plate)
    d.text((24, 22), title, fill="#fff0d1")
    d.text((24, 44), "Orange = joint or attachment pivot", fill="#e1b879")
    assembled = blank()
    for _, _, art, group, _ in parts:
        if group != "bare":
            assembled.alpha_composite(art)
    enlarged = assembled.resize((448,432), Image.Resampling.NEAREST)
    plate.paste(enlarged,(8,58),enlarged)
    for parent, x, y in joints.values():
        x, y = 8+2*x,58+2*y
        if parent:
            _, px, py = joints[parent]
            d.line((8+2*px,58+2*py,x,y), fill="#f2d299", width=2)
        d.ellipse((x-3,y-3,x+3,y+3), fill="#ffac56", outline="#3a2c30")
    for idx, entry in enumerate(entries):
        sx,sy,w,h = entry["rect"]
        px,py = entry["pivot"]
        col, row = idx % 4, idx // 4
        cx, cy = 418+145*col, 65+95*row
        sprite = atlas.crop((sx,sy,sx+w,sy+h))
        left, top = cx+(96-w)//2,cy+(71-h)//2
        plate.paste(sprite,(left,top),sprite)
        ax,ay = left+px,top+py
        d.ellipse((ax-2,ay-2,ax+2,ay+2), fill="#ffac56")
        d.text((cx,cy+75),entry["name"],fill="#fff0d1")
    plate.save(OUT / f"{prefix}-review.png")


if __name__ == "__main__":
    reference = make_parts()
    export(reference, "courier-rig", "TIDEPATH COURIER / 2D RIG")
    generated = register_generated(reference, OUT, SIZE, BONES)
    export(generated, "courier-rig-generated", "TIDEPATH COURIER / GENERATED ATTACHMENTS")
