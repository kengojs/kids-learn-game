"""Batch character art with Codex, all in one style.

usage: python gen.py [ids...] [--jobs 4] [--force]

Every prompt = the shared STYLE block + one character line, with the approved hero picture (out/hero_raw.png)
attached as the style reference, so pixel size, outline, shading and palette match. Writes out/<id>_raw.png, then
runs pixelize.py with one shared pixel scale (--up 2) into out/<id>-256.png. Already made pictures are skipped
unless --force. A log per character goes to logs/<id>.txt.
"""
import os, shutil, subprocess, sys, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
REF = 'out/hero_raw.png'

STYLE = """Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.

The attached picture is the STYLE REFERENCE for a cosy kids' fantasy RPG. Draw a NEW character in exactly the same style:
- same pixel size (each square art pixel as big as in the reference), same dark 1-pixel outline, same cel shading with 3-4 tones per colour,
  warm highlights and cool purple-blue shadows, same saturation and limited palette, same cute-but-not-too-chibi proportions;
- crisp square pixels on a strict grid, no anti-aliasing, no blur, no gradients, no dithering noise, no text, no watermark, no ground shadow;
- full body, facing the viewer at a slight three-quarter angle like the reference, whole figure visible with space around it, centred;
- size: the figure about {scale} the height of the boy in the reference;
- background: one flat solid pure green colour (#00FF00) filling the whole image, nothing else in the background
  (do not use that green anywhere on the character);
- original design; do not copy any existing game's character.

Character: {desc}
"""

