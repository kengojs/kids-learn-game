"""Equipment LOOKS with the LAN tela image service, battle-mage style for boys (2026-12-12, GDD §7.7 装备外观).

usage: python gen_looks_tela.py [ids or prefixes...] [--seeds 11,12] [--force] [--list] [--show]
       python gen_looks_tela.py --one [piece ids...]   (one piece per picture, out/looks/one/)
       then: python export_looks.py [ids or prefixes...]

Same sheets as gen_looks.py (ChatGPT, retired for art): one picture = one family of 10 icons, or a series set's
5 matching pieces, on a flat green background; export_looks.py cuts it into a strip of 96 x 96 icons. The look
changes from cosy-cute to MAGIC BATTLE: battle-mage armour, rune steel, glowing elemental crystals, capes, dragon,
wolf, lightning and comet motifs, bold silhouettes; no frills, bows, hearts, flowers or tiaras. Weapons fill
their cell, lying diagonally.

The first approved sheet (out/looks/_tela_ref.png: copy the picked pilot sheet there) is sent with every later
sheet as <Picture 1>, the style reference, so all ~250 sheets share one hand. Without it, text-to-image is used.
Raw pictures: out/looks/<id>_raw.png (the old ChatGPT raws are moved to out/looks/_gpt/ the first time); every seed
is kept as out/looks/tela/<id>_s<seed>.png so a bad sheet can be swapped without drawing again.
The service runs one request at a time: sheets are sent one after another, never in parallel.
"""
import os, shutil, sys
from pathlib import Path
from comfyui_gen import tela_generate, tela_wait_ready
from gen_looks import SLOT, raw_path

HERE = Path(__file__).resolve().parent
OUT = HERE / 'out' / 'looks'
SEEDS_DIR = OUT / 'tela'
OLD = OUT / '_gpt'
REF = OUT / '_tela_ref.png'
SIZE = (1536, 1024)  # 3:2, multiples of 32

STYLE = ("detailed 32-bit pixel art inventory icons for a cute fantasy magic-battle RPG. Each item is CUTE and "
         "CHARMING yet brave: rounded chunky proportions, soft rounded corners, slightly oversized playful details "
         "(big round gems, big rivets, little wing fins, star and lightning shapes, round shoulder plates). RICH SMALL "
         "DETAILS on every item: layered trims, engraved rune patterns, stitching, tiny gems, studs, shiny highlight "
         "spots. Every pixel a crisp square block on a strict grid, a dark 1-pixel outline around each item, cel "
         "shading with 4 tones per colour, light from the top-left, BRIGHT and colourful: shiny polished silver steel "
         "with vivid coloured plates and trims in the item's own colours (royal blue, crimson, gold, violet, cyan). "
         "Magic shows INSIDE the item: gems and runes shine with bright cores, while the outline stays crisp and "
         "clean against the flat background. Heroic and friendly, clear shapes a child reads at a glance, original "
         "designs, plain icons only")
REF_NOTE = ("Draw in exactly the same pixel-art style as <Picture 1> (pixel size, outline, shading, colours), but NEW "
            "items, do not copy the items in <Picture 1>. ")
SHEET = ("{ref}{style}. ONE landscape picture that is a SHEET of exactly {n} DIFFERENT icons in {layout}, evenly spaced "
         "on a regular grid, every icon the same size and large in its cell, each complete and separate with wide "
         "empty gaps between them, none touching another or the picture edge. Long items lie diagonally from "
         "bottom-left to top-right and fill their cell. Background: one flat solid pure green colour #00FF00 filling "
         "the whole picture, that green used on no icon. All {n} icons: {desc} Every icon clearly different from the "
         "others in shape, colours and trims.")
