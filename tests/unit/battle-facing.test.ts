/* Battle facing (2026-12-13): enemies stand on the right and are mirrored unless their picture already looks left
   (ui/actor.ts actorBody, ui/pixel.ts facesLeft), so a wrong "looks left" flag makes a monster turn its back on the
   hero. Every enemy picture was checked as it shows in battle; these are the flags that were wrong and were fixed.
   A character with animation frames is drawn from its frames, so the frames' flag (chars-anim.ts) is the one that
   counts, for 地宫 monsters too (pixel.ts adoptDmonArt). */
import { describe, it, expect } from 'vitest';
import { CHARS_HD } from '../../src/ui/chars-hd';
import { CHARS_ANIM } from '../../src/ui/chars-anim';
import { DMON_HD } from '../../src/ui/dmon-hd';

/** whether the picture a battle draws for `id` looks left: its frames' flag, else its 地宫 or HD picture's */
const drawnLeft = (id: string) => CHARS_ANIM[id]?.left ?? (id in DMON_HD ? DMON_HD[id] : !!CHARS_HD[id]?.[2]);

// frames drawn striking left (the image model turned them round from the still)
const ANIM_LEFT = ['bean_sprout', 'ink_blot', 'big_sun', 'candy_coach', 'dust_devil', 'cinder_sprite', 'gold_crow', 'heat_mirage',
  'jackal_chief', 'jackal_thief', 'kalidah', 'marsh_crane', 'pond_frog', 'rain_cloud', 'sand_scorpion', 'sea_crab',
  'show_marionette', 'tornado_imp', 'west_witch', 'dm_thunder_spider', 'dm_wind_moth', 'dm_light_shroom',
  'dm_thunder_bearcub', 'dm_light_scarecrow', 'dm_water_penguin', 'dm_earth_penguin', 'dm_light_mole', 'dm_thunder_mole',
  'dm_dark_scorpion', 'dm_thunder_raccoon', 'dm_light_squirrel', 'dm_fire_drake', 'dm_dark_kiwi', 'dm_water_golem',
  'dm_light_scorpion'];
// frames drawn striking right although the still was flagged left
// 大灰狼's evolutions were redrawn upright with tela 2026-12-16; their pictures and attacks now face right
const ANIM_RIGHT = ['dm_light_ghostcat', 'dm_dark_book', 'dm_earth_dino', 'dm_fire_octopus', 'dm_water_wolfpup',
  'faded_wolf_2', 'faded_wolf_3'];
// 地宫 stills the head-position guess (export_dmon.py) got the wrong way round (a sample of the 55 in its FLIP)
const DMON_LEFT = ['dm_fire_fox', 'dm_earth_turtle', 'dm_light_parrot', 'dm_water_seal', 'dm_water_armor', 'dm_fire_kiwi',
  'dm_earth_kiwi', 'dm_light_kiwi'];
const DMON_RIGHT = ['dm_wind_snail', 'dm_dark_seal'];
// evolved pet forms drawn looking left
const PETS_LEFT = ['dizzy_sheep_2', 'huff_pup_3', 'cloud_lamb_2', 'cloud_lamb_3', 'giant_hound_3',
  'brass_horn_2', 'brass_horn_3', 'angry_camel_3', 'marsh_crane_2'];

describe('battle facing (every enemy picture checked 2026-12-13)', () => {
  it('animations that strike left are flagged left', () => {
    for (const id of ANIM_LEFT) expect(drawnLeft(id), id).toBe(true);
  });
  it('animations that strike right are not flagged left', () => {
    for (const id of ANIM_RIGHT) expect(drawnLeft(id), id).toBe(false);
  });
  it('dungeon stills follow the way they were checked to look', () => {
    for (const id of DMON_RIGHT) expect(drawnLeft(id), id).toBe(false);
    for (const id of DMON_LEFT) expect(drawnLeft(id), id).toBe(true);
  });
  it('evolved pet forms that look left are flagged left', () => {
    for (const id of PETS_LEFT) expect(drawnLeft(id), id).toBe(true);
  });
});
