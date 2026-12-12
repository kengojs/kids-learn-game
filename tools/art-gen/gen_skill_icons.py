"""One pixel-art icon per skill (GDD §5.5), made with the tela service like every other picture in the game.

    python tools/art-gen/gen_skill_icons.py                 # every skill that has no icon yet (it resumes)
    python tools/art-gen/gen_skill_icons.py --ids fireball,m_fire1 --seed 202
    python tools/art-gen/gen_skill_icons.py --sheet         # contact sheet of what is done, for review

For each skill: a 1024 draft from its SUBJECTS line -> snap to the 21-px block grid the model draws on -> crop,
scale (nearest) to 96 px on a 128 px transparent canvas -> public/assets/skills/<id>.png. The raw draft and its
.json record stay in tools/art-gen/out/comfyui/skillicons/<id>/. Tela runs one job at a time: this is serial on
purpose (no concurrency), follows tools/art-gen/tela-workflow.md and the shared folder's rules.
"""
import argparse, json, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import comfyui_gen as cg  # noqa: E402  (tela client + the snapper the monsters use)
from PIL import Image  # noqa: E402

CELLS = 64       # art cells across an icon's longer side (was 21, then 30: 2026-12-13 the user asked for more detail)
PX = 4           # whole file pixels per art cell, so a 64-cell file is 256 x 256 px
ICON_BUDGET = {'neutral': 8, 'body': 18, 'warm': 10, 'accent': 16}  # a little more colour than the character palette
OUT = HERE / 'out' / 'comfyui' / 'skillicons'
DST = HERE.parent.parent / 'public' / 'assets' / 'skills'

# the shared look: same wording as the game's other pixel art, so the whole set matches
STYLE = ('pixel art, every pixel a crisp square block, a dark chocolate-brown outline round the shape, '
         'cel shading with 3 tones per colour, chunky and readable at small size, '
         'no anti-aliasing, no blur, no gradients, no dithering, no text, no watermark. '
         'plain flat pure white background, nothing else in the picture, no shadow, no frame, no badge. '
         'cute and funny, nothing scary, original design, do not copy any existing game\'s icon.')
# 2026-12-13: the user asked for MORE DETAIL in the icons, not bigger pictures — a few small extra elements of the
# same kind read as a whole skill instead of one lonely object (measured against one sample per icon in review)
DETAIL = ('a few small extra bits of the same kind float around the main thing (sparks, chips, motes or drops in the '
          'same colours), small and clear of the middle, so the icon reads as a whole skill and not one lonely object.')
SIZE = 'the object fills most of the square, centred, whole object visible with a little room round it.'