SET = ("{ref}{style}. ONE landscape picture with exactly 5 icons in ONE row, evenly spaced, each large, complete and "
       "separate with wide green gaps: from left to right 1) a {weapon}, 2) a head piece, 3) a body armour laid out "
       "flat, 4) a PAIR of gauntlets or gloves, 5) a PAIR of boots. They are ONE matching battle set sharing colours, "
       "materials and glowing decorations. Background: one flat solid pure green colour #00FF00 filling the whole "
       "picture, that green used on no icon. Set theme: {theme}; {series}.")

BAND = [  # Lv1–10 … 91–100
    'rookie warrior gear: plain iron, dark leather and rough canvas, rivets and straps, one faint blue rune',
    'squire gear: riveted iron plates, metal studs, a small glowing rune badge',
    'adventurer battle gear: steel trims, spiked shoulder edges, one glowing blue rune',
    'knight-apprentice gear: polished steel plates with engraved runes glowing blue',
    'battle-mage gear: rune-etched dark plates with glowing cyan circuit lines and small power crystals',
    'veteran war gear: polished cobalt steel with silver edges, claw and fang shapes, bright gem cores',
    'elemental war gear: crystals of fire, ice, storm and stone glowing inside the plates',
    'dragon-knight gear: dragon-scale plates, horn and wing shapes, glowing dragon-eye gems',
    'storm-lord gear: jagged lightning-shaped edges, floating rune rings, crackling violet glow',
    'legend gear: cosmic armour in silver-white and deep violet, comet trails and star-core gems, the grandest of all',
]
MATERIAL_BOY = {
    'leather': 'made mostly of tough battle LEATHER (dark hide, studded leather, metal buckles and straps)',
    'cloth': "made mostly of battle-mage CLOTH (heavy dark mage cloth, rune-woven trims, armoured collars and metal clasps)",
    'steel': 'made mostly of METAL (iron, steel, bronze plates, chain mail, rivets)',
}
SLOT_BOY = {
    'head': 'battle helmets, horned helms, war hoods and mage war-hats, seen from the front',
    'body': 'breastplates, battle-mage coats, armoured robes and capes over armour, laid out flat, seen from the front',
    'hands': 'hand gear, each icon a PAIR (gauntlets, bracers, fighting gloves, rune gloves)',
    'feet': 'foot gear, each icon a PAIR (armoured boots, greaves, rune boots)',
}
WEAPON = {
    'staff': 'battle staffs and war wands with glowing crystal heads', 'sword': 'broad swords and greatswords',
    'blade': 'daggers and short blades', 'hammer': 'war hammers and maces', 'bow': 'battle bows, each with one arrow beside it',
}
WEAPON_SHEET = ['rookie ones of wood, iron and stone', 'forged steel ones with runes and trims',
                'magical ones with glowing crystals, lightning, frost and fire']
ACC = {'ring': 'battle rings with glowing gems, seen at an angle', 'amulet': 'war amulets and rune pendants on chains',
       'charm': 'battle talismans, crests, badges and rune stones on cords'}