HERO_OUTFIT = 'blue mage robe with gold trim, gold shoulder guards, brown belt with gold buckle, short red cape, brown boots, holding a wooden staff topped with a golden star'
CHARS = {
    # hero avatars (same outfit as the reference, different hair)
    'hero_02': ('the same', f'the hero as a girl with long black hair in a high ponytail tied with a red ribbon; {HERO_OUTFIT}.'),
    'hero_03': ('the same', f'the hero as a boy with short dark-brown spiky crew-cut hair and a confident grin; {HERO_OUTFIT}.'),
    'hero_04': ('the same', f'the hero as a child with fluffy curly dark-brown hair; {HERO_OUTFIT}.'),
    'hero_05': ('the same', f'the hero as a girl with long straight bright red hair; {HERO_OUTFIT}.'),
    'hero_06': ('the same', f'the hero as a child with silver-white hair in a neat short cut; {HERO_OUTFIT}.'),
    # fairy-tale companions
    'red_hood': ('the same', 'Little Red Riding Hood: a cheerful girl in a bright red hooded cape, blue dress, white apron, brown shoes, carrying a wicker basket with a cake under a cloth.'),
    'pig_hay': ('about 85% of', 'Hay, a sleepy little pink pig standing on two legs, wearing a woven straw hat with a red band, droopy happy eyes, a stalk of hay in his mouth.'),
    'pig_twig': ('about 85% of', 'Twig, a playful little pink pig standing on two legs in a dancing pose, green leaf scarf, holding a twig with leaves like a dance wand.'),
    'pig_brick': ('about 85% of', 'Brick, a hard-working little pink pig standing on two legs, a helmet made of red bricks, holding a builder\'s trowel, determined smile.'),
    'mama_pig': ('the same', 'Mama Pig, a kind plump mother pig standing on two legs, blue ribbon bow on her head, white apron, gentle smile.'),
    # village people
    'mom': ('the same', "the hero's kind mother: long wavy brown hair, pink dress with a white apron, warm smile, hands clasped."),
    'grocer': ('the same', 'the cheerful village grocer: a young woman with a green cap with a white stripe, orange shirt, green apron, holding a basket of carrots and apples.'),
    'grandma': ('about 90% of', 'Grandma: a sweet old lady with white hair in a bun, round glasses, purple dress, pink knitted shawl, leaning on a wooden cane.'),
    'chief': ('the same', 'the village chief: a wise old man with a long white beard and bushy eyebrows, green robe with gold trim, holding a thick red book.'),
    'smith': ('the same', 'the village blacksmith: a strong young man with spiky brown hair, rolled-up orange shirt, green leather apron, holding a big hammer, friendly grin.'),
    'pipi': ('about 55% of', 'Pipi, a round fluffy yellow chick with a tiny orange beak, little orange feet, a tuft of feathers on top, big shiny eyes.'),
    'farmer': ('the same', 'Uncle Li the farmer: an old man with a grey moustache, wide woven straw hat, blue overalls over a light shirt, holding a pitchfork.'),
    'mason': ('the same', 'A-Tu the mason: a sturdy man with a yellow hard hat, orange work shirt, grey trousers, tool belt, holding a trowel and a brick.'),
    'ranger': ('the same', 'A-Shan the forest ranger: a young woman with long brown hair, green brimmed hat with a red feather, green ranger jacket, brown boots, a coil of rope on her belt.'),
    'tinker': ('about 90% of', 'Grandpa Carpenter: an old man with white hair and beard, round glasses, brown work apron full of tools, holding a wooden mallet.'),
    'momo': ('about 70% of', 'Momo, a talking mushroom kid: a big red mushroom cap with white spots on a small cream body with little arms and feet, curious friendly face.'),
    # pets
    'sprout_bunny': ('about 60% of', 'a white bunny pet with a little green sprout with two leaves growing on its head, pink inner ears, sitting up happily.'),
    'bloom_bunny': ('about 60% of', 'a white-and-pink bunny pet with a big pink flower behind one ear, petals floating, sitting up happily.'),
    'ember_kit': ('about 60% of', 'a small orange fox kit pet with a cream chest, a tiny flame flickering on its head and on its tail tip, playful.'),
    'puddle_pal': ('about 55% of', 'a round friendly green frog pet with a shiny water droplet on its head, big glossy eyes, cream belly.'),
    'mist_moth': ('about 70% of', 'a gentle moth pet with big pale-blue wings with purple spots, fluffy lilac body, curly antennae with tiny glowing tips.'),
    # evolved pet forms (pet_evolutions table, GDD §8.1): stage 1 at the first evolution, then two lines each
    'grove_bunny': ('about 70% of', 'an evolved bunny pet, grown a little bigger: white fur with soft green leaf patterns, a crown of fresh green leaves and small vines with tiny white flowers, a leafy tail, calm wise eyes.'),
    'volt_bunny': ('about 70% of', 'an evolved bunny pet, grown a little bigger: pale yellow fur, long ears with zigzag lightning-bolt tips glowing bright yellow, small sparks around it, energetic happy face.'),
    'flare_fox': ('about 65% of', 'an evolved fox pet, a bit older than a kit: bright orange fur, cream chest, a fluffy tail fully wrapped in a friendly orange flame, a small flame tuft on its head, playful grin.'),
    'blaze_fox': ('about 75% of', 'a grown fox pet of fire: deep red-orange fur, three fluffy tails burning with bright warm flames, golden flame markings on its legs, proud brave face.'),
    'sun_fox': ('about 75% of', 'a grown fox pet of sunlight: white-and-gold fur, a glowing golden ring like a small sun halo behind its head, a big fluffy tail with a gold tip, gentle shining eyes.'),
    'wave_frog': ('about 60% of', 'an evolved frog pet sitting on four legs like a real frog (not standing like a person): blue-green skin with light spots, a curling little water wave on its head like a crest, cream belly, webbed feet, cheerful wide smile, a few floating bubbles. Keep the pixels as small and fine as in the reference.'),
    'tide_frog': ('about 70% of', 'a grown frog pet of the sea, an animal sitting on four legs like a real frog (NOT standing like a person, no clothes, no cape): deep blue skin with white foam-like spots, a crest shaped like a breaking ocean wave on its head, a small pink seashell on its back, calm confident smile.'),
    'storm_frog': ('about 70% of', 'a grown frog pet of thunder: dark teal skin with bright yellow lightning stripes, a puffed throat sac crackling with sparks, a small rain cloud floating above its head.'),
    'cloud_moth': ('about 75% of', 'an evolved moth pet: bigger soft white wings shaped like fluffy clouds with light blue edges, fluffy white body, curly antennae, dreamy kind eyes.'),
    'gale_moth': ('about 85% of', 'a grown moth pet of wind: wide sky-blue and teal wings with swirling wind patterns, small swirls of wind around it, sleek fluffy body, determined eyes.'),
    'moon_moth': ('about 85% of', 'a grown moth pet of moonlight, an animal (NOT a person, no human body, no clothes): a fluffy round lavender moth body with six tiny legs, big pale lavender and silver wings with glowing crescent-moon markings, feathery antennae with a tiny star on each tip, small cute animal face, gentle sleepy smile.'),
    # meadow monsters
    'angry_bunny': ('about 60% of', 'an angry brown bunny monster with furrowed brows, puffed cheeks and a stomping foot.'),
    'dizzy_sheep': ('about 70% of', 'a fluffy cream sheep monster with a dark grey face, spiral dizzy eyes and little stars circling its head.'),
    'firetail_fox': ('about 80% of', 'a cunning orange fox monster with a white chest and a huge bushy tail tipped with real flames, sly grin.'),
    'puddle_frog': ('about 60% of', 'a teal-blue water frog monster splashing water drops, wide mouth, cheeky grin.'),
    'mud_pig': ('about 75% of', 'a grumpy pig monster covered in brown mud splashes, angry eyes, muddy hooves.'),
    'thunder_bull': ('about 110% of', 'a stocky brown bull monster with big curved ivory horns, a yellow lightning mark on its forehead, a gold nose ring, angry red eyes, sparks around it.'),
    'little_wolf': ('about 75% of', 'a small mischievous grey wolf monster sitting up, yellow eyes, sharp grin.'),
    'faded_wolf': ('about 130% of', 'the boss Faded Wolf: a big menacing dusky purple-grey wolf that has escaped from a storybook, glowing red eyes, ragged fur fading into wisps at the edges, bared fangs.'),
    # three little pigs monsters
    'tumble_weed': ('about 65% of', 'a rolling ball of dry golden straw monster with angry eyes and a grin, loose stalks sticking out.'),
    'stick_bug': ('about 80% of', 'a thin stick-insect monster that looks like a living twig, six long thin legs, big round eyes, small antennae.'),
    'thief_crow': ('about 70% of', 'a sly black crow monster holding a stolen shiny red apple, sneaky narrow eyes, yellow beak.'),
    'angry_bee': ('about 60% of', 'a chubby yellow-and-black striped bee monster with an angry face, buzzing translucent wings and a sharp stinger.'),
    'huff_pup': ('about 65% of', 'a small light-brown wolf pup monster with puffed cheeks, trying to blow a little gust of wind.'),
    'huff_wolf': ('about 130% of', 'the boss Huff Wolf: a big brown wolf with huge puffed-out cheeks blowing a strong gust of wind (swirling white wind lines), yellow eyes, scruffy fur.'),
    # misty forest monsters
    'mist_shroom': ('about 65% of', 'a purple-blue mushroom monster with glowing pale spots, a sleepy face, puffs of mist around it.'),
    'ember_bat': ('about 70% of', 'a bat monster with red-orange wings, dark body, orange eyes, a little flame for a tail.'),
    'river_otter': ('about 75% of', 'a brown river otter monster standing on its hind legs, cream face, holding a blue shell, water drops.'),
    'stone_turtle': ('about 75% of', 'a turtle monster with a heavy grey stone shell patched with green moss, green head and legs, stubborn face.'),
    'storm_owl': ('about 80% of', 'a blue-grey owl monster with big yellow eyes, feather tufts, crackling yellow lightning around its wings.'),
    'shadow_cub': ('about 75% of', 'a bear cub monster made of dark purple shadow, glowing lilac eyes, wisps of shadow drifting off.'),
    'echo_treant': ('about 140% of', 'the boss Echo Treant: a tree spirit with a face in its bark trunk, glowing green eyes, branch arms, a big leafy crown with small pink blossoms, root feet.'),
}


