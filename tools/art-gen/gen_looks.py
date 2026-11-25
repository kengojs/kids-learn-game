"""Equipment LOOKS with Codex (ChatGPT image generation), 2026-11-25 (GDD §7.7 装备外观).

usage: python gen_looks.py [ids...] [--jobs 5] [--force] [--list]      ids: a sheet id, or a prefix ('arm_head', 'set_', 'red_')

Every dropped piece gets a random picture from a pool, so two "Lv23 helmets" rarely look the same. GPT draws SHEETS
of one family at a time (10 icons, or a set's 5 pieces), and export_looks.py cuts each sheet into icons by finding the
objects on the green background, so ~250 pictures from the model become ~1900 icons:
- arm_<slot>_b<NN>_<material>: armour (head / body / hands / feet) × 10 level bands (Lv1–10 … 91–100) × leather / cloth /
  steel, 10 each = 30 per slot per band, later bands grander;
- wpn_<wtype>_<n>: 30 per weapon type (staff, sword, blade, hammer, bow) in 3 sheets: simple, forged, magical;
- acc_<kind>: rings, amulets, charms, 10 each;
- orange_<kind> / red_<kind>: the orange and red pools, 10 per slot or weapon type (gilded / crimson-flame);
- set_<setId>: the 5 pieces of each of the 90 series sets, drawn together so they match.
The style reference is a sheet of the game's approved equipment icons (out/looks/_ref.png, made on first run).
Raw pictures go to out/looks/<id>_raw.png; `python export_looks.py` puts them in the game.
"""
import os, shutil, subprocess, sys, concurrent.futures as cf
from PIL import Image
from gen import HERE, fetch

HEAD = "Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.\n\n"
STYLE = """The attached picture shows inventory icons from a cosy kids' fantasy RPG: it is the STYLE REFERENCE only (do not
copy those items). Draw NEW icons in exactly the same pixel-art style: chunky square pixels on a strict grid, a dark
1-pixel outline, cel shading with 3-4 tones per colour, warm highlights and cool purple-blue shadows, the same
saturation; no anti-aliasing, no blur, no text, no letters, no numbers, no watermark, no ground shadow; original
designs, not from any existing game; friendly and cute, never scary.
"""
SHEET = HEAD + STYLE + """
Make ONE landscape picture (3:2) that is a SHEET of exactly {n} DIFFERENT icons laid out in {layout}, evenly spaced on a
regular grid, every icon about the same size, each one complete and separate, with wide empty gaps between them (no
icon touches another or the picture edge). Long items lie diagonally from bottom-left to top-right.
Background: one flat solid pure green colour (#00FF00) filling the whole picture (do not use that green on any icon).
All {n} icons: {desc}
Make every icon clearly different from the others (shape, colours, trims, decorations).
"""

SLOT = {
    'head': 'head gear (hats, hoods, caps, helmets, circlets) seen from the front',
    'body': 'body armour or clothes (tunics, robes, vests, coats, breastplates) laid out flat, seen from the front',
    'hands': 'hand gear, each icon a PAIR (gloves, mittens, bracers, gauntlets)',
    'feet': 'foot gear, each icon a PAIR (boots, shoes, sandals, greaves)',
}
MATERIAL = {
    'leather': 'made mostly of LEATHER (soft hide, stitched leather, studded leather, with straps and buckles)',
    'cloth': 'made mostly of CLOTH (wool, linen, silk, felt, embroidery, ribbons, mage cloth)',
    'steel': 'made mostly of METAL (iron, steel, bronze plates, chain mail, rivets)',
}
BAND = [  # Lv1–10 … 91–100: each band a step grander
    'simple humble beginner gear, plain colours, a few patches and stitches',
    'sturdy village-made gear with small decorations and dyed trims',
    'well-made adventurer gear with brass buckles and coloured trims',
    'fine gear with silver trims and neat patterns',
    'enchanted gear with softly glowing rune marks',
    'elegant gear with small gemstones and fancy trims',
    'elemental gear with small glowing crystals (fire, water, wind, earth, thunder colours)',
    'heroic gear with silver-and-blue filigree and crests',
    'mythic gear with glowing patterns and feathers, wings or star motifs',
    'grand champion gear with celestial star and moon motifs, the grandest of all (but NOT gold-orange or crimson red)',
]
WEAPON = {
    'staff': 'magic staffs and wands', 'sword': 'swords', 'blade': 'short blades and daggers',
    'hammer': 'hammers and mallets', 'bow': 'bows, each with one arrow beside it',
}
WEAPON_SHEET = ['simple ones of wood, bone and stone', 'forged ones of iron, steel and bronze with trims',
                'magical ones with glowing crystals, runes and elemental touches']
ACC = {'ring': 'finger rings with gems, seen at an angle', 'amulet': 'amulets and pendants on chains or cords',
       'charm': 'cute lucky charms, badges and small trinkets on strings'}
ORANGE = 'LEGENDARY-looking gilded {what}: shining gold and warm amber, radiant gems, sun and star motifs, a soft golden glow'
RED = 'MYTHIC crimson {what}: deep red and black iron with bright orange flame highlights, rubies, friendly dragon-wing and flame motifs, a soft red glow'
KIND = {**{s: SLOT[s] for s in SLOT}, 'acc': 'accessories (rings, amulets, charms)', **WEAPON}

