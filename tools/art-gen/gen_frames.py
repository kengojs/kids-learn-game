"""Equipment frame PIECES with Codex (ChatGPT image generation), 2026-11-25 (GDD §7.6 装备界面的拼接边框).

usage: python gen_frames.py [ids...] [--jobs 4] [--force]      ids: '<tier>:<piece>' or a tier ('set', 'orange', ...)

Equipment frames are not painted per screen: the game splices every card, slot and list row in code
(src/ui/gearframe.ts) from a small kit of pieces per tier, so one kit fits any size:
- frame: one whole empty square frame; export_frames.py cuts out its four corners and a tileable strip of each edge;
- crest: the ornament that sits on the middle of the top edge;
- stud:  a small gem stud the game sets along the edges and in the corners.
Tiers: plain (white / green / blue / purple: pale silver, tinted by the game to the quality colour), set (vines and
leaves, green gems), orange (gold filigree, amber gems) and red (crimson and black iron, ruby, flames).
Raw pictures go to out/frames/<tier>/<piece>_raw.png; `python export_frames.py` puts them in the game.
"""
import os, shutil, subprocess, sys, concurrent.futures as cf
from gen import HERE, fetch

HEAD = "Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.\n\n"
PIXEL = ("DETAILED PIXEL ART for a cosy, bright kids' fantasy storybook RPG user interface: crisp square pixels on a strict "
         "fine grid, clean cel shading with 4-5 tones, clean dark outline, no anti-aliasing, no blur, no text, no letters, "
         "no numbers, no watermark, original design (not from any existing game)")
GREEN = "background: one flat solid pure green colour (#00FF00) filling the whole image (do not use that green anywhere on the art)."

FRAME = HEAD + """Draw ONE square (1:1) ornamental FRAME BORDER for an item card in a game menu, in """ + PIXEL + """.
- seen straight on, completely flat, perfectly symmetrical left-right and top-bottom;
- the border is a band about 9% of the image wide running all round, with a decorated CORNER piece in each of the four
  corners (each corner ornament about 22% of the image wide); between the corners the four edges are a plain, evenly
  repeating pattern (the same small motif repeated, so a slice of it can be tiled longer);
- nothing in the middle: the whole inside of the frame and the outside margin are the flat green background;
- no crest, no gems in the middle of the edges, no label plate, no shadow;
- """ + GREEN + """
Style: {desc}
"""
CREST = HEAD + """Draw ONE ornament (crest) that sits on the middle of the top edge of an item card frame in a game menu, in """ + PIXEL + """.
- seen straight on, flat, perfectly symmetrical left-right, about twice as wide as tall, centred, filling about 80% of the
  picture width, with green margin all round; the bottom is a straight flat base that can sit on a frame edge;
- """ + GREEN + """
Crest: {desc}
"""
STUD = HEAD + """Draw ONE small round gem stud (a cut gemstone set in a little metal mount) for decorating a game menu frame,
in """ + PIXEL + """.
- seen straight on, flat, symmetrical, centred, filling about 70% of the picture, green margin all round;
- """ + GREEN + """
Stud: {desc}
"""

TIERS = {
    'plain': {
        'frame': 'a neat, simple, elegant frame of PALE LIGHT NEUTRAL SILVER-GREY metal (the game tints it to the item '
                 'quality colour), thin double bevelled lines, small rounded rivets along the edges, small leaf-shaped '
                 'corner pieces. Only pale greys and white, no other colours.',
        'crest': 'a small simple pale silver-grey shield-shaped plate with a tiny star, only pale greys and white.',
        'stud': 'a small round pale silver-white crystal in a silver-grey mount, only pale greys and white.',
    },
    'set': {
        'frame': 'a living frame of twisting green vines and fresh leaves wrapped around a thin light-wood band; each corner '
                 'is a curl of vine with three leaves and a small green gem; fresh greens, light wood brown.',
        'crest': 'three interlinked golden-green rings (a chain of three) with two leaves sprouting on each side.',
        'stud': 'a bright emerald green round gem in a small light-wood and leaf mount.',
    },
    'orange': {
        'frame': 'a rich gilded frame of shining gold filigree: fine scrolls and curls, a bright gold outer line and a warm '
                 'amber inner line; each corner a big gold scroll ornament with a small amber gem; gold, amber, warm cream '
                 'highlights.',
        'crest': 'a radiant golden star with short sun rays and two small gold scroll wings, an amber gem in its middle.',
        'stud': 'a glowing warm amber-orange round gem in a shiny gold mount.',
    },
    'red': {
        'frame': 'a powerful frame of dark crimson red metal with black iron edges, sharp but friendly (not scary) flame-like '
                 'curls; each corner a small black iron dragon-wing shape with a ruby; crimson, black iron, bright orange '
                 'flame highlights.',
        'crest': 'a bright friendly flame crest: a big stylised fire flame between two small black iron dragon wings, a ruby at '
                 'the bottom (cute, not scary).',
        'stud': 'a deep shining ruby red round gem in a black iron mount with a tiny orange glint.',
    },
}
PROMPT = {'frame': FRAME, 'crest': CREST, 'stud': STUD}
JOBS = {f'{t}:{p}': (t, p, PROMPT[p].format(desc=d)) for t, ps in TIERS.items() for p, d in ps.items()}


def raw_path(tier, piece):
    return os.path.join(HERE, 'out', 'frames', tier, f'{piece}_raw.png')


def run(jid, force=False):
    tier, piece, prompt = JOBS[jid]
    raw, lid = raw_path(tier, piece), f'frames_{tier}_{piece}'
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
    for t in TIERS: os.makedirs(os.path.join(HERE, 'out', 'frames', t), exist_ok=True)
    ids = []
    for a in args or list(JOBS): ids += [j for j in JOBS if j.split(':')[0] == a] if ':' not in a else [a]
    with cf.ThreadPoolExecutor(jobs) as ex:
        for jid, msg in ex.map(lambda j: run(j, '--force' in sys.argv), ids): print(jid, '-', msg, flush=True)