GEN = os.path.join(os.path.expanduser('~'), '.codex', 'generated_images')


def fetch(cid, raw):
    """Codex keeps every generated picture in ~/.codex/generated_images/<session id>/; take this run's newest one
    (sometimes the agent cannot copy it out itself)"""
    try:
        sid = next(l.split()[-1] for l in open(os.path.join(HERE, 'logs', cid + '.txt'), encoding='utf-8', errors='replace') if l.startswith('session id:'))
        d = os.path.join(GEN, sid)
        pics = sorted((os.path.join(d, f) for f in os.listdir(d) if f.endswith('.png')), key=os.path.getmtime)
        if pics: shutil.copyfile(pics[-1], raw)
    except (StopIteration, OSError):
        pass


def run(cid, force=False):
    raw = os.path.join(HERE, 'out', f'{cid}_raw.png')
    if force or not os.path.exists(raw):
        scale, desc = CHARS[cid]
        prompt = STYLE.format(id=cid, scale=scale, desc=desc)
        with open(os.path.join(HERE, 'logs', cid + '.txt'), 'w', encoding='utf-8') as log:
            # the prompt goes in on stdin ('-'): Windows' codex.cmd shim cannot pass a multi-line argument
            subprocess.run([shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', '-i', REF, '-'],
                           cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
        fetch(cid, raw)
    if not os.path.exists(raw):
        return cid, 'NO IMAGE'
    r = subprocess.run([sys.executable, 'pixelize.py', raw, os.path.join('out', f'{cid}-256.png'), '--colors', '32', '--up', '2'],
                       cwd=HERE, capture_output=True, text=True)
    return cid, (r.stdout.strip().splitlines() or [r.stderr.strip()])[0]


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    jobs = int(sys.argv[sys.argv.index('--jobs') + 1]) if '--jobs' in sys.argv else 4
    if '--jobs' in sys.argv: args.remove(str(jobs))
    force = '--force' in sys.argv
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True)
    ids = args or list(CHARS)
    with cf.ThreadPoolExecutor(jobs) as ex:
        for cid, msg in ex.map(lambda c: run(c, force), ids):
            print(cid, '-', msg, flush=True)