SCHOOL = {  # set school → its weapon and the set's theme
    'sword': ('sword', 'sword fighting: sharp, brave, blue steel'), 'blade': ('blade', 'quick blades: sleek, swift, dark teal'),
    'hammer': ('hammer', 'mighty hammers: heavy, sturdy, bronze and stone'), 'bow': ('bow', 'archery: light, nimble, green and feathers'),
    'fire': ('staff', 'fire magic: flames, red and orange'), 'water': ('staff', 'water magic: waves, blue and aqua'),
    'wind': ('staff', 'wind magic: swirls and feathers, mint and white'), 'earth': ('staff', 'earth magic: stone and leaves, brown and green'),
    'thunder': ('staff', 'thunder magic: lightning bolts, yellow and purple'),
}
SERIES = ['sprout (Lv1, humble, budding leaves)', 'morning light (Lv11)', 'brook stone (Lv21)', 'cloud bridge (Lv31)',
          'star lantern (Lv41)', 'laurel moon (Lv51)', 'rainbow (Lv61)', 'far mountain (Lv71)', 'milky way (Lv81)',
          'champion (Lv91, grandest)']
SET = HEAD + STYLE + """
Make ONE landscape picture (3:2) with exactly 5 icons in ONE row, evenly spaced, each complete and separate with wide
green gaps: from left to right 1) a {weapon}, 2) a head piece, 3) a body armour laid out flat, 4) a PAIR of gloves,
5) a PAIR of boots. They are ONE matching equipment set, clearly sharing colours, materials and decorations.
Background: one flat solid pure green colour (#00FF00) filling the whole picture (do not use that green on any icon).
Set theme: {theme}; series: {series}, a bit grander with each later series.
"""

JOBS = {}  # id → (prompt, icons expected)
for slot in SLOT:
    for b, band in enumerate(BAND, 1):
        for m, mat in MATERIAL.items():
            JOBS[f'arm_{slot}_b{b:02d}_{m}'] = (SHEET.format(n=10, layout='2 rows of 5', desc=f'{SLOT[slot]}, {mat}; {band}.'), 10)
for w, what in WEAPON.items():
    for i, kind in enumerate(WEAPON_SHEET, 1):
        JOBS[f'wpn_{w}_{i}'] = (SHEET.format(n=10, layout='2 rows of 5', desc=f'{what}, {kind}.'), 10)
for a, what in ACC.items():
    JOBS[f'acc_{a}'] = (SHEET.format(n=10, layout='2 rows of 5', desc=f'{what}, varied materials and gems.'), 10)
for k, what in KIND.items():
    JOBS[f'orange_{k}'] = (SHEET.format(n=10, layout='2 rows of 5', desc=ORANGE.format(what=what) + '.'), 10)
    JOBS[f'red_{k}'] = (SHEET.format(n=10, layout='2 rows of 5', desc=RED.format(what=what) + '.'), 10)
for si, series in enumerate(SERIES, 1):
    for school, (wtype, theme) in SCHOOL.items():
        JOBS[f'set_{si:02d}_{school}'] = (SET.format(weapon=WEAPON[wtype].rstrip('s').replace('staffs and wand', 'magic staff')
                                                     .replace('bows, each with one arrow beside it', 'bow with one arrow')
                                                     .replace('short blades and dagger', 'short blade').replace('hammers and mallet', 'hammer'),
                                                     theme=theme, series=series), 5)

REF = os.path.join(HERE, 'out', 'looks', '_ref.png')


def make_ref():
    """a 3 × 2 sheet of approved equipment icons on green, the style reference"""
    if os.path.exists(REF): return
    ids = ['straw_hat', 'cloth_robe', 'leaf_gloves', 'shell_boots', 'moss_sword', 'fox_ring']
    sheet = Image.new('RGB', (3 * 120, 2 * 120), (0, 255, 0))
    for i, n in enumerate(ids):
        im = Image.open(os.path.join(HERE, '..', '..', 'public', 'assets', 'equip', n + '.png')).convert('RGBA').resize((96, 96), Image.NEAREST)
        sheet.paste(im, ((i % 3) * 120 + 12, (i // 3) * 120 + 12), im)
    sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(REF)


def raw_path(jid):
    return os.path.join(HERE, 'out', 'looks', f'{jid}_raw.png')


def run(jid, force=False):
    prompt, _ = JOBS[jid]
    raw, lid = raw_path(jid), 'looks_' + jid
    if force or not os.path.exists(raw):
        cmd = [shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', '-i', REF, '-']
        with open(os.path.join(HERE, 'logs', lid + '.txt'), 'w', encoding='utf-8') as log:
            try: subprocess.run(cmd, cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
            except subprocess.TimeoutExpired: pass
        fetch(lid, raw)
    return jid, 'ok' if os.path.exists(raw) else 'NO IMAGE'


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    jobs = int(sys.argv[sys.argv.index('--jobs') + 1]) if '--jobs' in sys.argv else 5
    if '--jobs' in sys.argv: args.remove(str(jobs))
    if '--list' in sys.argv: print(len(JOBS), 'sheets,', sum(n for _, n in JOBS.values()), 'icons'); sys.exit()
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True); os.makedirs(os.path.join(HERE, 'out', 'looks'), exist_ok=True)
    make_ref()
    ids = [j for j in JOBS if not args or any(j == a or j.startswith(a) for a in args)]
    with cf.ThreadPoolExecutor(jobs) as ex:
        for jid, msg in ex.map(lambda j: run(j, '--force' in sys.argv), ids): print(jid, '-', msg, flush=True)
