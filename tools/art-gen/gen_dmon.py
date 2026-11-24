"""地宫 monster pictures with Codex (ChatGPT image generation), 2026-11-24 (GDD §5.8).

usage: python gen_dmon.py [ids...] [--jobs 5] [--force] [--floors 1-100]

One picture per row of the dungeon_monsters table (built into public/content/common.json by `npm run content`;
the table comes from tools/content/seed-dungeon-monsters.mjs). Same style block and hero style reference as the
other characters (gen.py), so they sit next to the storybook monsters. Raw pictures go to out/dmon/<id>_raw.png
(already drawn ones are skipped, so a stopped run just picks up again); `python export_dmon.py` puts them in the game.
"""
import json, os, shutil, subprocess, sys, concurrent.futures as cf
from gen import HERE, STYLE, REF, fetch

GAME = os.path.join(HERE, '..', '..')
NOTE = (' It is a monster the hero fights in a dungeon: a little fierce but cute and friendly-looking for young children,'
        ' clearly ONE creature, in a ready-to-fight pose. It must be an ORIGINAL creature that does not look like any Pokémon,'
        ' Digimon or other existing game or cartoon monster.')

# redraws after review (2026-11-24): first drafts that came out too close to well-known monsters get a firmer look
AVOID = {
    'dm_fire_dino': ' Make it a stocky round little dinosaur with a dark red-brown body, glowing ember spots along its back and a smoking snout; NO flame on the tip of its tail, not orange.',
    'dm_fire_lizard': ' Make it a long flat-headed salamander with a charcoal-black body and glowing orange lava cracks; NO flame on the tip of its tail.',
    'dm_water_dino': ' Make it a little long-necked sauropod with teal-green skin and seaweed frills down its neck; not a turtle, not a crocodile, no shell.',
    'dm_water_penguin': ' Make it a round puffin-like seabird with a white face, a teal and coral striped beak and dark slate feathers; not blue, no wave pattern on the belly.',
    'dm_thunder_rabbit': ' Make it a grey-violet jackrabbit with short rounded ears and fluffy storm-cloud tufts that crackle; NOT yellow, no red cheeks, no lightning-bolt shaped tail.',
    'dm_thunder_drake': ' Make it a slate-grey and teal little wyvern with a pale yellow crest of spiky feathers instead of horns, storm-cloud wings; not purple, no curved golden horns.',
    'dm_thunder_gargoyle': ' Make it a stone-grey gargoyle with a cracked granite body, glowing pale-yellow eyes and tiny bat wings; not purple, no golden horns, not a dragon.',
    'dm_fire_drake': ' Make it a small legless wyrm with two wings, a deep crimson body and golden horns; not orange, no flame on its tail.',
}


def monsters():
    common = json.load(open(os.path.join(GAME, 'public', 'content', 'common.json'), encoding='utf-8'))
    return sorted(common['dungeonMonsters'].values(), key=lambda m: (m['floor'], m['slot']))


def raw_path(mid):
    return os.path.join(HERE, 'out', 'dmon', f'{mid}_raw.png')


def run(m, force=False):
    raw, lid = raw_path(m['id']), 'dmon_' + m['id']
    if force or not os.path.exists(raw):
        prompt = STYLE.format(scale='about 70% of', desc=m['desc'] + NOTE + AVOID.get(m['id'], ''))
        cmd = [shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', '-i', REF, '-']
        with open(os.path.join(HERE, 'logs', lid + '.txt'), 'w', encoding='utf-8') as log:
            try: subprocess.run(cmd, cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
            except subprocess.TimeoutExpired: pass
        fetch(lid, raw)
    return m['id'], 'ok' if os.path.exists(raw) else 'NO IMAGE'


if __name__ == '__main__':
    argv = sys.argv[1:]
    jobs = int(argv[argv.index('--jobs') + 1]) if '--jobs' in argv else 4
    lo, hi = (map(int, argv[argv.index('--floors') + 1].split('-')) if '--floors' in argv else (1, 10 ** 6))
    ids = [a for a in argv if not a.startswith('--') and not a[0].isdigit()]
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True); os.makedirs(os.path.join(HERE, 'out', 'dmon'), exist_ok=True)
    todo = [m for m in monsters() if lo <= m['floor'] <= hi and (not ids or m['id'] in ids)]
    done = 0
    with cf.ThreadPoolExecutor(jobs) as ex:
        for mid, msg in ex.map(lambda m: run(m, '--force' in argv), todo):
            done += 1; print(f'[{done}/{len(todo)}]', mid, '-', msg, flush=True)