ORANGE = 'LEGENDARY {what}: gold-plated dark steel, blazing amber cores, sun and comet motifs, a strong golden glow'
RED = 'MYTHIC {what}: black iron and deep red with bright flame edges, rubies, dragon-wing and flame motifs, a red glow'
KIND = {**{s: SLOT_BOY[s] for s in SLOT}, 'acc': 'accessories (rings, amulets, talismans)', **WEAPON}
SCHOOL = {
    'sword': ('broad sword', 'sword knight: bright royal-blue armour plates with shiny silver edges and gold trims'),
    'blade': ('dagger', 'shadow blades: sleek black and dark teal with glowing cyan edges, swift'),
    'hammer': ('war hammer', 'thunder-forge warrior: heavy bronze and stone, sturdy'),
    'bow': ('battle bow with one arrow', 'storm ranger: dark forest green and steel, glowing green arrowheads'),
    'fire': ('fire battle staff', 'fire battle-mage: flames, red and orange crystals'),
    'water': ('frost battle staff', 'ice and tide battle-mage: blue and aqua, ice spikes'),
    'wind': ('storm battle staff', 'wind battle-mage: swirling gusts, silver-white and teal, blade-shaped wings'),
    'earth': ('stone battle staff', 'earth battle-mage: rock plates, brown and green crystals'),
    'thunder': ('lightning battle staff', 'thunder battle-mage: lightning bolts, yellow and violet'),
}
SERIES = [  # the game's series names (sprout, dawn …) stay in the game; the picture only gets how grand it is
    'tier 1 of 10: rookie, plain iron and leather, one small rune',
    'tier 2 of 10: riveted steel, a glowing rune badge',
    'tier 3 of 10: engraved steel, two glowing runes',
    'tier 4 of 10: polished plates with glowing rune lines',
    'tier 5 of 10: rune-etched plates with power crystals',
    'tier 6 of 10: polished steel with silver edges and bright gem cores',
    'tier 7 of 10: elemental crystals blazing inside the plates',
    'tier 8 of 10: dragon-scale plates and horn shapes',
    'tier 9 of 10: jagged lightning edges and floating rune rings',
    'tier 10 of 10: champion, cosmic silver-white armour with star-core gems, the grandest']

JOBS: dict[str, tuple[str, int]] = {}  # id → (prompt without the style-reference note, icons expected)
for slot in SLOT:
    for b, band in enumerate(BAND, 1):
        for m, mat in MATERIAL_BOY.items():
            JOBS[f'arm_{slot}_b{b:02d}_{m}'] = (SHEET.format(ref='{ref}', style=STYLE, n=10, layout='2 rows of 5',
                                                             desc=f'{SLOT_BOY[slot]}, {mat}; {band}.'), 10)
for w, what in WEAPON.items():
    for i, kind in enumerate(WEAPON_SHEET, 1):
        JOBS[f'wpn_{w}_{i}'] = (SHEET.format(ref='{ref}', style=STYLE, n=10, layout='2 rows of 5', desc=f'{what}, {kind}.'), 10)
for a, what in ACC.items():
    JOBS[f'acc_{a}'] = (SHEET.format(ref='{ref}', style=STYLE, n=10, layout='2 rows of 5', desc=f'{what}, varied metals and gems.'), 10)
for k, what in KIND.items():
    JOBS[f'orange_{k}'] = (SHEET.format(ref='{ref}', style=STYLE, n=10, layout='2 rows of 5', desc=ORANGE.format(what=what) + '.'), 10)
    JOBS[f'red_{k}'] = (SHEET.format(ref='{ref}', style=STYLE, n=10, layout='2 rows of 5', desc=RED.format(what=what) + '.'), 10)
for si, series in enumerate(SERIES, 1):
    for school, (weapon, theme) in SCHOOL.items():
        JOBS[f'set_{si:02d}_{school}'] = (SET.format(ref='{ref}', style=STYLE, weapon=weapon, theme=theme, series=series), 5)


def prompt_of(jid: str) -> str:
    return JOBS[jid][0].replace('{ref}', REF_NOTE if REF.exists() else '')


def run(jid: str, seeds: list[int], force: bool) -> str:
    raw = Path(raw_path(jid))
    if raw.exists() and not force and (OLD / raw.name).exists():
        return 'kept (already drawn with tela)'
    if raw.exists() and not (OLD / raw.name).exists():
        OLD.mkdir(parents=True, exist_ok=True)
        shutil.move(str(raw), OLD / raw.name)  # keep the ChatGPT original
    first = None
    for s in seeds:
        dest = SEEDS_DIR / f'{jid}_s{s}.png'
        if not dest.exists() or force:
            png, sec = tela_generate(prompt_of(jid), SIZE, s, REF if REF.exists() else None)
            dest.write_bytes(png)
            print(f'  {jid} seed {s}: {sec:.0f} s', flush=True)
        first = first or dest
    shutil.copyfile(first, raw)  # the first seed goes in; swap with --pick later
    return 'ok'