# skill id -> what the icon shows (one object, the skill's own thing)
SUBJECTS = {
    # ---- the first skills a child gets ----
    'strike': 'a short wooden wand with a bright white spark bursting from its tip',
    'fireball': 'a round ball of orange and yellow flame with a pale glowing core and two little flames on top',
    'stone_wall': 'a round grey stone shield with a thick pale stone rim and a small golden star engraved in the middle',
    'spark': 'one yellow lightning bolt with a white hot middle',
    'splash': 'a splash of blue water with five round drops flying up',
    'wind_gust': 'a swirl of pale green wind curling round two flying leaves',
    'vine_bind': 'two green vines with small leaves coiling round each other',
    'light_beam': 'a golden star with four long rays and small sparkles',
    'leaf_blade': 'a sharp green leaf shaped like a little blade with a white edge',
    'seed_shot': 'a brown acorn with a tiny green sprout, seen from the side',
    'bloom_burst': 'a pink flower bursting open with petals and yellow pollen flying out',
    'ember': 'a small orange flame with one spark above it',
    'bubble': 'three round blue soap bubbles of different sizes',
    'mist_veil': 'a soft pale-grey cloud of mist with two curls',
    'grandma_cake': 'a cupcake with white cream and a red cherry on top',
    'brick_wall': 'a small wall of red bricks with pale mortar lines',
    'flame_dash': 'a burning orange comet with a long fire tail',
    'tide_wave': 'a curling blue wave with white foam on its crest',
    'gale_storm': 'a grey-green spiral of storm wind with three leaves caught in it',
    'golden_egg': 'a shining golden egg with three small sparkles',
    'shadow_bite': 'a dark purple bite mark of two fangs with a smoky shadow round it',
    'night_howl': 'a pale blue crescent moon with two round sound rings',
    'thunder_storm': 'a dark storm cloud with three yellow lightning bolts under it',
    # ---- warrior: sword ----
    'w_sword1': 'a single steel sword cutting down with a white crescent of light along its blade',
    'w_sword2': 'two crossed steel swords with a blue ring of light spinning round them',
    'w_sword3': 'a heavy steel sword with a golden shock ring and a cracked grey armour plate under it',
    'w_sword4': 'five swords of white-blue light falling from above, points down',
    # ---- warrior: blade ----
    'w_blade1': 'a thin silver dagger with three white speed streaks behind it',
    'w_blade2': 'a dark purple afterimage of a blade with four white cut marks round it',
    'w_blade3': 'a swarm of seven small flying daggers in a fan, points forward',
    'w_blade4': 'a whirl of blue-white blade light, a spinning circle with sharp edges',
    # ---- warrior: hammer ----
    'w_hammer1': 'a big wooden hammer striking the ground with a golden shock ring',
    'w_hammer2': 'a wooden hammer hitting cracked ground with two golden rings spreading out',
    'w_hammer3': 'a wooden hammer with three grey rocks falling beside it and a cracked boulder',
    'w_hammer4': 'a wooden hammer splitting the earth with a golden pillar of light rising from the crack',
    # ---- warrior: bow ----
    'w_bow1': 'three arrows flying in a row with golden light trails',
    'w_bow2': 'a rain of green-fletched arrows falling out of a small cloud',
    'w_bow3': 'one huge glowing golden arrow with a long white streak behind it',
    'w_bow4': 'four burning arrows falling like small meteors with fire trails',
    # ---- mage: fire ----
    'm_fire1': 'a big orange explosion ball with a ring of fire round it',
    'm_fire2': 'a ring of eight flames closing in on an empty middle',
    'm_fire3': 'a winding dragon made of orange flame with a white hot head',
    'm_fire4': 'three flaming meteors falling from a dark orange sky',
    # ---- mage: water ----
    'm_water1': 'a round blue water ball with small drops flying off it',
    'm_water2': 'a tall splash of blue water with white foam and drops',
    'm_water3': 'a strong jet of blue water shooting forward with white spray',
    'm_water4': 'a giant deep-blue ocean wave curling over with white foam',
    # ---- mage: wind ----
    'm_wind1': 'a green leaf edged with a white wind blade, flying',
    'm_wind2': 'a gust of white-green wind with three leaves blowing across',
    'm_wind3': 'a cross of two white vacuum cuts through a green wind swirl',
    'm_wind4': 'a tall grey-green tornado funnel with leaves flying up round it',
    # ---- mage: earth ----
    'm_earth1': 'a grey rock falling with small cracks and dust under it',
    'm_earth2': 'five sharp stone spikes rising out of cracked brown ground',
    'm_earth3': 'a huge round grey boulder crashing down on a cracked stone floor',
    'm_earth4': 'brown ground breaking apart with glowing orange cracks and rising rocks',
    # ---- mage: thunder ----
    'm_thunder1': 'one bright yellow lightning bolt with white edges',
    'm_thunder2': 'lightning jumping between three white-blue points in a zigzag',
    'm_thunder3': 'a huge yellow lightning bolt striking the ground with white rays bursting out',
    'm_thunder4': 'a dark cloud raining many lightning bolts at once',
    # ---- pet element spells (tier 2-3) ----
    'p_fire2': 'a ring of small orange flames round a red-hot ember',
    'p_fire3': 'a storm of fireballs and orange flames sweeping sideways',
    'p_water2': 'a shower of blue bubbles and water drops falling from a small cloud',
    'p_water3': 'a spinning blue whirlpool with white foam and bubbles',
    'p_wind2': 'a small green whirlwind ring with leaves spinning round it',
    'p_wind3': 'a tall dark-green tornado storm with many leaves and white wind lines',
    'p_earth2': 'a shower of grey stones and pebbles falling on cracked ground',
    'p_earth3': 'a mountain split in two with rocks falling and a brown dust cloud',
    'p_thunder2': 'a net of blue-yellow lightning between four points',
    'p_thunder3': 'a sky full of lightning bolts striking down at once',
    'p_light2': 'a rain of golden light drops and small stars from a bright cloud',
    'p_light3': 'a great golden light beam coming down with a holy ring of rays',
    'p_dark2': 'a tide of purple-black shadow with two glowing eyes',
    'p_dark3': 'a mouth of darkness swallowing everything with purple smoke round it',
    # ---- story bosses ----
    'horn_charge': 'a pair of curved goat horns charging forward with a dust cloud',
    'grand_concert': 'a brass trumpet with three golden music notes and sound rings',
    'jar_trap': 'a round clay pot with a rope and two small spikes sticking out',
    'white_feather': 'one white swan feather inside a soft golden ring',
    'moonlight': 'a big pale-yellow full moon with soft light rings',
    'conscience_chirp': 'a small green cricket with a white speech bubble and a smile',
    'courage_roar': 'an open lion mouth roaring with orange sound rings bursting out',
    # ---- pet styles: physical ----
    'pet_combo_1': 'one pair of white claw marks with a small star',
    'pet_combo_2': 'two pairs of white claw marks crossing with stars',
    'pet_combo_3': 'four pairs of claw marks in a burst with many stars',
    'pet_crit_1': 'a golden X of light with a small star burst',
    'pet_crit_2': 'a bigger golden X of light with an exclamation-shaped starburst',
    'pet_crit_3': 'a huge golden X of light with rays and a crown of sparks',
    'pet_pierce_1': 'a white spear point breaking through a small grey shield',
    'pet_pierce_2': 'a white spear point smashing a grey shield into pieces',
    'pet_pierce_3': 'a white spear point breaking a stone wall with shards flying out',
    'pet_chase_1': 'a dark purple wolf paw print with a shadow trail',
    'pet_chase_2': 'two dark purple afterimages of a paw with a shadowy streak',
    'pet_chase_3': 'a dark purple shadow wolf head with glowing eyes',
    'pet_blood_1': 'a red heart with one drop of blood falling',
    'pet_blood_2': 'a red heart with three drops of blood and a small cup',
    'pet_blood_3': 'a big red heart with a wave of blood around it',
    # ---- pet styles: defence ----
    'pet_tank_1': 'a round grey shell with stone plates and a small shield',
    'pet_tank_2': 'a tall stone tower shield standing on a stone base with a small green leaf emblem in the middle',
    'pet_tank_3': 'a grey mountain standing behind a stone shield',
    'pet_thorns_1': 'a green cactus with white thorns',
    'pet_thorns_2': 'a green thorn armour plate with leaves and spikes',
    'pet_thorns_3': 'a golden crown full of green thorns and leaves',
    'pet_guard_1': 'a golden dome shield with a small cross of light',
    'pet_guard_2': 'a wide golden dome covering three small figures',
    'pet_guard_3': 'a bright golden wall of light with rays and a star',
    'pet_bulwark_1': 'a red heart inside a stone shield',
    'pet_bulwark_2': 'a red heart wall of blood-red bricks',
    'pet_bulwark_3': 'a red castle tower with a heart banner',
    # ---- pet styles: healing ----
    'pet_regen_1': 'a blue spring of water with drops rising out of it',
    'pet_regen_2': 'a green sprout growing out of brown soil with water drops',
    'pet_regen_3': 'a big green tree with light drops and leaves',
    'pet_heal_1': 'a soft green breeze with three leaves and small crosses',
    'pet_heal_2': 'a green rain cloud with falling drops and leaves',
    'pet_heal_3': 'a green-white rainbow with leaves and sparkles',
    'pet_shield_1': 'a white feather above a soft blue round shield',
    'pet_shield_2': 'a white cloud shield with feathers falling round it',
    'pet_shield_3': 'a deep-blue starry sky held inside a round shield',
    # ---- pet styles: buffs ----
    'pet_warcry_1': 'a golden music note with a small orange flame',
    'pet_warcry_2': 'a curved brass horn with a red banner and a note',
    'pet_warcry_3': 'a golden trophy cup with a star and a banner',
    'pet_haste_1': 'two green leaves with white speed lines',
    'pet_haste_2': 'three white speed arrows with green wind lines',
    'pet_haste_3': 'a green wind whirl with a white arrow through it',
    'pet_defup_1': 'a small steel shield with a blue cross',
    'pet_defup_2': 'a thick wall of grey steel plates with round rivets and a small blue star plate in the middle',
    'pet_defup_3': 'a golden castle gate with stone walls',
    'pet_resup_1': 'a pink-yellow star with a soft ring of light',
    'pet_resup_2': 'a blue crystal ball with a rainbow ring round it',
    'pet_resup_3': 'a white shield with a rainbow and a star',
    # ---- support: sleep ----
    'sleep1': 'a soft yellow crescent moon with two small clouds',
    'sleep2': 'a big blue moon with three small stars round it',
    'sleep3': 'a golden harp with a pale blue note',
    'sleep4': 'a deep purple night sky with a big moon and drifting clouds',
    # ---- support: confuse ----
    'confuse1': 'a spinning pink-purple spiral with two stars',
    'confuse2': 'two spirals of different colours turning round each other',
    'confuse3': 'a grey-purple mist with two round eyes and a spiral',
    'confuse4': 'two theatre masks, one smiling one frowning, with stars',
    # ---- support: attack up ----
    'atk_buff1': 'an orange fist with a small flame',
    'atk_buff2': 'a small red drum with two drumsticks and sound lines',
    'atk_buff3': 'two crossed orange swords with a flame behind them',
    'atk_buff4': 'a golden trophy with two crossed swords and a red banner',
    # ---- support: speed up ----
    'spd_buff1': 'a green feather with white speed lines',
    'spd_buff2': 'a white arrow with green wind lines behind it',
    'spd_buff3': 'a green whirlwind with a white arrow in the middle',
    'spd_buff4': 'a golden star with four white speed streaks',
    # ---- support: defence up ----
    'def_buff1': 'a small blue shield with a white rim',
    'def_buff2': 'a round steel shield with a star in the middle',
    'def_buff3': 'a thick grey stone wall with a steel plate',
    'def_buff4': 'a grey mountain with a large stone shield in front',
    # ---- support: resistance up ----
    'res_buff1': 'a pink-yellow star with a soft glow ring',
    'res_buff2': 'a blue crystal with a rainbow ring round it',
    'res_buff3': 'a white shield with a star and a rainbow edge',
    'res_buff4': 'a rainbow ring with five small coloured orbs on it',
    # ---- starter pet skills ----
    'p_water1': 'a single fat blue water drop with a highlight',
    'p_light1': 'a small golden ball of light with soft rays',
}


