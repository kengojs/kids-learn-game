"""The magic chest of the chest stage (GDD §10.4, 2026-11-26): a closed and an open picture of the SAME chest, with Codex.

usage: python gen_chest.py [closed|open] [--force]      (then it exports both to public/assets/hd/chest/)

- closed: drawn with the approved HD style icon (out/hd/icon/coin_raw.png) attached, so it matches the icon set;
- open:   drawn with the closed chest attached, so it is the very same chest with the lid thrown back and light inside;
- export: pixelize.py on the model's own fine grid, 48 colours, centred in 192 x 192 (the stage shows it about 220 px tall).
Raw pictures in out/hd/chest/<name>_raw.png (not in git); logs in logs/hd_chest_<name>.txt.
"""
import os, shutil, subprocess, sys
from PIL import Image
from gen import HERE, fetch

HEAD = "Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.\n\n"
STYLE = """Draw ONE big treasure chest for a cosy, bright kids' fantasy storybook RPG, in DETAILED PIXEL ART:
- small pixels: the whole picture is a fine grid of about 128 x 128 art pixels, so the chest has lots of clean detail;
- clean dark brown-purple outline, soft cel shading with 4-5 tones per colour, warm highlights, cool purple-blue shadows,
  bright friendly saturated colours, small white shines on the gold and the gems;
- crisp square pixels on a strict grid, no anti-aliasing, no blur, no text, no letters, no numbers, no watermark, no ground shadow;
- seen from the front and a little above (three-quarter view), centred, filling about 80% of the picture;
- background: one flat solid pure green colour (#00FF00) filling the whole image (do not use that green on the chest or its light);
- original design; do not copy any existing game's chest.
"""
CHEST = """The chest: a MAGIC treasure chest, cute and chunky, slightly wider than tall. Rounded barrel-top lid. Polished warm
cherry-red wood planks, thick shiny GOLD corner caps and two gold bands across lid and body, little gold rivets.
On the front a big round gold lock plate with a glowing star-shaped sky-blue gem in the middle (the magic seal).
Small purple and teal gems set in the gold bands, a soft curly gold filigree pattern on the lid. It looks precious and
exciting, like it holds something wonderful."""
JOBS = {
    'closed': (HEAD + STYLE + "\nThe attached picture is an icon from the SAME art set: match its pixel size, outline, shading and palette.\n\n"
               + CHEST + "\nThe chest is CLOSED and locked.", 'out/hd/icon/coin_raw.png'),
    'open': (HEAD + STYLE + "\nThe attached picture is THIS chest closed: draw the very same chest (same shape, colours, gold, gems, size "
             "and view), but OPEN.\n\n" + CHEST + "\nThe chest is OPEN: the lid is thrown back and stands up behind the body, showing "
             "its dark red inside lining; the inside is heaped with gold coins and a few sparkling gems, and warm golden light "
             "beams and little star sparkles rise out of it. The star gem on the lock is no longer glowing.", 'out/hd/chest/closed_raw.png'),
}
PUB = os.path.join(HERE, '..', '..', 'public', 'assets', 'hd', 'chest')
SIDE = 192


def raw_path(name): return os.path.join(HERE, 'out', 'hd', 'chest', f'{name}_raw.png')


def gen(name, force=False):
    prompt, ref = JOBS[name]
    raw, lid = raw_path(name), 'hd_chest_' + name
    if os.path.exists(raw) and not force: return
    if not os.path.exists(os.path.join(HERE, ref)): sys.exit(f'{name}: reference {ref} is missing (draw closed first)')
    with open(os.path.join(HERE, 'logs', lid + '.txt'), 'w', encoding='utf-8') as log:
        subprocess.run([shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', '-i', ref, '-'],
                       cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
    fetch(lid, raw)
    print(name, 'ok' if os.path.exists(raw) else 'NO IMAGE', flush=True)


def export(name):
    raw = raw_path(name)
    if not os.path.exists(raw): print('missing', name); return
    out = os.path.join(PUB, f'magic_chest{"_open" if name == "open" else ""}.png')
    subprocess.run([sys.executable, 'pixelize.py', raw, out, '--size', str(SIDE), '--up', '1', '--colors', '48'], cwd=HERE, check=True, capture_output=True)
    os.remove(out.replace('.png', '@4x.png'))
    im = Image.open(out).convert('RGBA'); box = im.getchannel('A').getbbox()
    obj = im.crop(box); c = Image.new('RGBA', (SIDE, SIDE), (0, 0, 0, 0))
    c.paste(obj, ((SIDE - obj.width) // 2, SIDE - obj.height)); c.save(out)  # standing on the bottom edge
    print('exported', out, obj.size)


if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True); os.makedirs(os.path.dirname(raw_path('x')), exist_ok=True); os.makedirs(PUB, exist_ok=True)
    names = [a for a in sys.argv[1:] if not a.startswith('--')] or ['closed', 'open']
    for n in names: gen(n, '--force' in sys.argv)
    for n in ('closed', 'open'): export(n)
