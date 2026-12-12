/* Every skill's own effect (GDD §5.5 技能特效, 2026-12-12): the skills table names a composition, two colours and a
   signature mark for each skill, so no two skills look alike — the rendering lives in skillfx.ts (MOTIF / SCENE_FX).
   Kept as plain data (no Phaser import) so tests can check the whole table.
   A skill that hits every enemy (`target: all`) also names a big-scene layer `s`: the sky, the ground or the weather
   changes across the whole field, not just round the monsters. Single- and two-target skills never have one. */
export interface SkillFxSpec {
  /** the composition, one of MOTIFS (skillfx.ts draws it) */
  m: Motif;
  /** main colour */
  a: number;
  /** accent colour */
  b: number;
  /** the signature mark that floats up when it lands (only this skill has it) */
  g?: string;
  /** strength 1–4: how many marks, how big, how hard it shakes (the skill's own level adds a little more) */
  n?: number;
  /** the big-scene layer of a skill that hits (or blesses) everyone */
  s?: Scene;
}

/** the compositions skillfx.ts can draw */
export const MOTIFS = [
  'cut', 'flurry', 'crosscut', 'slashdown', 'pierce', 'charge', 'clawmark',
  'orb', 'shot', 'serpent', 'rain', 'meteor', 'rock', 'spikes', 'quake',
  'bolt', 'chain', 'beam', 'pillar', 'sparkle',
  'wave', 'jet', 'bubble', 'tornado', 'swirl', 'leaf', 'bloom', 'mist',
  'vines', 'grass', 'thorn', 'trap', 'void', 'curse', 'drain',
  'ward', 'shell', 'wall', 'plates', 'heart', 'feather',
  'aura', 'song', 'roar', 'haste', 'rainbow', 'sleep', 'dizzy', 'encircle', 'concert',
] as const;
export type Motif = (typeof MOTIFS)[number];

/** the big-scene layers a whole-field skill can call up */
export const SCENES = [
  'sky_fire', 'sky_water', 'sky_wind', 'sky_earth', 'sky_thunder', 'sky_light',
  'sky_dark', 'sky_bloom', 'sky_song', 'sky_frost', 'sky_chaos', 'sky_shadow',
] as const;
export type Scene = (typeof SCENES)[number];

