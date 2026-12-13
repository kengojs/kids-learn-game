"""Copy the generated characters into the game at their own pixel size (1x, on a 128 x 128 canvas, feet on the bottom
edge) and write the list with each one's height relative to the hero: python export.py

-> public/assets/chars/<sprite id>.png and src/ui/chars-hd.ts (project root)
"""
import os, re, subprocess, sys
from gen import CHARS, HERE

GAME = os.path.join(HERE, '..', '..')  # the project root (the web game)
DST = os.path.join(GAME, 'public', 'assets', 'chars')
os.makedirs(DST, exist_ok=True)


def sprite_id(cid):  # gen.py ids -> the game's sprite ids
    m = re.fullmatch(r'hero_(\d\d)', cid)
    return f'hero:avatar_{m.group(1)}' if m else cid


def rel(scale):  # 'the same' / 'about 85% of' -> 1 / 0.85
    m = re.search(r'(\d+)%', scale)
    return int(m.group(1)) / 100 if m else 1.0


# pictures that look toward the left of the screen (the game's drawn sprites all face right; battle mirrors enemies)
FACES_LEFT = {# the hero avatars (all but hero_04) and their weapon pictures look left
              'hero', 'hero_02', 'hero_03', 'hero_05', 'hero_06',
              'huff_pup', 'huff_wolf', 'little_wolf', 'firetail_fox', 'ember_kit', 'faded_wolf', 'shadow_cub',
              'stone_turtle', 'stick_bug', 'angry_bunny', 'angry_bee', 'volt_bunny', 'flare_fox', 'blaze_fox', 'sun_fox', 'tide_frog',
              # village NPCs whose walk frames step to the left (every one but red_hood; their standing pictures too)
              'pipi', 'pig_hay', 'pig_twig', 'pig_brick', 'momo', 'ranger', 'chief', 'smith', 'grocer', 'grandma', 'farmer', 'mason', 'tinker',
              # 杰克与魔豆: villagers that walk left, and the animals drawn looking left
              'jack', 'baker', 'peddler', 'field_rat', 'road_goat', 'vine_snake', 'giant_hound', 'cow', 'gold_hen',
              # evolved monster / fairy-tale pet forms (gen.py EVOS) drawn looking left
              'firetail_fox_2', 'firetail_fox_3', 'thunder_bull_2', 'thunder_bull_3', 'faded_wolf_2', 'huff_wolf_2', 'huff_wolf_3',
              'huff_pup_2', 'giant_hound_2', 'gold_hen_2', 'gold_hen_3', 'vine_snake_2', 'vine_snake_3', 'stick_bug_2', 'road_goat_2',
              # 三只山羊过桥: the goats (and their walk frames), the animals drawn looking left
              'goat_s', 'goat_m', 'big_goat', 'big_goat_2', 'bird', 'grass_locust', 'grass_locust_2', 'ember_fly', 'ember_fly_2',
              'river_pike', 'river_pike_2', 'stone_ram', 'stone_ram_2', 'stone_ram_3',
              # books 4–10 after the 2026-11-24 redraw, checked picture by picture (2026-11-25, compared with a second pass; date_monkey, great_shark, ali, houyi
              # look right). Story characters and their walk frames:
              'spark_hog', 'donkey_bard', 'dog', 'cat', 'wild_boar', 'raccoon_thief', 'oil_merchant',
              'grey_duckling', 'white_swan', 'little_swan', 'cottage_hen', 'fairy_snail', 'toto', 'field_crow',
              # monsters and their evolved forms
              'sun_lizard', 'sun_lizard_2', 'sun_lizard_3', 'bully_turkey', 'bully_turkey_2', 'bully_turkey_3',
              'mud_eel', 'mud_eel_2', 'mud_eel_3', 'frozen_pike', 'frozen_pike_2',
              'crack_turtle', 'crack_turtle_2', 'crack_turtle_3', 'frost_fox', 'frost_fox_2', 'frost_fox_3',
              'coin_magpie', 'coin_magpie_2', 'winged_monkey', 'winged_monkey_2', 'spark_hog_2',
              'donkey_bard_2', 'donkey_bard_3', 'wild_boar_2', 'wild_boar_3', 'raccoon_thief_2', 'raccoon_thief_3',
              'little_swan_2', 'little_swan_3', 'kunlun_tiger', 'kunlun_tiger_2', 'kunlun_tiger_3',
              'flame_bird', 'flame_bird_2', 'flame_bird_3', 'storm_ox', 'storm_ox_2', 'wood_termite', 'wood_termite_2',
              'wood_termite_3', 'wind_mouse', 'field_crow_2', 'field_crow_3',
              'black_bee', 'black_bee_2',
              # evolved forms checked as battle enemies (2026-12-13)
              'dizzy_sheep_2', 'faded_wolf_3', 'huff_pup_3', 'cloud_lamb_2', 'cloud_lamb_3', 'giant_hound_3', 'brass_horn_2', 'brass_horn_3', 'angry_camel_3', 'marsh_crane_2'}

ids = ['hero'] + list(CHARS)
table = {}
for cid in ids:
    raw = os.path.join(HERE, 'out', f'{cid}_raw.png')
    if not os.path.exists(raw):
        print('missing', cid); continue
    sid = sprite_id(cid)
    name = sid.replace(':', '_') + '.png'
    out = os.path.join(DST, name)
    subprocess.run([sys.executable, 'pixelize.py', raw, out, '--size', '128', '--up', '1', '--grid', '6', '--colors', '32'],
                   cwd=HERE, check=True, capture_output=True)
    os.remove(out.replace('.png', '@4x.png'))
    table[sid] = (name, 1.0 if cid == 'hero' else rel(CHARS[cid][0]), cid in FACES_LEFT)

