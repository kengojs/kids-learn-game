"""Equipment icons and the hero holding each weapon type, with Codex, in the characters' style.

usage: python gen_items.py [ids...] [--jobs 4] [--force]

- icons: ITEMS (one per equipment id) -> out/items/<id>_raw.png, style reference = the approved hero picture;
- hero weapon poses: HERO_WEAPONS x the six avatars -> out/<avatar>@<type>_raw.png, reference = that avatar's own
  picture, so face, hair and robe stay the same and only the staff is swapped.
Then `python export_items.py` puts them in the game. Logs go to logs/<id>.txt.
"""
import os, shutil, subprocess, sys, concurrent.futures as cf
from gen import HERE, fetch

ICON_STYLE = """Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.

The attached picture is the STYLE REFERENCE for a cosy kids' fantasy RPG. Draw a NEW inventory ICON of one item in exactly the same pixel-art style:
- same chunky square pixels, same dark 1-pixel outline, same cel shading with 3-4 tones per colour, warm highlights and cool purple-blue shadows,
  same saturation and limited palette;
- crisp square pixels on a strict grid, no anti-aliasing, no blur, no gradients, no text, no watermark, no shadow on the ground;
- ONE object only, large and centred, filling about 80% of the picture, nothing else; long items (weapons) lie diagonally from bottom-left to top-right;
- background: one flat solid pure green colour (#00FF00) filling the whole image (do not use that green on the item);
- original design; do not copy any existing game's item.

Item: {desc}
"""

ITEMS = {
    # staffs (法杖)
    'wood_wand': 'a short beginner magic wand of light wood with a small round amber gem at the tip.',
    'grass_wand': 'a magic staff of green wood wrapped in fresh grass blades, a small leafy sprout and a pale green crystal at the top.',
    'twig_wand': 'a magic staff made of a crooked brown twig with a few green leaves, tied with red string, a small acorn at the top.',
    'owl_staff': 'a magic staff of dark blue wood topped with a carved owl head holding a glowing yellow orb, small grey-blue feathers and a lightning-zigzag trim.',
    # swords (剑)
    'wood_sword': 'a kid-sized wooden practice sword with a round wooden guard and a cloth-wrapped handle.',
    'moss_sword': 'a short sword with a grey stone blade patched with green moss, a root-shaped guard and a leather grip.',
    # blades (短刀)
    'thorn_dagger': 'a small dagger with a curved green thorn blade and a vine-wrapped brown handle.',
    'night_dagger': 'a slim dagger with a dark navy blade and a silver crescent-moon guard, a small blue gem in the pommel.',
    # hammers (锤)
    'wood_mallet': 'a chunky wooden mallet with a barrel-shaped head bound with iron bands and a short handle.',
    'brick_hammer': 'a big two-handed hammer whose head is a red brick block bound with iron, a sturdy wooden handle.',
    'brick_trowel': "a legendary mason's trowel: a shining triangular steel blade with a gold rim, a red brick-patterned handle and a small glowing orange gem.",
    # bows (弓)
    'reed_bow': 'a small bow made of bent green reeds tied with twine, a bowstring, with one arrow beside it.',
    'straw_bow': 'a bow of golden woven straw with a red cloth grip and a bowstring, with one straw-fletched arrow beside it.',
    # head
    'straw_hat': 'a woven straw sun hat with a red band.',
    'moss_hood': 'a soft green hood covered in moss with a few tiny white flowers.',
    'brick_helm': 'a sturdy helmet built from small red bricks with grey mortar lines and a leather chin strap.',
    # body
    'cloth_robe': 'a simple blue cloth mage robe with a white collar and a rope belt, laid out flat.',
    'hay_vest': 'a vest made of woven golden hay with wooden toggle buttons, laid out flat.',
    'bat_cloak': 'a dark purple cloak with bat-wing shaped edges and a red lining, laid out flat.',
    # hands / feet
    'leaf_gloves': 'a pair of green gloves made of big overlapping leaves.',
    'grass_boots': 'a pair of boots woven from green grass with brown soles.',
    'shell_boots': 'a pair of boots with turtle-shell plates on the front, green and brown.',
    # accessories
    'bunny_charm': 'a cute charm on a string: a round white bunny face with pink ears.',
    'fox_ring': 'a gold ring with a small orange gem glowing with a tiny fox-fire flame.',
    'red_basket': 'a legendary wicker basket with a red-and-white checked cloth on top, a little cake peeking out, a soft golden glow.',
    # 杰克与魔豆 (jack_beanstalk)
    'leaf_cap': 'a soft cap made of one big green bean leaf with a curly vine tendril on top.',
    'bean_staff': 'a magic staff of twisted green beanstalk with leaves along it and a glowing green magic bean at the top.',
    'vine_vest': 'a vest woven from green vines and leaves with small bean-pod buttons, laid out flat.',
    'pod_bow': 'a bow shaped like a long green bean pod with a bowstring, with one arrow beside it.',
    'cloud_boots': 'a pair of fluffy white boots made of cloud with light blue soles and tiny wing tufts.',
    'jack_axe': "a small woodcutter's axe with a steel head and a wooden handle wrapped in green cloth.",
    'cloud_dagger': 'a slim dagger with a pale sky-blue blade and a fluffy white cloud-shaped guard.',
    'spoon_hammer': "a giant's huge wooden spoon used as a hammer, with a big round bowl and a long handle, iron band on the handle.",
    'harp_pendant': 'a legendary pendant on a gold chain: a tiny golden harp with sparkling strings and a small light-yellow gem, a soft golden glow.',
    'mist_lantern': 'a legendary small hanging lantern of dark wood and brass with pale blue mist swirling and glowing inside.',
}

