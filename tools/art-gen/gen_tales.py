"""故事屋 picture-book illustrations with ChatGPT image generation through the Codex CLI (user's choice for the books,
2026-12-04; characters, pets, monsters and animations still use PixelLab).

usage: python gen_tales.py <book id> [image ids...] [--ref <image id>] [--jobs 3] [--force]
       python gen_tales.py --export <image ids...>   (cut again after changing tales-crop.json)

Each prompt = the book's `style` + the look of every book character the picture names + the picture's own line from
assets/content-src/books/<book>.json (`images`). With --ref, that already drawn picture of the book is attached so the
characters and style stay the same from picture to picture (draw the cover first, then the rest with --ref <cover>).
Raw pictures go to out/tales/<id>_raw.png (not in git), logs to logs/tales-<id>.txt; each is then cut to the reader's
2:1 frame and saved as public/assets/tales/<id>.webp (1040 × 520, WebP keeps the app small), which `npm run content` lists in the book's `drawn`.
Uses the ChatGPT account's image quota (about 1–2 minutes a picture).
"""
import json, os, re, shutil, subprocess, sys, concurrent.futures as cf
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out', 'tales')
PUB = os.path.join(ROOT, 'public', 'assets', 'tales')
GEN = os.path.join(os.path.expanduser('~'), '.codex', 'generated_images')
W, H = 1040, 520

HEAD = """Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.

This is an illustration for an original children's picture book (ages 6-10) inside a kids' English-learning game.
- Wide landscape image (3:2). The top and bottom sixth will be cut off, so keep every important thing inside the
  middle band; nothing important touching the edges.
- Absolutely no text, letters, numbers or words anywhere in the picture (sound effects are drawn as shapes only).
- No human children or hero characters in the picture (the game draws the child's own hero over the lower left corner,
  so keep the lower left corner free of important things).
- Original design; do not copy any existing book, film, cartoon or game character.
{ref}
Style: {style}

Characters in this picture (keep their looks exactly):
{chars}

The picture: {scene}
"""
REF_NOTE = """- The attached picture is an earlier illustration of the SAME book: draw in exactly the same art style, colours and
  line work, and draw every character that appears in both exactly as it looks there (same shape, colours, details).
"""
# words in a picture's line that name a character, beyond its id and name
ALIAS = {'mom': ['mother bird'], 'pipi': ['yellow bird'], 'mother': ['mother panda'], 'brother': ['brother panda'],
         'owl': ['owl'], 'books': ['books'], 'cloud': ['grey cloud']}


def book(bid):
    return json.load(open(os.path.join(ROOT, 'assets', 'content-src', 'books', bid + '.json'), encoding='utf-8'))


def chars_in(b, scene):
    low = scene.lower()
    hits = [c for c in b['characters'] if any(k.lower() in low for k in [c['id'], c['name'].replace('the ', ''), *ALIAS.get(c['id'], [])])]
    return '\n'.join(f"- {c['name']} ({c['nameZh']}): {c['look']}" for c in hits) or '- (none named)'


def fetch(log, raw):
    """take this run's newest picture from ~/.codex/generated_images/<session id>/"""
    try:
        sid = next(l.split()[-1] for l in open(log, encoding='utf-8', errors='replace') if l.startswith('session id:'))
        d = os.path.join(GEN, sid)
        pics = sorted((os.path.join(d, f) for f in os.listdir(d) if f.endswith('.png')), key=os.path.getmtime)
        if pics: shutil.copyfile(pics[-1], raw)
    except (StopIteration, OSError):
        pass


# where the 2:1 band is cut from a taller picture: 0 = keep the top, 0.5 = the middle (default), 1 = keep the bottom.
# Set per picture after looking at it (tales-crop.json next to this script, kept in git).
CROP = os.path.join(HERE, 'tales-crop.json')


def export(iid):
    """cut the 2:1 band (tales-crop.json, else the middle) and scale it to the reader's frame"""
    im = Image.open(os.path.join(OUT, iid + '_raw.png')).convert('RGB')
    at = json.load(open(CROP, encoding='utf-8')).get(iid, 0.5) if os.path.exists(CROP) else 0.5
    w, h = im.size
    if w / h > W / H:
        nw = round(h * W / H); x = round((w - nw) * at); im = im.crop((x, 0, x + nw, h))
    else:
        nh = round(w * H / W); y = round((h - nh) * at); im = im.crop((0, y, w, y + nh))
    im.resize((W, H), Image.LANCZOS).save(os.path.join(PUB, iid + '.webp'), quality=86, method=6)


def run(b, iid, ref, force):
    raw = os.path.join(OUT, iid + '_raw.png')
    if force or not os.path.exists(raw):
        scene = b['images'][iid]
        prompt = HEAD.format(ref=REF_NOTE if ref else '', style=b['style'], chars=chars_in(b, scene), scene=scene)
        refs = ['-i', os.path.join(OUT, ref + '_raw.png')] if ref else []
        log = os.path.join(HERE, 'logs', f'tales-{iid}.txt')
        with open(log, 'w', encoding='utf-8') as f:
            f.write(prompt + '\n---\n'); f.flush()
            # the prompt goes in on stdin ('-'): Windows' codex.cmd shim cannot pass a multi-line argument
            subprocess.run([shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', *refs, '-'],
                           cwd=HERE, input=prompt.encode('utf-8'), stdout=f, stderr=subprocess.STDOUT, timeout=900)
        fetch(log, raw)
    if not os.path.exists(raw):
        return iid, 'NO IMAGE'
    export(iid)
    return iid, 'ok'


def main():
    args = sys.argv[1:]
    if args and args[0] == '--export':
        for iid in args[1:]: export(iid); print(iid, 'exported')
        return
    force = '--force' in args
    jobs = int(args[args.index('--jobs') + 1]) if '--jobs' in args else 3
    ref = args[args.index('--ref') + 1] if '--ref' in args else None
    pos = [a for i, a in enumerate(args) if not a.startswith('--') and (i == 0 or args[i - 1] not in ('--jobs', '--ref'))]
    b = book(pos[0])
    ids = pos[1:] or list(b['images'])
    for i in ids:
        if i not in b['images']: sys.exit(f'{i}: no such picture in {pos[0]}')
    if ref and not os.path.exists(os.path.join(OUT, ref + '_raw.png')): sys.exit(f'--ref {ref}: draw it first')
    os.makedirs(OUT, exist_ok=True); os.makedirs(PUB, exist_ok=True); os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True)
    with cf.ThreadPoolExecutor(jobs) as ex:
        for iid, msg in ex.map(lambda i: run(b, i, ref, force), ids):
            print(iid, msg, flush=True)


if __name__ == '__main__':
    main()
