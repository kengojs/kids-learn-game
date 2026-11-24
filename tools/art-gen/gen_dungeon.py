"""Dungeon background PIECES with Codex (ChatGPT image generation), 2026-11-24 (GDD §5.8 地宫挑战).

usage: python gen_dungeon.py [ids...] [--jobs 5] [--force]      ids: 'tex:<name>' / 'prop:<name>' or a kind ('tex', 'prop')

The dungeon has 999 floors, so it is not one painted picture: the game builds every floor's background in code
(src/ui/dungeonbg.ts) from a few small pieces drawn here, tinted per depth theme and laid out by the floor number:
- tex:  square stone textures (wall, floor) the game tiles with mirrored copies, so any seam disappears;
- prop: single objects on a flat green background (pillar, torch, archway, crystals, ...), cut out by export_dungeon.py.
Everything is drawn in pale, neutral stone colours so the game can tint it (sandstone, moss, ice, lava, amethyst, gold).
Raw pictures go to out/dungeon/<kind>/<name>_raw.png; `python export_dungeon.py` puts them in the game.
"""
import os, shutil, subprocess, sys, concurrent.futures as cf
from gen import HERE, fetch

HEAD = "Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.\n\n"
PIXEL = ("DETAILED PIXEL ART for a cosy, bright kids' fantasy storybook RPG: crisp square pixels on a strict fine grid, clean "
         "cel shading with 4-5 tones, no anti-aliasing, no blur, no text, no letters, no numbers, no watermark, original design")

TEX = HEAD + """Draw ONE perfectly SEAMLESS, TILEABLE square texture (1:1), seen straight on and completely flat (no perspective,
no lighting gradient, no vignette, no frame, no border), in """ + PIXEL + """.
The pattern must continue across all four edges so copies placed side by side join without a visible seam; even, regular,
calm detail over the whole square, nothing big in the middle. Use PALE, LIGHT, NEUTRAL GREY stone colours (the game tints
it), with soft darker grey grout lines.
Texture: {desc}
"""
PROP = HEAD + """Draw ONE single object for a dungeon background, in """ + PIXEL + """:
- clean dark grey-purple outline; seen from the front (a side view, like a 2D game background), standing upright;
- the object only, centred, filling about 85% of the picture height, with green margin all round; no floor, no ground
  shadow, no other objects, no characters;
- stone parts in PALE, LIGHT, NEUTRAL GREY (the game tints them); {colour}
- background: one flat solid pure green colour (#00FF00) filling the whole image (do not use that green on the object).
Object: {desc}
"""
STONE_ONLY = 'no other colours except what the description asks for.'

TEXTURES = {
    'wall': 'a dungeon wall of neatly stacked rectangular stone bricks in staggered rows (about 4 rows and 3 bricks per row), '
            'each brick slightly chipped with a few small cracks and tiny moss-free speckles.',
    'floor': 'a dungeon floor of large square flagstones laid in a grid (about 3 by 3 stones), slightly worn edges, '
             'small cracks and pebbles in the grout.',
}
PROPS = {
    'pillar': ('a tall carved stone column for a dungeon hall, about 4 times taller than wide: a square stepped base, a round '
               'fluted shaft with a few cracks, and a carved square capital at the top.', STONE_ONLY),
    'torch': ('a wall torch: a short wooden torch held in a black iron wall bracket, with a bright cheerful flame on top.',
              'the flame is bright yellow-orange, the wood warm brown, the bracket dark iron.'),
    'arch': ('a big round stone archway in a dungeon wall, wider than tall, made of large wedge stones with a keystone on top; '
             'inside the arch is a deep dark passage with a few stone stairs going down into darkness.',
             'the inside of the arch is very dark blue-black.'),
    'crystals': ('a cluster of five pointed magic crystals growing up from a small rock, one big in the middle and smaller ones '
                 'around it, glowing softly.', 'the crystals are almost white, very pale with white shines (the game tints them).'),
    'rubble': ('a low pile of broken stone blocks and pebbles, wider than tall, with a little moss.', 'the moss is a small touch of soft green.'),
    'banner': ('a long hanging cloth banner on a horizontal wooden pole, the bottom cut into a V shape, with a simple round '
               'star emblem in the middle (no letters).', 'the cloth is very pale cream-white (the game tints it), the emblem a '
               'slightly darker pale grey, the pole warm brown.'),
    'mushrooms': ('a small cluster of three cute glowing cave mushrooms with round caps and tiny dots, growing from a mossy stone.',
                  'the caps are very pale, almost white (the game tints them); the stems cream; a touch of soft green moss.'),
}

JOBS = {}
for n, d in TEXTURES.items(): JOBS['tex:' + n] = ('tex', n, TEX.format(desc=d))
for n, (d, c) in PROPS.items(): JOBS['prop:' + n] = ('prop', n, PROP.format(desc=d, colour=c))


def raw_path(kind, name):
    return os.path.join(HERE, 'out', 'dungeon', kind, f'{name}_raw.png')


def run(jid, force=False):
    kind, name, prompt = JOBS[jid]
    raw, lid = raw_path(kind, name), 'dungeon_' + kind + '_' + name
    if force or not os.path.exists(raw):
        cmd = [shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', '-']
        with open(os.path.join(HERE, 'logs', lid + '.txt'), 'w', encoding='utf-8') as log:
            try: subprocess.run(cmd, cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
            except subprocess.TimeoutExpired: pass
        fetch(lid, raw)
    return jid, 'ok' if os.path.exists(raw) else 'NO IMAGE'


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    jobs = int(sys.argv[sys.argv.index('--jobs') + 1]) if '--jobs' in sys.argv else 4
    if '--jobs' in sys.argv: args.remove(str(jobs))
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True)
    for k in ('tex', 'prop'): os.makedirs(os.path.join(HERE, 'out', 'dungeon', k), exist_ok=True)
    ids = []
    for a in args or list(JOBS): ids += [j for j in JOBS if j.split(':')[0] == a] if ':' not in a else [a]
    with cf.ThreadPoolExecutor(jobs) as ex:
        for jid, msg in ex.map(lambda j: run(j, '--force' in sys.argv), ids): print(jid, '-', msg, flush=True)