HERO_STYLE = """Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.

The attached picture is a character from a cosy kids' fantasy RPG. Draw THE SAME CHARACTER again, identical in every way
(same face, hair, robe, cape, colours, size, pose, pixel size, outline and shading, same framing and position),
EXCEPT that instead of the star staff the character now holds {weapon}.
- crisp square pixels on a strict grid, no anti-aliasing, no blur, no text, no ground shadow;
- background: one flat solid pure green colour (#00FF00) filling the whole image;
- original design.
"""
HERO_WEAPONS = {
    'sword': 'a short wooden-and-steel sword, held up ready in the same hand',
    'blade': 'a small curved dagger in one hand, held forward in a quick ready stance',
    'hammer': 'a chunky wooden mallet with iron bands, resting on the shoulder',
    'bow': 'a small wooden bow held out in front with one arrow nocked',
}
AVATARS = ['hero', 'hero_02', 'hero_03', 'hero_04', 'hero_05', 'hero_06']

JOBS = {f'item:{k}': (os.path.join('out', 'items', f'{k}_raw.png'), 'out/hero_raw.png', ICON_STYLE.format(desc=v)) for k, v in ITEMS.items()}
for a in AVATARS:
    for t, w in HERO_WEAPONS.items():
        JOBS[f'{a}@{t}'] = (os.path.join('out', f'{a}@{t}_raw.png'), f'out/{a}_raw.png', HERO_STYLE.format(weapon=w))


def run(jid, force=False):
    raw, ref, prompt = JOBS[jid]
    raw = os.path.join(HERE, raw)
    lid = jid.replace(':', '_')
    if force or not os.path.exists(raw):
        with open(os.path.join(HERE, 'logs', lid + '.txt'), 'w', encoding='utf-8') as log:
            subprocess.run([shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', '-i', ref, '-'],
                           cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
        fetch(lid, raw)
    return jid, 'ok' if os.path.exists(raw) else 'NO IMAGE'


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    jobs = int(sys.argv[sys.argv.index('--jobs') + 1]) if '--jobs' in sys.argv else 4
    if '--jobs' in sys.argv: args.remove(str(jobs))
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True)
    os.makedirs(os.path.join(HERE, 'out', 'items'), exist_ok=True)
    ids = args or list(JOBS)
    with cf.ThreadPoolExecutor(jobs) as ex:
        for jid, msg in ex.map(lambda j: run(j, '--force' in sys.argv), ids):
            print(jid, '-', msg, flush=True)