# ---- single pieces (2026-12-12, user: one piece per picture, more different pieces, the same style) ----
ONE_DIR = OUT / 'one'
ONE_REF = OUT / '_tela_ref_one.png'  # one approved piece on green: the style every single piece follows
# --noref draws without it (the reference is a helmet, and some rings kept growing a helmet dome; 2026-12-12)
USE_REF = ONE_REF.exists() and '--noref' not in sys.argv
ONE_NOTE = ("<Picture 1> is only a STYLE SAMPLE: copy its pixel size, outline, shading, colour brightness, cuteness "
            "and amount of detail. The new picture shows only the one item described below, drawn from scratch with "
            "its own shape. ")
ONE = ("{ref}{style}. ONE single icon in the middle of a square picture, and nothing else: {desc}. Large, filling about two thirds "
       "of the picture, complete, with a wide empty margin on every side. Long items lie diagonally from "
       "bottom-left to top-right. Background: one flat solid pure green colour #00FF00 filling the whole picture, "
       "that green used on no part of the item.")
ONE_SIZE = (1024, 1024)
ONE_PIECES = {  # id -> what the piece is (pilot; later lists are made per slot and weapon type)
    'head_wing_knight': 'a knight helmet standing upright, seen from the front, its bottom edge a smooth round rim, open face with a dark visor gap, a big blue gem on the brow, two little silver wing fins on its sides and gold trims',
    'body_star_plate': 'a chunky breastplate laid out flat, round shoulder plates, a glowing star rune in the centre, crimson and silver',
    'hands_bolt': 'a pair of armoured gauntlets: a left one and a right one standing upright side by side with a clear gap between them, each an open hand with five fingers pointing up, palms facing the viewer, lightning-bolt plates on the cuffs and a violet gem on each back',
    'feet_fin': 'TWO rounded armoured boots side by side, cyan gems and little fin wings at the heels',
    'staff_crystal_claw': 'a battle staff with a big glowing cyan crystal held by curled silver claws, runes along the shaft',
    'sword_blue_rune': 'a broad sword with a chunky silver blade, a glowing blue rune line and a gold cross-guard with a red gem',
    'ring_violet_star': 'a battle ring: one smooth round silver band seen at an angle, with a single gold setting on top holding one big round violet gem, little gold star studs along the band',
}


