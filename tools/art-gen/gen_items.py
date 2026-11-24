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
    # 三只山羊过桥 (billy_goats)
    'horn_helm': 'a sturdy brown leather helmet with two small curled goat horns on top and a strap.',
    'shepherd_staff': "a shepherd's wooden crook staff with a curled top, a little brass bell and a green ribbon, glowing faintly earthy-green at the curl.",
    'wool_vest': 'a thick cosy cream wool vest with wooden toggle buttons, laid out flat.',
    'reed_longbow': 'a long light bow made of bundled river reeds tied with string, with one reed arrow beside it.',
    'hoof_boots': 'a pair of brown leather boots with iron horseshoe-like plates on the soles, laid side by side.',
    'troll_knife': 'a short chunky knife chipped out of grey stone with a mossy wooden handle wrapped in twine.',
    'river_hammer': 'a big hammer whose head is a smooth round grey river stone bound to a thick wooden handle with rope.',
    'horn_sword': 'a sword with a curved ivory-white blade shaped like a goat horn and a brown leather grip.',
    'bridge_bell': 'a legendary old brass bell on a mossy rope with a tiny wooden plank charm and a green gem, a soft earthy-golden glow.',
    # 不来梅的城市乐队 (bremen_band)
    'drum_hat': 'a little red drummer hat with a gold band, a short white feather and a chin strap.',
    'conductor_baton': 'a slim white conductor baton with a gold tip and a red handle, tiny yellow sparks and music notes around the tip.',
    'band_coat': 'a smart red marching band coat with gold buttons and gold shoulder fringes, laid out flat.',
    'horn_bow': 'a curved bow made from a polished brass horn, with a red string and one arrow beside it.',
    'march_boots': 'a pair of tall shiny black marching boots with gold buckles, laid side by side.',
    'cat_claw': 'a short curved dagger shaped like a cat claw, with an orange striped handle and a little bell.',
    'bell_hammer': 'a big hammer whose head is a heavy brass bell, a wooden handle wrapped in red cloth.',
    'rooster_sword': 'a sword with a red blade shaped like a rooster comb along its back and a golden feather-shaped guard.',
    'golden_whistle': 'a legendary golden whistle on a chain, shaped a little like a raccoon tail with a ringed pattern, a small yellow gem, a soft golden glow.',
    # 阿里巴巴与四十大盗 (ali_baba)
    'desert_hood': 'a sand-coloured desert head wrap with a long tail and a small blue stone pin.',
    'chalk_staff': 'a short white staff shaped like a long stick of chalk, with a gold band and white sparkles at the tip.',
    'merchant_robe': 'a long striped merchant robe of orange and brown with a wide sash, laid out flat.',
    'palm_bow': 'a curved bow made of palm wood with palm-leaf decorations and one arrow beside it.',
    'sand_sandals': 'a pair of simple leather sandals with sand-coloured straps, laid side by side.',
    'curved_dagger': 'a small curved dagger with a shiny blade and a turquoise handle.',
    'jar_hammer': 'a big hammer whose head is a heavy round clay jar with blue patterns, a wooden handle.',
    'scimitar': 'a curved moon-shaped sword with a gold guard and a red wrapped handle.',
    'sesame_ring': 'a legendary golden ring with one tiny carved sesame seed on top and a small white gem, a soft golden glow.',
    # 丑小鸭 (ugly_duckling)
    'feather_cap': 'a little white woolly cap with a soft white swan feather tucked in its band.',
    'reed_wand': 'a slim magic wand made of a green pond reed with a white fluffy tip and soft light sparkles.',
    'down_vest': 'a puffy white down vest with small feather patterns, laid out flat.',
    'swan_bow': 'an elegant white bow curved like a swan neck with a small beak at the tip, one arrow beside it.',
    'pond_boots': 'a pair of yellow rain boots with little duck faces on the toes, laid side by side.',
    'ice_dagger': 'a short dagger with a clear blue icicle blade and a white fur-wrapped handle.',
    'frost_hammer': 'a big hammer whose head is a heavy block of blue ice, a wooden handle with a leather grip.',
    'north_sword': 'a sword with a silvery-blue blade, frost patterns along it and a white snowflake-shaped guard.',
    'swan_charm': 'a legendary charm: one long shining white swan feather tied with a golden ribbon and a small clear gem, a soft white glow.',
    # 后羿射日 (houyi_suns)
    'sun_hat': 'a wide woven straw sun hat with a red cord, in a simple ancient Chinese style.',
    'moon_staff': 'a slim white staff topped with a silver crescent moon and a small jade bead, soft moonlight sparkles.',
    'cloud_robe': 'a light blue ancient Chinese robe with white cloud patterns and a wide sash, laid out flat.',
    'red_bow': 'a big red lacquered bow with gold cloud patterns at the tips, one arrow beside it.',
    'star_shoes': 'a pair of black cloth shoes with little golden stars embroidered on them, laid side by side.',
    'jade_knife': 'a short knife with a shining blade and a smooth green jade handle with a red tassel.',
    'sky_hammer': 'a big hammer with a heavy bronze head carved with cloud patterns and a long wooden handle.',
    'sunset_sword': 'an ancient straight sword with a blade glowing orange like a sunset and a red tassel on the hilt.',
    'moon_pendant': 'a legendary round white jade pendant carved with a crescent moon and a little rabbit, on a red cord, glowing softly like moonlight.',
    # 木偶奇遇记 (pinocchio)
    'school_cap': 'a soft little cap that looks like it is made of bread crust, with a small button on top.',
    'pencil_wand': 'a long yellow pencil used as a magic wand, a sparkling sharp tip and a pink eraser end.',
    'paper_coat': 'a little jacket made of flowered paper with paper buttons, laid out flat.',
    'chestnut_bow': 'a small bow carved from chestnut wood with a green string and one arrow beside it.',
    'wooden_shoes': 'a pair of carved wooden shoes with pointed toes, laid side by side.',
    'carving_knife': 'a woodcarver carving knife with a short sharp blade and a round wooden handle.',
    'mallet_hammer': 'a big wooden carpenter mallet with a round head and a long handle.',
    'cricket_sword': 'a slim green sword with a guard shaped like cricket wings and long feeler-like quillons.',
    'truth_badge': 'a legendary round silver badge with a small blue star and a tiny wooden nose carved in the middle, a soft blue glow.',
    # 绿野仙踪 (wizard_oz)
    'munchkin_hat': 'a round blue Munchkin hat with a high pointed top and little silver bells around the brim.',
    'emerald_wand': 'a slim golden magic wand topped with a big shining green emerald.',
    'gingham_dress': 'a little blue-and-white checked cotton dress with a white apron, laid out flat.',
    'straw_staff': 'a wooden walking staff with a bundle of golden straw tied at the top with blue string.',
    'silver_shoes': 'a pair of shining silver shoes with little silver buckles, laid side by side, a soft magic sparkle.',
    'tin_axe': 'a woodcutter axe with a shining tin blade and a long wooden handle, a few rivets on the head.',
    'oil_hammer': 'a big hammer whose head is a round tin oil can with a little spout.',
    'lion_sword': 'a brave golden sword with a lion head on the guard and a mane-shaped hilt.',
    'golden_cap': 'a legendary golden cap set with diamonds and rubies around the band, a soft golden glow.',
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
