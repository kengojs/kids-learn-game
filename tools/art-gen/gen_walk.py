"""Hand-drawn walk frames for the village NPCs, with Codex, from each NPC's own picture.

usage: python gen_walk.py [ids...] [--jobs 4] [--force]

Every village NPC (the ones standing in the Hub) gets two stride frames, <id>@walk1 (one foot forward) and
<id>@walk2 (the other foot forward). The reference is that NPC's own approved picture (out/<id>_raw.png), so face,
clothes, colours, size and framing stay the same and only the legs and arms move. Writes out/<id>@walkN_raw.png;
`python export.py` then puts them in the game, where the walk pose plays walk1 -> still -> walk2 -> still.
Logs go to logs/<id>@walkN.txt.
"""
import os, shutil, subprocess, sys, concurrent.futures as cf
from gen import HERE, fetch

WALK_STYLE = """Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.

The attached picture is a character from a cosy kids' fantasy RPG. Draw THE SAME CHARACTER again as one frame of a
walking animation: identical in every way (same face, hair, clothes, held items, colours, size, pixel size, outline and
shading, facing the same direction at the same angle, same framing and same position in the picture), EXCEPT the pose:
{stride}
- the head and body stay at the same height and place as in the reference; only legs, feet and arms change;
- do NOT mirror or flip the picture: the face looks the same way as in the reference, and every held item stays in
  the same hand on the same side of the picture;
- crisp square pixels on a strict grid, no anti-aliasing, no blur, no text, no motion lines, no ground shadow;
- background: one flat solid pure green colour (#00FF00) filling the whole image;
- original design.
"""
STRIDES = {
    'walk1': 'mid-stride, walking: the leg nearer the viewer steps forward and the other leg is back, the arms swing the opposite way to the legs (keep anything held in the hands).',
    'walk2': 'mid-stride, walking: the leg further from the viewer steps forward and the nearer leg is back, the arms swing the opposite way to the legs (keep anything held in the hands).',
}
# the Hub's villagers (region NPCs with a chat knot), by their picture id
NPCS = ['red_hood', 'chief', 'pipi', 'smith', 'grocer', 'grandma',  # xinxin_meadow
        'pig_hay', 'pig_twig', 'pig_brick', 'farmer', 'mason',      # three_pigs
        'momo', 'ranger', 'tinker',                                  # misty_forest (retired)
        'jack', 'baker', 'peddler',                                  # jack_beanstalk (the harp floats: no walk frames)
        'goat_s', 'goat_m', 'miller', 'ferryman',                    # billy_goats
        'dog', 'cat', 'bread_aunt', 'pot_tinker',                    # bremen_band
        'ali', 'marjana', 'spice_granny', 'coppersmith',             # ali_baba
        'mama_duck', 'cottage_cat', 'cottage_granny', 'beaver_carpenter',  # ugly_duckling
        'houyi', 'change_e', 'herb_auntie', 'bow_smith',             # houyi_suns
        'pinocchio', 'geppetto', 'fairy_snail', 'toy_maker',         # pinocchio
        'dorothy', 'straw_man', 'tin_man', 'munchkin_cook', 'gate_guard']   # wizard_oz

JOBS = {f'{c}@{w}': (os.path.join('out', f'{c}@{w}_raw.png'), f'out/{c}_raw.png', WALK_STYLE.format(stride=s))
        for c in NPCS for w, s in STRIDES.items()}


def run(jid, force=False):
    raw, ref, prompt = JOBS[jid]
    raw = os.path.join(HERE, raw)
    if force or not os.path.exists(raw):
        with open(os.path.join(HERE, 'logs', jid + '.txt'), 'w', encoding='utf-8') as log:
            # the prompt goes in on stdin ('-'): Windows' codex.cmd shim cannot pass a multi-line argument
            subprocess.run([shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', '-i', ref, '-'],
                           cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
        fetch(jid, raw)
    return jid, 'ok' if os.path.exists(raw) else 'NO IMAGE'


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    jobs = int(sys.argv[sys.argv.index('--jobs') + 1]) if '--jobs' in sys.argv else 4
    if '--jobs' in sys.argv: args.remove(str(jobs))
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True)
    ids = [j for a in args for j in ([a] if a in JOBS else [f'{a}@{w}' for w in STRIDES])] if args else list(JOBS)
    with cf.ThreadPoolExecutor(jobs) as ex:
        for jid, msg in ex.map(lambda j: run(j, '--force' in sys.argv), ids):
            print(jid, '-', msg, flush=True)