SUBJECT_OVERRIDE: dict[str, str] = {}  # --subject "…": one review draft with a different description


def prompt_for(sid: str) -> str:
    sub = SUBJECT_OVERRIDE.get(sid) or SUBJECTS[sid]
    return f'a game skill icon of {sub}.\n{STYLE}\n{DETAIL}\n{SIZE}\n'


def fit_icon(cells: Image.Image) -> Image.Image:
    """Crop to the drawing, resample (nearest) so its longer side is CELLS art cells, then draw every cell as PX x PX
    square pixels: one art pixel is exactly PX file pixels, the file is CELLS x PX square."""
    im = cells.crop(cells.getbbox())
    k = CELLS / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.NEAREST)
    im = im.resize((im.width * PX, im.height * PX), Image.NEAREST)
    out = Image.new('RGBA', (CELLS * PX, CELLS * PX), (0, 0, 0, 0))
    out.alpha_composite(im, ((out.width - im.width) // 2, (out.height - im.height) // 2))
    return out


def snap_at(rgb, cells: int) -> Image.Image:
    """Snap the 1024 draft to a grid that leaves `cells` cells across the drawing's longer side (the model draws on a
    fixed block grid, so the cells are square and land on its own block edges)."""
    bg = cg.background(rgb)
    ys, xs = cg.np.nonzero(~bg)
    if len(xs) == 0:
        sys.exit('the draft is empty (all background)')
    w = int(xs.max() - xs.min() + 1)
    h = int(ys.max() - ys.min() + 1)
    grid = max(w, h) / cells
    return cg.snap_cells(rgb, grid, cg.grid_origin(rgb, grid, 1), cg.grid_origin(rgb, grid, 0))


def make_one(sid: str, seed: int, preview: bool = False, reuse: bool = False) -> None:
    d = OUT / sid
    d.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    raw = d / f'draft_1024_{seed}.png'
    if reuse and raw.exists():
        secs = 0.0
    else:
        png, secs = cg.tela_generate(prompt_for(sid), 1024, seed)
        raw.write_bytes(png)
        (d / f'draft_1024_{seed}.json').write_text(
            json.dumps({'mode': 'skill-icon', 'skill': sid, 'prompt': prompt_for(sid), 'seed': seed, 'size': 1024,
                        'cells': CELLS, 'px': PX, 'backend': 'tela', 'host': cg.TELA_URL, 'seconds': round(secs, 1)}, indent=1, ensure_ascii=False),
            encoding='utf-8')
    rgb = cg.load_rgb(raw, 1024)
    cells = snap_at(rgb, CELLS)
    icon = fit_icon(cg.to_palette(cells, cg.family_palette([cells], ICON_BUDGET)))
    dest_dir = (OUT / 'preview') if preview else DST
    dest_dir.mkdir(parents=True, exist_ok=True)
    icon.save(dest_dir / f'{sid}.png')
    where = dest_dir.relative_to(HERE.parent.parent) if not preview else dest_dir
    print(f'{sid:18s} {icon.width}x{icon.height}  {time.time() - t0:4.1f}s  -> {where}/{sid}.png', flush=True)


def sheet() -> None:
    """A labelled contact sheet of the icons made so far, plus a strip at the size the battle buttons use (review
    aids; written beside the raw drafts)."""
    from PIL import ImageDraw
    ids = [p.stem for p in sorted(DST.glob('*.png'))]
    cols, cell = 11, 112
    rows = (len(ids) + cols - 1) // cols
    out = Image.new('RGB', (cols * cell, rows * (cell + 14)), (246, 243, 232))
    dr = ImageDraw.Draw(out)
    for i, sid in enumerate(ids):
        x, y = (i % cols) * cell, (i // cols) * (cell + 14)
        im = Image.open(DST / f'{sid}.png').convert('RGBA').resize((cell - 8, cell - 8), Image.NEAREST)
        out.paste(im, (x + 4, y + 2), im)
        dr.text((x + 4, y + cell), sid[:16], fill=(40, 30, 20))
    dest = OUT / 'sheets' / f'icons-{len(ids)}.png'
    dest.parent.mkdir(parents=True, exist_ok=True)
    out.save(dest)
    # the same icons at the size a battle button shows them (26 px), so the detail can be judged where it is used
    strip = 26
    w = 13 * (strip + 6)
    tw = Image.new('RGB', (w, ((len(ids) + 12) // 13) * (strip + 6) + 6), (255, 241, 210))
    for i, sid in enumerate(ids):
        im = Image.open(DST / f'{sid}.png').convert('RGBA').resize((strip, strip), Image.LANCZOS)
        tw.paste(im, ((i % 13) * (strip + 6) + 3, (i // 13) * (strip + 6) + 3), im)
    tw.save(dest.parent / 'icons-at-26px.png')
    print(f'{len(ids)} icons -> {dest} (+ icons-at-26px.png)')


def stored_cells() -> tuple[int, int]:
    """The cells / pixels of the icons that are actually on disk, read from the newest draft record (a --cells
    experiment must not tell the game a size its files do not have)."""
    recs = sorted(OUT.glob('*/draft_1024_*.json'), key=lambda p: p.stat().st_mtime)
    if recs:
        try:
            d = json.loads(recs[-1].read_text(encoding='utf-8'))
            return int(d.get('cells', CELLS)), int(d.get('px', PX))
        except (OSError, ValueError):
            pass
    return CELLS, PX


def manifest() -> None:
    """src/ui/skill-icons.ts: the ids that have an icon, so the game loads just those (and the emoji stays the fallback).
    It also carries the cell count, because the game snaps the drawn size to a whole number of art cells."""
    ids = [p.stem for p in sorted(DST.glob('*.png'))]
    cells, px = stored_cells()
    if cells != CELLS:
        print(f'note: the icons on disk were made with {cells} cells; the list says {cells}', flush=True)
    dest = HERE.parent.parent / 'src' / 'ui' / 'skill-icons.ts'
    body = ('/* Generated by tools/art-gen/gen_skill_icons.py — do not edit by hand.\n'
            f'   The skills with an icon of their own ({len(ids)}), made with tela ({cells * px} x {cells * px} px pictures\n'
            f'   in public/assets/skills/<id>.png: {cells} art cells, {px} file pixels per cell).\n'
            "   hdart.ts loads them as 'ski:<id>'; a skill not listed here keeps its emoji picture. */\n"
            f'export const SKILL_ICON_CELLS = {cells};\n'
            f'export const SKILL_ICON_PX = {px};\n'
            'export const SKILL_ICONS: string[] = [\n'
            + ''.join(f"  '{i}',\n" for i in ids) + '];\n')
    dest.write_text(body, encoding='utf-8')
    print(f'{len(ids)} icons -> {dest}')


def skill_ids() -> list[str]:
    """Every skill in the built content (npm run content first), in table order."""
    content = json.loads((HERE.parent.parent / 'public' / 'content' / 'common.json').read_text(encoding='utf-8'))
    return list(content['skills'])


def main() -> None:
    global CELLS
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--ids', help='comma list (default: every skill without an icon yet)')
    ap.add_argument('--seed', type=int, default=101)
    ap.add_argument('--sheet', action='store_true', help='only build the contact sheet')
    ap.add_argument('--manifest', action='store_true', help='only rewrite src/ui/skill-icons.ts from what exists')
    ap.add_argument('--prompts', action='store_true', help='write every prompt to prompts/skill-icons.txt for review')
    ap.add_argument('--force', action='store_true', help='redo icons that already exist')
    ap.add_argument('--cells', type=int, default=CELLS, help=f'art cells across the icon (default {CELLS})')
    ap.add_argument('--reuse', action='store_true', help='snap an existing draft again (no new generation)')
    ap.add_argument('--subject', help='use this description instead of the table one (a review draft)')
    ap.add_argument('--preview', action='store_true', help='write to out/comfyui/skillicons/preview, touch neither the game nor the list')
    a = ap.parse_args()
    CELLS = a.cells
    if a.subject:
        for s in (a.ids or '').split(','):
            if s:
                SUBJECT_OVERRIDE[s] = a.subject
    if a.prompts:  # the whole batch's prompts in one reviewable file (tela-workflow.md step 1)
        ids0 = skill_ids()
        body = '\n\n'.join(f'### {s}\n{prompt_for(s)}' for s in ids0 if s in SUBJECTS)
        dest = HERE / 'prompts' / 'skill-icons.txt'
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(body.rstrip() + '\n', encoding='utf-8')
        print(f'{len(ids0)} prompts -> {dest}')
        return
    if a.sheet:
        sheet()
        return
    if a.manifest:
        manifest()
        return
    ids = skill_ids()
    missing = [s for s in ids if s not in SUBJECTS]
    if missing:
        sys.exit('no icon subject for: ' + ', '.join(missing))
    extra = [s for s in SUBJECTS if s not in ids]
    if extra:
        print('warning: subject for a skill that is not in the table: ' + ', '.join(extra), flush=True)
    todo = ids if a.ids is None else [s for s in a.ids.split(',') if s]
    todo = [s for s in todo if a.preview or a.force or not (DST / f'{s}.png').exists()]
    if not todo:
        print('every icon is already there (--force to redo)')
        return
    cg.tela_wait_ready()
    print(f'{len(todo)} skill icons, one at a time (the service runs one job at a time)', flush=True)
    failed: list[str] = []
    for i, sid in enumerate(todo, 1):
        print(f'[{i}/{len(todo)}] {sid}', flush=True)
        try:
            make_one(sid, a.seed, a.preview, a.reuse)
        except SystemExit as e:  # cg exits on a refused request: keep going, report at the end
            print(f'  failed: {e}', flush=True)
            failed.append(sid)
    if failed:
        sys.exit(f'{len(failed)} failed: ' + ', '.join(failed))
    if a.preview:
        return  # a preview never changes the game's icons nor the list
    manifest()
    sheet()


if __name__ == '__main__':
    main()