/** one line per skill: composition, two colours, signature mark, strength, big scene (`s` only when it hits everyone) */
export const SKILL_FX: Record<string, SkillFxSpec> = {
  // ---- the first skills a child gets ----
  strike: { m: 'cut', a: 0xfff1a8, b: 0xffffff, n: 1 },
  fireball: { m: 'orb', a: 0xff6a2b, b: 0xffe08a, n: 2 },
  stone_wall: { m: 'ward', a: 0xc08a45, b: 0xffe1a8, g: '✦', n: 2 },
  spark: { m: 'bolt', a: 0xffd42e, b: 0xffffff, n: 1 },
  splash: { m: 'jet', a: 0x3aa7ff, b: 0xbfe6ff, n: 2, s: 'sky_water' },
  wind_gust: { m: 'swirl', a: 0x5fe0a8, b: 0xffffff, n: 2, s: 'sky_wind' },
  vine_bind: { m: 'vines', a: 0x2fa35e, b: 0x7bd389, n: 1 },
  light_beam: { m: 'beam', a: 0xffc93a, b: 0xfff6c8, n: 2 },
  leaf_blade: { m: 'leaf', a: 0x5fe0a8, b: 0xffffff, n: 1 },
  seed_shot: { m: 'shot', a: 0xc08a45, b: 0x6b4421, n: 1 },
  bloom_burst: { m: 'bloom', a: 0xff9cc8, b: 0xffc4dd, n: 2, s: 'sky_bloom' },
  ember: { m: 'orb', a: 0xff8a3d, b: 0xffe08a, n: 1 },
  bubble: { m: 'bubble', a: 0x5fd4ff, b: 0xffffff, n: 2, s: 'sky_water' },
  mist_veil: { m: 'mist', a: 0xdde6f0, b: 0xffffff, n: 1 },
  grandma_cake: { m: 'aura', a: 0xffb0d0, b: 0x7bd389, g: '+', n: 2 },
  brick_wall: { m: 'wall', a: 0xc9603f, b: 0xffe1a8, n: 2 },
  flame_dash: { m: 'charge', a: 0xff6a2b, b: 0xffd75e, n: 2 },
  tide_wave: { m: 'wave', a: 0x3aa7ff, b: 0xbfe6ff, n: 2, s: 'sky_water' },
  gale_storm: { m: 'swirl', a: 0x5fe0a8, b: 0x2fa35e, n: 3, s: 'sky_wind' },
  golden_egg: { m: 'aura', a: 0xffd75e, b: 0xfff6c8, g: '✦', n: 1 },
  shadow_bite: { m: 'void', a: 0x6a4bd6, b: 0x2a1a4a, n: 1 },
  night_howl: { m: 'curse', a: 0x9fa8ff, b: 0x4a55c8, n: 2, s: 'sky_shadow' },
  thunder_storm: { m: 'bolt', a: 0xffd42e, b: 0xffffff, n: 3, s: 'sky_thunder' },

  // ---- warrior: sword ----
  w_sword1: { m: 'cut', a: 0x9fe3ff, b: 0xffffff, n: 2 },
  w_sword2: { m: 'swirl', a: 0x9fe3ff, b: 0xffffff, n: 2 },
  w_sword3: { m: 'slashdown', a: 0xffd75e, b: 0xffffff, n: 3 },
  w_sword4: { m: 'rain', a: 0x9fe3ff, b: 0xffffff, n: 3 },
  // ---- warrior: blade ----
  w_blade1: { m: 'flurry', a: 0x9fe3ff, b: 0xffffff, n: 2 },
  w_blade2: { m: 'flurry', a: 0xc9a0ff, b: 0xffffff, n: 3 },
  w_blade3: { m: 'rain', a: 0xc9d2e0, b: 0x9fe3ff, n: 4 },
  w_blade4: { m: 'swirl', a: 0x9fe3ff, b: 0xc9a0ff, n: 3 },
  // ---- warrior: hammer ----
  w_hammer1: { m: 'quake', a: 0xffd75e, b: 0xffffff, n: 2 },
  w_hammer2: { m: 'quake', a: 0xffd75e, b: 0xffe08a, n: 3 },
  w_hammer3: { m: 'rock', a: 0xb08a5a, b: 0xffd75e, n: 3 },
  w_hammer4: { m: 'rock', a: 0xb08a5a, b: 0xffb02e, n: 4 },
  // ---- warrior: bow ----
  w_bow1: { m: 'shot', a: 0xffd75e, b: 0xffffff, n: 2 },
  w_bow2: { m: 'rain', a: 0xffd75e, b: 0xd8ffb0, n: 3 },
  w_bow3: { m: 'pierce', a: 0xffd75e, b: 0xffffff, n: 3 },
  w_bow4: { m: 'meteor', a: 0xff8a3d, b: 0xffd75e, n: 3 },

  // ---- mage: fire ----
  m_fire1: { m: 'orb', a: 0xff6a2b, b: 0xffd75e, n: 3 },
  m_fire2: { m: 'encircle', a: 0xff6a2b, b: 0xffd75e, n: 2, s: 'sky_fire' },
  m_fire3: { m: 'serpent', a: 0xff6a2b, b: 0xffe08a, n: 3 },
  m_fire4: { m: 'meteor', a: 0xff6a2b, b: 0xffd75e, n: 4, s: 'sky_fire' },
  // ---- mage: water ----
  m_water1: { m: 'orb', a: 0x3aa7ff, b: 0xbfe6ff, n: 2 },
  m_water2: { m: 'jet', a: 0x3aa7ff, b: 0xffffff, n: 3, s: 'sky_water' },
  m_water3: { m: 'jet', a: 0x2f8fff, b: 0xbfe6ff, n: 4 },
  m_water4: { m: 'wave', a: 0x2f8fff, b: 0xbfe6ff, n: 4, s: 'sky_water' },
  // ---- mage: wind ----
  m_wind1: { m: 'leaf', a: 0x5fe0a8, b: 0xffffff, n: 2 },
  m_wind2: { m: 'swirl', a: 0x5fe0a8, b: 0xd8ffe8, n: 3, s: 'sky_wind' },
  m_wind3: { m: 'crosscut', a: 0x5fe0a8, b: 0xffffff, n: 3 },
  m_wind4: { m: 'tornado', a: 0x5fe0a8, b: 0x2fa35e, n: 4, s: 'sky_wind' },
  // ---- mage: earth ----
  m_earth1: { m: 'rock', a: 0xc08a45, b: 0x9a7448, n: 2 },
  m_earth2: { m: 'spikes', a: 0xc08a45, b: 0xffe1a8, n: 3, s: 'sky_earth' },
  m_earth3: { m: 'rock', a: 0x9a7448, b: 0xc08a45, n: 4 },
  m_earth4: { m: 'quake', a: 0xc08a45, b: 0xffb02e, n: 4, s: 'sky_earth' },
  // ---- mage: thunder ----
  m_thunder1: { m: 'bolt', a: 0xffd42e, b: 0xffffff, n: 2 },
  m_thunder2: { m: 'chain', a: 0xffd42e, b: 0xffffff, n: 3, s: 'sky_thunder' },
  m_thunder3: { m: 'bolt', a: 0xffe45a, b: 0xffffff, n: 4 },
  m_thunder4: { m: 'bolt', a: 0xffd42e, b: 0x9fe3ff, n: 4, s: 'sky_thunder' },

  // ---- pet element spells (tier 2–3) ----
  p_fire2: { m: 'encircle', a: 0xff8a3d, b: 0xffd75e, n: 1, s: 'sky_fire' },
  p_fire3: { m: 'meteor', a: 0xff6a2b, b: 0xffe08a, n: 3, s: 'sky_fire' },
  p_water2: { m: 'bubble', a: 0x5fd4ff, b: 0xbfe6ff, n: 2, s: 'sky_water' },
  p_water3: { m: 'swirl', a: 0x2f8fff, b: 0xbfe6ff, n: 3, s: 'sky_water' },
  p_wind2: { m: 'swirl', a: 0x5fe0a8, b: 0xffffff, n: 1, s: 'sky_wind' },
  p_wind3: { m: 'tornado', a: 0x2fa35e, b: 0xd8ffe8, n: 3, s: 'sky_wind' },
  p_earth2: { m: 'rain', a: 0xb08a5a, b: 0x9a7448, n: 2, s: 'sky_earth' },
  p_earth3: { m: 'quake', a: 0xc08a45, b: 0xffb02e, n: 3, s: 'sky_earth' },
  p_thunder2: { m: 'chain', a: 0x5fd4ff, b: 0xffd42e, n: 2, s: 'sky_thunder' },
  p_thunder3: { m: 'bolt', a: 0xffd42e, b: 0xffffff, n: 4, s: 'sky_thunder' },
  p_light2: { m: 'rain', a: 0xffc93a, b: 0xfff6c8, n: 2, s: 'sky_light' },
  p_light3: { m: 'pillar', a: 0xffd75e, b: 0xffffff, n: 4, s: 'sky_light' },
  p_dark2: { m: 'void', a: 0x9b6bff, b: 0x2a1a4a, n: 2, s: 'sky_dark' },
  p_dark3: { m: 'void', a: 0x6a4bd6, b: 0x1a0f2e, n: 4, s: 'sky_dark' },

  // ---- story bosses ----
  horn_charge: { m: 'charge', a: 0xc08a45, b: 0xffe1a8, n: 3 },
  grand_concert: { m: 'concert', a: 0xffd75e, b: 0xffc93a, n: 2, s: 'sky_song' },
  jar_trap: { m: 'trap', a: 0xc9603f, b: 0x8a5a2b, n: 2 },
  white_feather: { m: 'feather', a: 0xffffff, b: 0xffd75e, n: 2, s: 'sky_light' },
  moonlight: { m: 'aura', a: 0x9fa8ff, b: 0xfff6c8, n: 3, s: 'sky_light' },
  conscience_chirp: { m: 'song', a: 0x5fe0a8, b: 0xfff6c8, g: '♪', n: 2, s: 'sky_song' },
  courage_roar: { m: 'roar', a: 0xff8a3d, b: 0xffd75e, n: 3, s: 'sky_song' },

  // ---- pet styles: physical ----
  pet_combo_1: { m: 'clawmark', a: 0xff8a7a, b: 0xffffff, n: 1 },
  pet_combo_2: { m: 'clawmark', a: 0xff8a7a, b: 0xffd75e, n: 2 },
  pet_combo_3: { m: 'flurry', a: 0xff8a7a, b: 0xffd75e, n: 4 },
  pet_crit_1: { m: 'crosscut', a: 0xffd75e, b: 0xffffff, g: '!', n: 1 },
  pet_crit_2: { m: 'crosscut', a: 0xffd75e, b: 0xff8a3d, g: '!!', n: 2 },
  pet_crit_3: { m: 'crosscut', a: 0xffd75e, b: 0xffffff, g: '!!!', n: 3 },
  pet_pierce_1: { m: 'pierce', a: 0x9fe3ff, b: 0xffffff, n: 1 },
  pet_pierce_2: { m: 'pierce', a: 0x9fe3ff, b: 0xc9d2e0, n: 2 },
  pet_pierce_3: { m: 'pierce', a: 0x9fe3ff, b: 0xffd75e, n: 3 },
  pet_chase_1: { m: 'flurry', a: 0xc9a0ff, b: 0x2a1a4a, n: 1 },
  pet_chase_2: { m: 'flurry', a: 0xc9a0ff, b: 0x6a4bd6, n: 2 },
  pet_chase_3: { m: 'void', a: 0x6a4bd6, b: 0xc9a0ff, n: 3 },
  pet_blood_1: { m: 'drain', a: 0xff3d5a, b: 0xb0123a, n: 1 },
  pet_blood_2: { m: 'drain', a: 0xff3d5a, b: 0x7a0a24, n: 2 },
  pet_blood_3: { m: 'drain', a: 0xff3d5a, b: 0xff8a9a, n: 3 },
  // ---- pet styles: defence ----
  pet_tank_1: { m: 'shell', a: 0xc08a45, b: 0xffe1a8, n: 1 },
  pet_tank_2: { m: 'shell', a: 0xc08a45, b: 0x9fe3ff, n: 2, s: 'sky_earth' },
  pet_tank_3: { m: 'shell', a: 0xb08a5a, b: 0xffd75e, n: 3 },
  pet_thorns_1: { m: 'thorn', a: 0x6fcf5a, b: 0x3f8f3a, n: 1 },
  pet_thorns_2: { m: 'thorn', a: 0x6fcf5a, b: 0xffffff, n: 2, s: 'sky_bloom' },
  pet_thorns_3: { m: 'thorn', a: 0x8a5a2b, b: 0xffd75e, n: 3 },
  pet_guard_1: { m: 'ward', a: 0xffd75e, b: 0xfff6c8, n: 1 },
  pet_guard_2: { m: 'ward', a: 0xffd75e, b: 0xffffff, n: 2, s: 'sky_light' },
  pet_guard_3: { m: 'pillar', a: 0xffd75e, b: 0xffffff, n: 3 },
  pet_bulwark_1: { m: 'heart', a: 0xff3d5a, b: 0xff8a9a, n: 1 },
  pet_bulwark_2: { m: 'heart', a: 0xff3d5a, b: 0xffd75e, n: 2, s: 'sky_bloom' },
  pet_bulwark_3: { m: 'wall', a: 0xc93a4a, b: 0xffd75e, n: 3 },
  // ---- pet styles: healing ----
  pet_regen_1: { m: 'grass', a: 0x5fd4ff, b: 0xffffff, g: '+', n: 1 },
  pet_regen_2: { m: 'grass', a: 0x6fcf5a, b: 0xd8ffe8, g: '+', n: 2, s: 'sky_bloom' },
  pet_regen_3: { m: 'grass', a: 0x2fa35e, b: 0xfff6c8, g: '+', n: 3 },
  pet_heal_1: { m: 'aura', a: 0x6fcf5a, b: 0xb7f0a0, g: '+', n: 1 },
  pet_heal_2: { m: 'aura', a: 0x6fcf5a, b: 0xffffff, g: '+', n: 2, s: 'sky_bloom' },
  pet_heal_3: { m: 'rainbow', a: 0x6fcf5a, b: 0xfff6c8, g: '+', n: 3 },
  pet_shield_1: { m: 'feather', a: 0x7cc4ff, b: 0xffffff, n: 1 },
  pet_shield_2: { m: 'feather', a: 0xcfe8ff, b: 0x7cc4ff, n: 2, s: 'sky_light' },
  pet_shield_3: { m: 'ward', a: 0x4a55c8, b: 0x9fa8ff, n: 3 },
  // ---- pet styles: buffs ----
  pet_warcry_1: { m: 'roar', a: 0xffd75e, b: 0xff8a3d, g: '↑', n: 1 },
  pet_warcry_2: { m: 'roar', a: 0xffd75e, b: 0xffb02e, g: '↑', n: 2, s: 'sky_song' },
  pet_warcry_3: { m: 'roar', a: 0xffd75e, b: 0xff8a3d, g: '★', n: 3 },
  pet_haste_1: { m: 'haste', a: 0x5fe0a8, b: 0xffffff, n: 1 },
  pet_haste_2: { m: 'haste', a: 0x5fe0a8, b: 0xd8ffe8, n: 2, s: 'sky_wind' },
  pet_haste_3: { m: 'haste', a: 0x5fe0a8, b: 0xffd75e, n: 3 },
  pet_defup_1: { m: 'plates', a: 0x9fe3ff, b: 0xffffff, n: 1 },
  pet_defup_2: { m: 'plates', a: 0x9fe3ff, b: 0xc9d2e0, n: 2, s: 'sky_earth' },
  pet_defup_3: { m: 'wall', a: 0xc08a45, b: 0xffd75e, n: 3 },
  pet_resup_1: { m: 'rainbow', a: 0x9fa8ff, b: 0xfff6c8, n: 1 },
  pet_resup_2: { m: 'rainbow', a: 0x9fa8ff, b: 0xffffff, n: 2, s: 'sky_chaos' },
  pet_resup_3: { m: 'rainbow', a: 0xffffff, b: 0xffd75e, n: 3 },

  // ---- support: sleep ----
  sleep1: { m: 'sleep', a: 0x9fa8ff, b: 0x4a55c8, g: 'Z', n: 1 },
  sleep2: { m: 'sleep', a: 0x9fa8ff, b: 0x6a74d6, g: 'Z', n: 2, s: 'sky_frost' },
  sleep3: { m: 'song', a: 0x9fa8ff, b: 0xfff6c8, g: 'Z', n: 3 },
  sleep4: { m: 'sleep', a: 0x6a74d6, b: 0x2a2a6a, g: 'Z', n: 4, s: 'sky_shadow' },
  // ---- support: confuse ----
  confuse1: { m: 'dizzy', a: 0xc06bff, b: 0xffffff, g: '?', n: 1 },
  confuse2: { m: 'dizzy', a: 0xc06bff, b: 0xff9cc8, g: '?', n: 2, s: 'sky_chaos' },
  confuse3: { m: 'curse', a: 0xc06bff, b: 0x9b6bff, g: '?', n: 3 },
  confuse4: { m: 'dizzy', a: 0xff6a2b, b: 0x5fe0a8, g: '?!', n: 4, s: 'sky_chaos' },
  // ---- support: attack up ----
  atk_buff1: { m: 'roar', a: 0xff5a3a, b: 0xffd75e, g: '↑', n: 1 },
  atk_buff2: { m: 'roar', a: 0xff5a3a, b: 0xff8a3d, g: '↑', n: 2, s: 'sky_song' },
  atk_buff3: { m: 'roar', a: 0xff8a3d, b: 0xffffff, g: '↑↑', n: 3 },
  atk_buff4: { m: 'roar', a: 0xffd75e, b: 0xff5a3a, g: '★', n: 4, s: 'sky_song' },
  // ---- support: speed up ----
  spd_buff1: { m: 'haste', a: 0x5fe0a8, b: 0xd8ffe8, n: 1 },
  spd_buff2: { m: 'haste', a: 0x5fe0a8, b: 0xffffff, n: 3, s: 'sky_wind' },
  spd_buff3: { m: 'haste', a: 0x2fa35e, b: 0xd8ffe8, n: 2 },
  spd_buff4: { m: 'haste', a: 0xffd75e, b: 0x5fe0a8, n: 4, s: 'sky_wind' },
  // ---- support: defence up ----
  def_buff1: { m: 'ward', a: 0x9fe3ff, b: 0xffffff, n: 1 },
  def_buff2: { m: 'plates', a: 0x9fe3ff, b: 0xffffff, n: 2, s: 'sky_earth' },
  def_buff3: { m: 'wall', a: 0xc08a45, b: 0x9fe3ff, n: 3 },
  def_buff4: { m: 'shell', a: 0xc08a45, b: 0xffd75e, n: 4, s: 'sky_earth' },
  // ---- support: resistance up ----
  res_buff1: { m: 'rainbow', a: 0xff9cc8, b: 0xfff6c8, n: 1 },
  res_buff2: { m: 'rainbow', a: 0x5fd4ff, b: 0xffffff, n: 2, s: 'sky_chaos' },
  res_buff3: { m: 'rainbow', a: 0xffffff, b: 0x9fa8ff, n: 3 },
  res_buff4: { m: 'rainbow', a: 0xff6a2b, b: 0x5fe0a8, n: 4, s: 'sky_chaos' },

  // ---- starter pet skills ----
  p_water1: { m: 'orb', a: 0x5fd4ff, b: 0xffffff, n: 1 },
  p_light1: { m: 'sparkle', a: 0xffd75e, b: 0xffffff, n: 1 },
};