# story-only NPCs that are the same creature as a monster or pet: one picture, two ids
SAME_AS = {'giant': 'sky_giant', 'hen': 'gold_hen', 'troll': 'bridge_troll', 'goat_b': 'big_goat', 'donkey': 'donkey_bard', 'raccoon_boss': 'raccoon_chief', 'jackal_boss': 'jackal_chief', 'young_swan': 'little_swan', 'farm_turkey': 'bully_turkey', 'snow_boss': 'blizzard_spirit', 'sun_boy': 'big_sun', 'moon_rabbit': 'jade_rabbit', 'cricket_friend': 'talking_cricket', 'shark_boss': 'great_shark', 'lion_friend': 'cowardly_lion', 'witch_boss': 'west_witch'}
for sid, src in SAME_AS.items():
    if src in table: table[sid] = table[src]

# the hero holding each weapon type (gen_items.py): "<sprite id>@<type>", same size as that avatar
from gen_items import AVATARS, HERO_WEAPONS
for cid in AVATARS:
    for t in HERO_WEAPONS:
        raw = os.path.join(HERE, 'out', f'{cid}@{t}_raw.png')
        if not os.path.exists(raw):
            print('missing', cid, t); continue
        sid = sprite_id(cid) + '@' + t
        name = sid.replace(':', '_') + '.png'
        out = os.path.join(DST, name)
        subprocess.run([sys.executable, 'pixelize.py', raw, out, '--size', '128', '--up', '1', '--grid', '6', '--colors', '32'],
                       cwd=HERE, check=True, capture_output=True)
        os.remove(out.replace('.png', '@4x.png'))
        table[sid] = (name, 1.0, cid in FACES_LEFT)

# hand-drawn walk frames for the village NPCs (gen_walk.py): "<sprite id>@walk1" / "@walk2", same size as that NPC.
# pixelize.py centres each figure on its own outline, and a stride is wider than standing, so each frame is moved
# sideways until its head (the top 35% of the figure) sits where the standing picture's head is.
from PIL import Image
from gen_walk import NPCS, STRIDES


def head_x(img):
    a = img.getchannel('A')
    box = a.getbbox()
    if not box: return 0
    top = a.crop((0, box[1], img.width, box[1] + max(1, round((box[3] - box[1]) * 0.35)))).getbbox()
    return (top[0] + top[2]) / 2 if top else (box[0] + box[2]) / 2


for cid in NPCS:
    still = os.path.join(DST, sprite_id(cid).replace(':', '_') + '.png')
    for w in STRIDES:
        raw = os.path.join(HERE, 'out', f'{cid}@{w}_raw.png')
        if not os.path.exists(raw) or not os.path.exists(still):
            print('missing', cid, w); continue
        sid = sprite_id(cid) + '@' + w
        name = sid.replace(':', '_') + '.png'
        out = os.path.join(DST, name)
        subprocess.run([sys.executable, 'pixelize.py', raw, out, '--size', '128', '--up', '1', '--grid', '6', '--colors', '32'],
                       cwd=HERE, check=True, capture_output=True)
        os.remove(out.replace('.png', '@4x.png'))
        img = Image.open(out).convert('RGBA')
        dx = round(head_x(Image.open(still).convert('RGBA')) - head_x(img))
        if dx:
            moved = Image.new('RGBA', img.size, (0, 0, 0, 0)); moved.paste(img, (dx, 0)); moved.save(out)
        table[sid] = (name, table[cid][1] if cid in table else 1.0, cid in FACES_LEFT)

# equipment icons (gen_items.py ITEMS): 48 x 48, 1x -> public/assets/equip/<id>.png and src/ui/equip-hd.ts
from gen_items import ITEMS
EQ = os.path.join(GAME, 'public', 'assets', 'equip')
os.makedirs(EQ, exist_ok=True)
icons = []
for iid in ITEMS:
    raw = os.path.join(HERE, 'out', 'items', f'{iid}_raw.png')
    if not os.path.exists(raw):
        print('missing icon', iid); continue
    out = os.path.join(EQ, iid + '.png')
    if os.path.exists(os.path.join(HERE, 'out', 'hd', 'equip', f'{iid}_raw.png')):  # the 96 x 96 icon (export_hd.py) wins
        icons.append(iid); continue
    subprocess.run([sys.executable, 'pixelize.py', raw, out, '--size', '48', '--up', '1', '--colors', '24'], cwd=HERE, check=True, capture_output=True)
    os.remove(out.replace('.png', '@4x.png'))
    icons.append(iid)
HEAD = ("/* Generated by art-gen/export.py: equipment icons made with an image model (96 x 96 from gen_hd.py, else 48 x 48,\n"
        "   public/assets/equip/<id>.png). They win over the hand-drawn 48-grid icons in px48-icons.ts. */\n")
open(os.path.join(GAME, "src", "ui", "equip-hd.ts"), "w", encoding="utf-8").write(
    HEAD + "export const EQUIP_HD: string[] = [\n" + "".join(f"  '{i}',\n" for i in icons) + "];\n")
print(len(icons), 'icons ->', os.path.normpath(EQ))

lines = ['/* Generated by art-gen/export.py: the high-detail character pictures (made with an image model in one style,',
         '   then cut to clean pixels; see art-gen/README.md) each one\'s height relative to the hero, and whether it faces left. */',
         'export const CHARS_HD: Record<string, [file: string, rel: number, left?: boolean]> = {']
lines += [f"  '{sid}': ['{f}', {r}{', true' if left else ''}]," for sid, (f, r, left) in table.items()]
lines += ['};', '']
open(os.path.join(GAME, 'src', 'ui', 'chars-hd.ts'), 'w', encoding='utf-8').write('\n'.join(lines))
print(len(table), 'characters ->', os.path.normpath(DST))