# ---- mass production (2026-12-12): 12 kinds x 20 single pieces = 240 = 10 forms x 2 themes per kind ----
PAIR = ', the two drawn close together so the pair fills the space'
THEMES = [
    'royal blue plates, silver trims and lightning-bolt marks',
    'crimson plates, gold trims and little flame shapes',
    'violet plates, silver trims and star shapes',
    'ice-cyan and white plates, ice-crystal spikes',
    'gold and sunny orange plates, a sun-burst emblem',
    'midnight blue plates, gold trims and crescent-moon shapes',
    'deep red and dark iron plates, small dragon-horn and scale shapes',
    'teal and silver plates, curling wave shapes',
    'purple and gold plates, comet-tail shapes',
    'sky blue and white plates, little feather-wing shapes',
]
FORMS = {
    'head': ['a knight helmet with a lift-up visor', 'a round helm with two short rounded horns', 'a pointed battle-mage hat with a metal brim and a buckle band',
             'a dome helmet with a tall crest fin on top', 'a hood with a metal face guard, shown empty', 'a circlet helm with round ear guards and a gem on the brow',
             'a great helm with a cross-shaped eye slit', 'a helmet shaped like a friendly dragon head, its snout as the visor', 'a helmet with a big plume on top',
             'a round wizard war-cap with a star-tipped point'],
    'body': ['a breastplate with round shoulder plates', 'a battle-mage coat with a high collar, laid out flat', 'a chain-mail shirt with plate shoulders',
             'an armoured robe with a wide belt and buckle', 'a short cape over a chest plate', 'a scale-armour vest', 'a tabard with an emblem over chain mail',
             'a heavy plate cuirass with a big belt buckle', 'a studded leather jerkin with metal plates', 'a padded battle jacket with plated shoulders'],
    'hands': ['a pair of plate gauntlets', 'a pair of leather fighting gloves with metal knuckles', 'a pair of arm bracers', 'a pair of mage gloves with a glowing rune on each palm',
              'a pair of gauntlets with short rounded claws', 'a pair of chunky mitten-gauntlets', 'a pair of gloves with spiked cuffs', 'a pair of chain-mail gloves with plate backs',
              'a pair of archer gloves with a bracer', 'a pair of crystal-studded gauntlets'],
    'feet': ['a pair of armoured boots', 'a pair of shin greaves', 'a pair of boots with little wings at the ankles', 'a pair of knee-high plate boots',
             'a pair of heavy stomper boots with thick soles', 'a pair of ranger boots with buckles', 'a pair of mage boots with curled pointed toes',
             'a pair of boots with metal toe caps and spurs', 'a pair of fur-trimmed snow boots with plates', 'a pair of sandal-boots with plated straps'],
    'staff': ['a battle staff with a big round crystal orb', 'a war wand with a star-shaped crystal', 'a staff with a crystal held by curled claws', 'a staff with a crescent blade head',
              'a staff topped with a floating rune ring and gem', 'a short sceptre with a winged crystal', 'a twisted staff with three small crystals', 'a staff with a lantern-cage crystal',
              'a long staff with a spear-tip crystal', 'a staff with a big glowing gem in a ring of spikes'],
    'sword': ['a broad sword', 'a greatsword with a wide blade', 'a curved sabre', 'a sword with a wavy flame-shaped blade', 'a short sword with a round guard',
              'a crystal sword with a glowing blade', 'a sword with a lightning-shaped edge', 'a knight sword with a winged cross-guard', 'a big chunky cleaver-sword',
              'a sword with a gem-studded hilt and a rune line'],
    'blade': ['a dagger', 'a curved dagger', 'a pair of twin short daggers crossed', 'a throwing knife with a ring handle', 'a crystal dagger', 'a kunai-shaped short blade with a rope ring',
              'a leaf-shaped dagger', 'a dagger with a serrated back edge', 'a fang-shaped dagger', 'a dagger with a star-shaped guard'],
    'hammer': ['a war hammer with a square head', 'a round mace with studs', 'a big two-handed maul', 'a hammer with a winged head', 'a morning-star mace with rounded spikes',
               'a crystal-headed hammer', 'a hammer with a lightning-bolt head', 'a flanged mace', 'a stone hammer bound with metal bands', 'a hammer with a gear-shaped head'],
    'bow': ['a recurve battle bow with one arrow beside it', 'a longbow with one arrow beside it', 'a crossbow', 'a bow with blade-shaped tips and one arrow beside it',
            'a crystal bow with one glowing arrow beside it', 'a bow with wing-shaped limbs and one arrow beside it', 'a short hunting bow with one arrow beside it',
            'a heavy crossbow with a crank', 'a bow with a big gem in the grip and one arrow beside it', 'a horn-shaped bow with one arrow beside it'],
    'ring': ['a battle ring with one big round gem', 'a ring with a square gem and side studs', 'a ring shaped like a curled dragon', 'a ring with a star-shaped gem',
             'a ring with three small gems in a row', 'a wide band ring engraved with runes and one gem', 'a ring with a tiny shield-shaped crest', 'a ring with little wings holding a gem',
             'a twisted double band ring with a gem', 'a ring with a crescent-moon setting and a gem'],
    'amulet': ['a round amulet with a big gem on a chain', 'a star-shaped pendant on a chain', 'a shield-shaped medallion on a chain', 'a crescent-moon pendant on a chain',
               'a pendant with a crystal in a cage on a chain', 'a winged gem pendant on a chain', 'a sun-disc amulet on a chain', 'a dragon-claw holding a gem on a chain',
               'a rune-stone pendant on a chain', 'a heart-of-flame crystal pendant on a chain'],
    'charm': ['a round battle talisman on a cord', 'a crest badge with a gem', 'a rune stone on a cord', 'a small shield charm with a gem', 'a lightning-bolt token on a cord',
              'a feather charm with metal beads', 'a star medal with a ribbon tail', 'a crystal shard charm in a metal clasp', 'a dragon-scale token on a cord',
              'a compass-like magic charm with a gem'],
}
# extra words for kinds the first batch drew wrong (2026-12-12 review: rings grew a helmet-like dome, some bows came out
# as shields or hammers); weapons and accessories get "colours", not armour "plates", from the theme
KIND_NOTE = {
    'ring': '. Drawn as ONE small finger ring: a thin round metal band with an open hole in the middle, seen at an angle, '
            'and its gem setting on top of the band. No helmet, no dome, no cap, no armour plates, no bracer',
    'bow': '. The bow is a thin curved arc with a taut straight string from tip to tip; no shield, no hammer head, no round armour body',
}
ARMOUR = ('head', 'body', 'hands', 'feet')
for kind, forms in FORMS.items():
    for i, form in enumerate(forms):
        for j, t in enumerate((i, (i + 5) % 10)):
            theme = THEMES[t] if kind in ARMOUR else THEMES[t].replace(' plates', ' colours')
            desc = f'{form}, {theme}, one bright gem' + (PAIR if form.startswith('a pair') else '') + KIND_NOTE.get(kind, '')
            ONE_PIECES[f'{kind}_{i * 2 + j + 1:02d}'] = desc
MASS = [k for k in ONE_PIECES if k.split('_')[0] in FORMS and k.split('_')[1].isdigit()]


def one_prompt(pid: str) -> str:
    return ONE.format(ref=ONE_NOTE if USE_REF else '', style=STYLE, desc=ONE_PIECES[pid])


def run_one(pid: str, seeds: list[int], force: bool) -> str:
    ONE_DIR.mkdir(parents=True, exist_ok=True)
    for s in seeds:
        dest = ONE_DIR / f'{pid}_s{s}.png'
        if dest.exists() and not force: continue
        png, sec = tela_generate(one_prompt(pid), ONE_SIZE, s, ONE_REF if USE_REF else None)
        dest.write_bytes(png)
        print(f'  {pid} seed {s}: {sec:.0f} s', flush=True)
    return 'ok'


if __name__ == '__main__':
    argv = sys.argv[1:]
    seeds = [11]
    if '--seeds' in argv:
        i = argv.index('--seeds'); seeds = [int(x) for x in argv[i + 1].split(',')]; del argv[i:i + 2]
    flags = {a for a in argv if a.startswith('--')}
    args = [a for a in argv if not a.startswith('--')]
    if '--list' in flags:
        print(len(JOBS), 'sheets,', sum(n for _, n in JOBS.values()), 'icons'); sys.exit()
    if '--show' in flags:
        for j in args: print(j, '\n', one_prompt(j) if j in ONE_PIECES else prompt_of(j), '\n')
        sys.exit()
    if '--one' in flags:  # single pieces: python gen_looks_tela.py --one [piece ids...] --seeds 11,12
        tela_wait_ready()
        for n, pid in enumerate([k for k in ONE_PIECES if not args or any(k == a or k.startswith(a) for a in args)], 1):
            print(f'[{n}] {pid} - {run_one(pid, seeds, "--force" in flags)}', flush=True)
        sys.exit()
    SEEDS_DIR.mkdir(parents=True, exist_ok=True)
    tela_wait_ready()
    ids = [j for j in JOBS if not args or any(j == a or j.startswith(a) for a in args)]
    for n, jid in enumerate(ids, 1):
        print(f'[{n}/{len(ids)}] {jid} - {run(jid, seeds, "--force" in flags)}', flush=True)
