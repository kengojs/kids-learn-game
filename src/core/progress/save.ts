/* The save file: one versioned JSON object. Migrations upgrade old saves step by step, so a save written
   by any earlier build still loads. The rule layer mutates `S()` directly; callers persist with commit(). */
import type { BattleDef, EquipSlot, HeroClass, Quality, Stats } from '../data/types';
import type { DungeonMode, DungeonRun, DungeonSave } from './dungeon';
import type { PkFighter, PkRecord } from '../battle/pk';
import type { PvpRecord } from '../battle/pvp';
import { cfg, contentLoaded, G } from '../data/content';
import { newPlayerId } from './names';
import { addDirLine, reissueV3, isRateAttr, rateFloor, reissueLegacy, reissueLegend } from '../forge/forge';

export const SAVE_VERSION = 18;

/** 迷雾森林 (misty_forest) was retired in save version 3; its gear moved to three_pigs, so owned pieces stay valid */
const RETIRED_REGION = 'misty_forest', RETIRED_COMMISSIONS = ['c_shroom', 'c_bat', 'c_turtle'];

export interface ReviewState { node: number; lastPassDay: number; dueDay: number }
import type { StoredCard } from '../learn/fsrs';
export interface ItemState {
  /** passed by a one-question check because it sits below the child's start band (not counted for the rank) */
  assumed?: boolean;
  /** below the start band, missed in a check: learn it properly (no more checks) */
  relearn?: boolean;
  stage: number; stageCorrect: number; ladderDone: boolean; firstDay: number; lastSeen: number;
  review: ReviewState | null; mastered: boolean; masteredDay: number | null; rusty: boolean;
  today: { day: number; correct: number; wrong: number; nodeDone: boolean; retry: boolean };
  fsrs: StoredCard | null; seen: number; right: number;
}
/** one extra attribute line of a piece: an affix (词条, fixed) or a reroll line (洗练, `locked` keeps it on a wash) */
export interface EquipAffix { attr: string; value: number; locked?: boolean; tier?: number; prefix?: string; suffix?: string }
/** equipment 3.0 (design/skills-equipment-v3.md §3): base stats × colour × enhance, then `affixes` (set when it drops,
    never change) and `rerolls` (the 洗练 layer). The random base roll, shape, 极品 and 物理 / 魔法 side are gone
    (save migration 13). */
export interface EquipInstance { uid: string; base: string; quality: Quality; enhance: number; affixes: EquipAffix[];
  /** the 洗练 layer (forge.ts reroll); missing = none (older saves before migration 13, white pieces) */
  rerolls?: EquipAffix[];
  favorite?: boolean;
  pendingRoll?: EquipAffix[];
  /** 方向线 (§5): the line's id (common.dirLines) and its fixed rows; green and better ordinary pieces (migration 14) */
  dir?: { id: string; rows: EquipAffix[] };
  /** 套装词条 (§6): the set's id (common.setAffixes) and the row it adds; some green and better pieces (step 5) */
  set?: { id: string; row: EquipAffix };
  /** 装备等级 of a dropped piece (monster level ± 2, §4); missing = its base's level (forge.ts pieceLevel) */
  level?: number;
  /** bought in a shop: the standard piece (never rolled) */
  shop?: boolean; sockets?: (string | null)[] }
/** apt = this pet's own aptitude (pets.ts): stats = share of the species' starting stats (cfg.petStatRoll), rate = growth rate
   (cfg.petGrowthRoll; old saves have one multiplier per stat in `growth` instead); story pets have none (full). name = its own name */
export interface PetInstance { uid: string; base: string; level: number; exp: number; apt?: { stats: Record<string, number>; rate?: number; growth?: Record<string, number> }; name?: string; /** HP/MP left after the last battle; missing = full */ vit?: { hp: number; mp: number };
  /** attribute points spent, by stat (cfg.pointStats); missing = none */ alloc?: Record<string, number> }
export interface RegionState { chapter: number; quests: Record<string, 'active' | 'ready' | 'done'>; questProgress: Record<string, number>; bond: Record<string, number>; cleared: boolean; flags: Record<string, boolean>; wins: Record<string, number>;
  /** the story's own variables (Ink VARs: what the child chose), carried from one chapter to the next */
  vars?: Record<string, string | number | boolean> }

export interface SaveData {
  version: number;
  savedAt: number;
  /** the hero: name and look (changeable later for gold, GDD §5.0); playerId = who this player is, for online play later */
  /** colors: the hero's [hair, clothes, cape] swatch slots (common.heroColors; 0 = the picture's own colour) */
  profile: { heroName: string; avatar: string; createdAt: number; playerId: string; colors?: number[];
    /** 头像 (2026-12-12): the chosen portrait (config faces id); missing = the hero's pixel head */
    face?: string } | null;
  adventure: { level: number; exp: number; rebirth: number; awakened: boolean; bonus: Stats; bestLevel: number;
    /** hero HP/MP left after the last battle (null = full); pool = 回春葫芦 points stored for refills */
    vit: { hp: number; mp: number } | null; pool: number;
    /** attribute points spent, by stat; kept = extra points carried over from rebirths (30% of each life's) */
    alloc: Record<string, number>; kept: number };
  currencies: { gold: number; points: number };
  knowledge: Record<string, ItemState>;
  /** where learning starts: the grade picked, the band the placement test found, today's checks of easier items */
  learn: { grade: string; band: string; placed: boolean; checkDay: number; checks: number;
    /** question types answered right at least once (学识喷泉, GDD §4); absent in older saves (seeded from stats.events) */
    types?: string[] };
  rank: number;
  inventory: { items: Record<string, number>; equipment: EquipInstance[]; equipped: Partial<Record<EquipSlot, string>> };
  /** cls: the class picked at cfg.classLevel ('' = not yet; GDD §5 职业);
   *  schools: the schools the hero chose to learn, one each at level 10 / 15 / 25 (2026-12-12; there are no classes any
   *  more, `cls` is kept empty for old saves) */
  skills: { owned: Record<string, number>; loadout: string[]; slots: number; cls: HeroClass; schools?: string[] };
  pets: PetInstance[];
  activePet: string | null;
  regions: Record<string, RegionState>;
  currentRegion: string;
  daily: { day: number; commissions: { id: string; target: string; n: number; done: number; claimed: boolean }[] };
  /** daily sign-in (GDD §9): the last day signed in, sign-ins in all, and this month's calendar — the month (year × 12 +
      month index, -1 = none yet), the dates signed, the chests opened (their `need`) and the 补签 used */
  checkin: { lastDay: number; count: number; month: number; days: number[]; chests: number[]; makeups: number };
  subscription: { status: 'trial' | 'active' | 'expired'; trialEndsAt: number; expiresAt: number | null; plan: string | null };
  stats: { answered: number; correct: number; battlesWon: number; days: number[]; learnMs: number; events: { itemId: string; questionType: string; correct: boolean; ms: number; at: number }[] };
  settings: { muted: boolean; clockOffsetDays: number; storyZh?: boolean; music?: boolean; guides?: string[] }; // guides: the guide ids already shown (ui/guide.ts) // music: background music on (default on) // storyZh: show the Chinese half of bilingual story lines (default on)
  uidSeq: number;
  /** 地宫挑战 record (GDD §5.8; dungeonOf() fills it in for older saves) */
  dungeon?: DungeonSave;
  /** magic chests opened in all (GDD §10.4.1): the next chest gives cfg.chestSlots[chests % length]; missing = 0 */
  chests?: number;
  /** features this save had before books opened them (GDD §2.4, save migration 10; progress/features.ts) */
  features?: string[];
  /** 故事屋 record (GDD §10.17; talesOf() fills it in): endings read per book, titles, the worn title, the story exp buff */
  tales?: TaleSave;
  /** 首领挑战 (GDD §10.1.1): the highest difficulty tier won, by the story's boss battle id (0 = 普通 … 3 = 地狱) */
  bossChallenge?: Record<string, number>;
  /** written only by the server's actions (online-server-spec §2.3); a client PUT never changes it */
  online?: OnlineRecord;
}

/** 故事屋 record (GDD §10.17) */
export interface TaleSave {
  /** per book: ending id → best quiz stars (1–3) and the day it was first read */
  books: Record<string, { endings: Record<string, { stars: number; day: number }>; done?: boolean }>;
  /** titles (称谓) earned by reading every ending of a book, and the worn one (only it counts) */
  titles: string[]; title: string | null;
  /** won battles left with the story exp buff */
  buff: number;
}

/** a battle the server has let start (battle.start); battle.finish must name it */
export interface BattleTicket {
  id: string; kind: 'region' | 'dungeon' | 'pk' | 'boss'; regionId?: string; battleId?: string;
  /** 首领挑战: the difficulty tier */
  tier?: number;
  /** a PK fight (battle/pk.ts): the opponent as the server built it */
  pk?: PkFighter;
  /** the dungeon fight's floor, its run (mode and wins before this fight) and the battle the server rolled */
  floor?: number; mode?: DungeonMode; wins?: number; def?: BattleDef;
  /** every enemy of every wave */
  roster: string[]; recLevel: number; startedAt: number; answersAtStart: number;
}
export interface OnlineRecord {
  ticket?: BattleTicket;
  /** the dungeon run after the last won fight, so the next fight goes on from it */
  run?: DungeonRun;
  /** recent learn.answer calls (time, right or not), for the per-minute limit and egg hatching */
  answers?: { at: number; correct: boolean }[];
  /** answers up to this time have already hatched an egg */
  hatchUsedAt?: number;
  /** PK 挑战榜 record (battle/pk.ts): points, wins / losses, today's fights */
  pk?: PkRecord;
  /** 实时 PK 竞技场 record (battle/pvp.ts, GDD §12.3.5): honor, rating, wins / losses, today's counts */
  pvp?: PvpRecord;
}

/** the hero's character id for art: the one the child chose, or the first character before one is chosen (never the emoji fallback) */
export const heroAvatar = (s: SaveData) => {
  const list = G().common.avatars, a = s.profile?.avatar;
  return a && list.some(x => x.id === a) ? a : list[0]?.id || ''; // a look that is no longer offered shows the first one
};

/** the hero's colour parts, in the order of SaveData.profile.colors */
export const COLOR_PARTS = ['hair', 'clothes', 'cape'] as const;
/** colour slots as stored: one whole number per part, each within its swatch list, missing ones 0 */
export function cleanColors(v: unknown): number[] {
  const list = Array.isArray(v) ? v : [];
  return COLOR_PARTS.map((part, i) => {
    const n = Number(list[i]), max = (G().common.heroColors?.[part]?.length ?? 1) - 1;
    return Number.isInteger(n) && n >= 0 && n <= max ? n : 0;
  });
}
/** the art id of a look with colours: 'avatar_02' plus '#3.0.1' when any part is not its own colour (ui/pixel.ts
    pixelIdFor turns it into a recoloured picture) */
export const lookId = (avatar: string, colors: number[]) => (colors.some(c => c) ? `${avatar}#${colors.join('.')}` : avatar);
/** the hero's art id with the chosen colours (draw with this; heroAvatar is for the look's data, e.g. its voice) */
export const heroLook = (s: SaveData) => lookId(heroAvatar(s), cleanColors(s.profile?.colors));

export function newSave(now = Date.now()): SaveData {
  return {
    version: SAVE_VERSION, savedAt: now, profile: null,
    adventure: { level: 1, exp: 0, rebirth: 0, awakened: false, bonus: {}, bestLevel: 1, vit: null, pool: 0, alloc: {}, kept: 0 },
    currencies: { gold: startGold(), points: 0 },
    knowledge: {}, learn: { grade: '', band: 'p1', placed: false, checkDay: -1, checks: 0 }, rank: 0,
    inventory: { items: {}, equipment: [], equipped: {} },
    skills: { owned: { strike: 1 }, loadout: ['strike'], slots: 3, cls: '' },
    pets: [], activePet: null,
    regions: {}, currentRegion: 'xinxin_meadow',
    daily: { day: -1, commissions: [] },
    checkin: { lastDay: -1, count: 0, month: -1, days: [], chests: [], makeups: 0 },
    subscription: { status: 'trial', trialEndsAt: 0, expiresAt: null, plan: null },
    stats: { answered: 0, correct: 0, battlesWon: 0, days: [], learnMs: 0, events: [] },
    settings: { muted: false, clockOffsetDays: 0 },
    uidSeq: 1,
    dungeon: { cleared: 0, endlessBest: 0, endlessFloor: 0 },
  };
}

/** a new save's gold (cfg.startGold); 50 when no content is loaded (tests of the save shape alone) */
function startGold() { try { return cfg().startGold ?? 50; } catch { return 50; } }

/** migrations[n] turns a version-n save into version n+1 */
const migrations: Record<number, (d: Record<string, unknown>) => void> = {
  0: d => { d.version = 1; }, // pre-release saves had no version field; nothing else changed
  // guard gems are retired (enhance no longer breaks gear): each one in the bag is paid back in gold
  1: d => {
    const inv = d.inventory as { items?: Record<string, number> } | undefined, cur = d.currencies as { gold?: number } | undefined;
    let refund: Record<string, number> = {};
    try { refund = cfg().gemRefund ?? {}; } catch { /* no content loaded (tests of the save shape alone) */ }
    for (const id of Object.keys(inv?.items ?? {})) if (/^gem_\d$/.test(id)) {
      if (cur) cur.gold = (cur.gold ?? 0) + (refund[id] ?? 0) * inv!.items![id];
      delete inv!.items![id];
    }
  },
  // the retired region: its progress and today's commissions from it are dropped; the hero goes back to the first region
  2: d => {
    const regions = d.regions as Record<string, unknown> | undefined;
    if (regions) delete regions[RETIRED_REGION];
    if (d.currentRegion === RETIRED_REGION) d.currentRegion = 'xinxin_meadow';
    const daily = d.daily as { commissions?: { id: string }[] } | undefined;
    if (daily?.commissions) daily.commissions = daily.commissions.filter(c => !RETIRED_COMMISSIONS.includes(c.id));
  },
  // the 2026-11-21 skill redesign: the old hero skills become the class school skill that replaced them (levels kept);
  // skills that are pets' only now leave the hero. Class skills wait in the bag of skills until the class is picked.
  3: d => {
    const sk = d.skills as { owned?: Record<string, number>; loadout?: string[] } | undefined;
    if (!sk?.owned) return;
    for (const [old, to] of Object.entries(SKILL_MAP)) {
      const lv = sk.owned[old];
      if (lv === undefined) continue;
      delete sk.owned[old];
      if (to) sk.owned[to] = Math.max(lv, sk.owned[to] ?? 0);
    }
    sk.loadout = (sk.loadout ?? []).filter(id => !(id in SKILL_MAP));
    if (!sk.loadout.length) sk.loadout = ['strike'];
  },
  // the 2026-11-24 name pass: every hero gets a player id (for online play later); its name is claimed on the next load
  4: d => {
    const p = d.profile as { playerId?: string } | null | undefined;
    if (p && !p.playerId) p.playerId = newPlayerId();
  },
  // 5 → 6 was the equipment 2.0 fresh start (below). 6 → 7, the 2026-11-25 physical / spell split (GDD §5.3): the crit
  // and combo affixes on a staff become the spell versions (the old stats are physical now, and a staff casts spells)
  6: d => {
    const inv = d.inventory as { equipment?: { base: string; affixes?: { attr: string }[] }[] } | undefined;
    let isStaff = (_base: string) => false;
    try { G(); isStaff = base => { const e = G().common.equipment[base]; return !!e && e.slot === 'weapon' && (e.wtype || 'staff') === 'staff'; }; } catch { /* no content loaded */ }
    for (const e of inv?.equipment ?? []) if (isStaff(e.base)) for (const a of e.affixes ?? []) if (a.attr in SPELL_MAP) a.attr = SPELL_MAP[a.attr];
  },
  // 7 → 8, the 2026-12-03 skill pass: 治愈之歌 is no longer a hero skill. It leaves the skills and the loadout, its old
  // skill books leave the bag, and the study points paid come back (learning, each level-up, each book)
  7: d => {
    const sk = d.skills as { owned?: Record<string, number>; loadout?: string[] } | undefined;
    const cur = d.currencies as { points?: number } | undefined;
    const inv = d.inventory as { items?: Record<string, number> } | undefined;
    let back = 0;
    const lv = sk?.owned?.heal_song;
    if (sk?.owned && lv) {
      back += HEAL_SONG_REFUND.learn + HEAL_SONG_REFUND.perLevel * (lv * (lv - 1)) / 2;
      delete sk.owned.heal_song;
    }
    if (sk) { sk.loadout = (sk.loadout ?? []).filter(id => id !== 'heal_song'); if (!sk.loadout.length) sk.loadout = ['strike']; }
    const books = inv?.items?.book_heal_song ?? 0;
    if (inv?.items && books) { back += books * HEAL_SONG_REFUND.learn; delete inv.items.book_heal_song; }
    if (cur && back) cur.points = (cur.points ?? 0) + back;
  },
  // 8 → 9, the 2026-12-03 physical / magic attack split of gear (GDD §7): an owned piece's 攻击 affix becomes 魔法攻击 on
  // a staff, 物理攻击 on the other weapons, and on gloves and accessories follows the piece's set school (mage schools
  // 魔法攻击, warrior schools and pieces with no set 物理攻击) — the same rule the tables now use
  8: d => {
    const inv = d.inventory as { equipment?: { base: string; affixes?: { attr: string; prefix?: string; suffix?: string }[] }[] } | undefined;
    let toAttr = (_base: string) => 'patk';
    try {
      G();
      toAttr = base => {
        const e = G().common.equipment[base];
        if (!e) return 'patk';
        if (e.slot === 'weapon') return (e.wtype || 'staff') === 'staff' ? 'matk' : 'patk';
        const set = Object.values(G().common.sets ?? {}).find(x => x.pieces.includes(base));
        return set && MAGE_SCHOOLS.includes(set.school ?? '') ? 'matk' : 'patk';
      };
    } catch { /* no content loaded (tests of the save shape alone) */ }
    for (const e of inv?.equipment ?? []) for (const a of e.affixes ?? []) if (a.attr === 'atk') {
      a.attr = toAttr(e.base);
      const names = ATK_AFFIX_NAMES[a.attr];
      if (a.prefix !== undefined) a.prefix = names.prefix;
      if (a.suffix !== undefined) a.suffix = names.suffix;
    }
  },
  // 9 → 10, the 2026-12-04 revive pass: 复苏铃 is gone (a fallen pet no longer comes back in a fight; the pet wakes a
  // fallen hero with any 回复药). Bells in the bag are paid back at their shop price
  9: d => {
    const inv = d.inventory as { items?: Record<string, number> } | undefined, cur = d.currencies as { gold?: number } | undefined;
    const n = inv?.items?.revive_bell ?? 0;
    if (inv?.items && 'revive_bell' in inv.items) delete inv.items.revive_bell;
    if (cur && n > 0) cur.gold = (cur.gold ?? 0) + n * REVIVE_BELL_PRICE;
  },
  // 10 → 11, the 2026-12-04 功能按书开放 (GDD §2.4): features now open with the storybooks. Nothing a save already had is
  // taken away: what the old rules had open (伙伴 always; 地宫 and PK at level 5; 锻造 and 镶嵌 at best level 10, after a
  // rebirth or with a region's forge flag) is kept in `features`, and marked as announced so no "新功能" card shows for it
  10: d => {
    if (!d.profile) return; // no hero yet: a new player, the books open everything
    const a = d.adventure as { level?: number; bestLevel?: number; rebirth?: number } | undefined;
    const regions = (d.regions ?? {}) as Record<string, { flags?: Record<string, boolean> }>;
    const lv = a?.level ?? 1, forge = (a?.bestLevel ?? lv) >= LEGACY_OPEN.forge || (a?.rebirth ?? 0) > 0 || Object.values(regions).some(r => r?.flags?.forge);
    const had = ['social', ...(lv >= LEGACY_OPEN.dungeon ? ['dungeon'] : []), ...(lv >= LEGACY_OPEN.pk ? ['pk'] : []), ...(forge ? ['forge', 'socket'] : [])];
    d.features = had;
    const st = (d.settings ??= {}) as { guides?: string[] };
    st.guides = [...new Set([...(st.guides ?? []), ...had.map(f => 'feature:' + f)])];
  },
  // 11 → 12, 2026-12-12: no classes any more; a hero picks one school at level 10, a second at 15 and a third at 25
  // (config schoolSlotLevels, GDD §5.5). A hero without picked schools gets as many as their best level allows from
  // the school skills they learnt (those in the loadout first, then the highest tier), so what they used keeps working;
  // a hero who picked more (a rebirth under the old rule) keeps the first ones that fit
  11: d => {
    const sk = d.skills as { owned?: Record<string, number>; loadout?: string[]; cls?: string; schools?: string[] } | undefined;
    if (!sk) return;
    sk.cls = '';
    const a = d.adventure as { level?: number; bestLevel?: number } | undefined, lv = Math.max(a?.level ?? 1, a?.bestLevel ?? 1);
    const slots = slotLevels().filter(l => lv >= l).length;
    if (sk.schools?.length) { sk.schools = sk.schools.slice(0, slots); return; }
    const ids = [...(sk.loadout ?? []), ...Object.keys(sk.owned ?? {}).filter(id => sk.owned?.[id]).sort((x, y) => schoolTier(y) - schoolTier(x))];
    const picked: string[] = [];
    for (const id of ids) { const sc = schoolOfId(id); if (sc && !picked.includes(sc) && picked.length < slots) picked.push(sc); }
    sk.schools = picked;
  },
  // 12 → 13, 2026-12-14 (design/skills-equipment-v3.md §9): skills 3.0. Each old school skill becomes the same tier of
  // its new school, and the story's 火球术 / 岩石护盾 / 圣光 become 火焰 / 大地 / 破甲 tier 1 (the higher level wins
  // when two meet); 加速 is gone and its study points come back; the school slots are gone, so `schools` is dropped.
  // Learning data is not touched.
  12: d => {
    const sk = d.skills as { owned?: Record<string, number>; loadout?: string[]; schools?: string[] } | undefined;
    if (!sk) return;
    const owned: Record<string, number> = {};
    let refund = 0;
    for (const [id, lv] of Object.entries(sk.owned ?? {})) {
      if (!lv) continue;
      const to = skillV3Id(id);
      if (to === '') { refund += speedRefund(id, lv); continue; }
      owned[to] = Math.max(owned[to] ?? 0, lv);
    }
    sk.owned = owned;
    sk.loadout = [...new Set((sk.loadout ?? []).map(skillV3Id).filter(id => id && owned[id]))];
    if (!sk.loadout.length) sk.loadout = ['strike'];
    delete sk.schools;
    const cur = d.currencies as { points?: number } | undefined;
    if (cur && refund) cur.points = (cur.points ?? 0) + refund;
  },
  // 13 → 14, 2026-12-14 (design/skills-equipment-v3.md §3, §8, §9; user: 原件重生, 碎片换洗练石): equipment 3.0. Every
  // ordinary piece keeps its base, colour, +N, gems and place, and gets new affixes and a reroll layer (forge.ts
  // reissueV3); the random base roll, shape, 极品 and 物理 / 魔法 side go. Synthesis is gone: each shard becomes
  // 洗练石 by its colour (SHARD_STONES, rounded up per colour).
  13: d => {
    const inv = d.inventory as { equipment?: Record<string, unknown>[]; items?: Record<string, number> } | undefined;
    if (!inv) return;
    let content = true;
    try { G(); } catch { content = false; }
    for (const e of inv.equipment ?? []) {
      delete e.roll; delete e.cut; delete e.extra; delete e.lean;
      for (const a of (e.affixes as { elite?: boolean; locked?: boolean }[] | undefined) ?? []) { delete a.elite; delete a.locked; }
      if (content) reissueV3(e as unknown as EquipInstance); else e.rerolls ??= [];
    }
    const items = inv.items ?? {};
    let stones = 0;
    for (const [q, mul] of Object.entries(SHARD_STONES)) { const n = items['shard_' + q] ?? 0; if (n > 0) stones += Math.ceil(n * mul); delete items['shard_' + q]; }
    if (stones) items.reroll_stone = (items.reroll_stone ?? 0) + stones;
  },
  // 14 → 15, 2026-12-14 (design/skills-equipment-v3.md §4, §5, §9): 方向线. Every green or better ordinary piece gets one
  // line, picked by the hero's loadout as it is now (forge.ts addDirLine, seeded by the piece's uid). Without the
  // content (a bare test) no line is added; the game and the server always have it loaded.
  14: d => {
    const inv = d.inventory as { equipment?: EquipInstance[] } | undefined;
    if (!inv) return;
    try { G(); } catch { return; }
    const loadout = (d.skills as { loadout?: string[] } | undefined)?.loadout ?? [];
    for (const e of inv.equipment ?? []) addDirLine(e, loadout);
  },
  // 15 → 16, 2026-12-14 (user): a trigger-rate line (暴击率, 连击率, 全抗, 负面抵抗 …) is at least 3 %. Lines below
  // it — 方向线, 词条 and 洗练 — are raised to it; nothing else changes.
  15: d => {
    const inv = d.inventory as { equipment?: EquipInstance[] } | undefined;
    if (!inv) return;
    try { G(); } catch { return; }
    for (const e of inv.equipment ?? []) for (const a of [...(e.dir?.rows ?? []), ...e.affixes, ...(e.rerolls ?? [])]) if (isRateAttr(a.attr)) a.value = rateFloor(a.value);
  },
  // 16 → 17, 2026-12-14 (user): the old sets are gone — each set piece comes back as an orange plain piece of its slot at
  // its old level (same uid, so it stays worn; +N and gems kept; new 方向线, affixes and rerolls). The 方向线 暴溅, 连溅,
  // 水木土 and 光暗雷 are gone too: a piece with one gets a new line by the loadout (forge.ts reissueLegacy).
  16: d => {
    const inv = d.inventory as { equipment?: EquipInstance[] } | undefined;
    if (!inv) return;
    try { G(); } catch { return; }
    const loadout = (d.skills as { loadout?: string[] } | undefined)?.loadout ?? [];
    for (const e of inv.equipment ?? []) reissueLegacy(e, loadout);
  },
  // 17 → 18, 2026-12-14 (user, equipment 3.0 step 5): the 9 old book legendaries are gone — each becomes the new
  // legendary of its tier (Lv 1–10 → 晨风分光弓, 11–20 → 草环, 21–30 → 回声法杖), same uid and +N; one that now goes on
  // another slot comes off into the bag (forge.ts reissueLegend)
  17: d => {
    const inv = d.inventory as { equipment?: EquipInstance[]; equipped?: Record<string, string | null> } | undefined;
    if (!inv) return;
    try { G(); } catch { return; }
    for (const e of inv.equipment ?? []) reissueLegend(e, inv.equipped ?? {});
  },
};
/** 洗练石 per shard of each colour when synthesis went (save migration 13): the salvage colour multipliers */
export const SHARD_STONES: Record<string, number> = { white: 1, green: 1, blue: 1, purple: 1.5, orange: 2, red: 3 };
/** skills 3.0 (save migration 12): an old school skill id → the new one ('' = 加速, gone); other ids stay */
export function skillV3Id(id: string): string {
  if (id in STORY_V3) return STORY_V3[id];
  const m = /^(w_sword|w_blade|w_hammer|w_bow|m_earth|sleep|confuse|atk_buff|spd_buff|def_buff|res_buff)([1-4])$/.exec(id);
  if (!m) return id;
  const to = SKILL_V3[m[1]];
  return to ? to + m[2] : '';
}
const SKILL_V3: Record<string, string> = {
  w_sword: 'w_heavy', w_hammer: 'w_heavy', w_blade: 'w_combo', w_bow: 'w_sweep', m_earth: 's_earth',
  sleep: 's_sleep', confuse: 's_confuse', atk_buff: 's_earth', def_buff: 's_earth', res_buff: 's_earth', spd_buff: '',
};
/** the three story skills that skills 3.0 replaced with school tier 1 (the story now gives these) */
const STORY_V3: Record<string, string> = { fireball: 'm_fire1', stone_wall: 's_earth1', light_beam: 's_break1' };
/** what a 加速 skill cost: its learnPoints and its level-ups (pointsPerLevel × level), refunded by save migration 12 */
export const SPEED_COST = { learn: [100, 200, 400, 700], perLevel: [80, 100, 120, 150] };
function speedRefund(id: string, lv: number) {
  const t = Number(id.slice(-1)) - 1;
  let n = SPEED_COST.learn[t] ?? 0;
  for (let l = 1; l < lv; l++) n += (SPEED_COST.perLevel[t] ?? 0) * l;
  return n;
}
/** a school skill id → its school (w_sword2 → sword, m_fire1 → fire, atk_buff3 → atk_buff); '' for other skills */
export function schoolOfId(id: string) {
  const m = /^(?:[wm]_)?([a-z_]+?)([1-4])$/.exec(id);
  return m && SCHOOL_IDS.includes(m[1]) ? m[1] : '';
}
/** config schoolSlotLevels when the content is loaded (it always is in the game), else the values it was made with */
function slotLevels(): number[] { try { return cfg().schoolSlotLevels ?? [10, 15, 25]; } catch { return [10, 15, 25]; } }
const schoolTier = (id: string) => (schoolOfId(id) ? Number(id.slice(-1)) : 0);
/** every skill school id (config skillSchools), for save migration 11 which runs before content may be read */
const SCHOOL_IDS = ['sword', 'blade', 'hammer', 'bow', 'fire', 'water', 'wind', 'earth', 'thunder', 'sleep', 'confuse', 'atk_buff', 'spd_buff', 'def_buff', 'res_buff'];
/** the levels that opened features before the books did (save migration 10 keeps what they had opened) */
export const LEGACY_OPEN = { dungeon: 5, pk: 5, forge: 10 };
/** what a 复苏铃 cost in the shops: refunded per bell by save migration 9 */
export const REVIVE_BELL_PRICE = 120;
/** the set schools whose gloves and accessories give 魔法攻击 (save migration 8, tools/content/patch-gear-attack-split.mjs) */
export const MAGE_SCHOOLS = ['fire', 'water', 'wind', 'earth', 'thunder'];
/** the names of the two attack affixes (affixes table), for the 攻击 affixes save migration 8 converts */
const ATK_AFFIX_NAMES: Record<string, { prefix: string; suffix: string }> = { patk: { prefix: '有力的', suffix: '·力量' }, matk: { prefix: '灵动的', suffix: '·魔力' } };
/** what 治愈之歌 cost when it was taught (learnPoints, pointsPerLevel per level-up): refunded by save migration 7 */
export const HEAL_SONG_REFUND = { learn: 260, perLevel: 80 };
/** a staff's physical affix → its spell version (save migration 6) */
export const SPELL_MAP: Record<string, string> = { crit_rate: 'spell_crit_rate', crit_dmg: 'spell_crit_dmg', combo_rate: 'spell_combo_rate', combo_count: 'spell_combo_count' };
/** old hero skill → the class skill that replaced it ('' = gone from the hero) */
export const SKILL_MAP: Record<string, string> = {
  sword_slash: 'w_sword1', blade_flurry: 'w_blade1', hammer_quake: 'w_hammer2', arrow_rain: 'w_bow2',
  spark: 'm_thunder1', splash: 'm_water2', wind_gust: 'm_wind2', leaf_blade: 'm_wind1', break_spell: '', vine_bind: '',
};

/** a save written by a newer build of the game: this build must not read it, and must never write over it */
export class SaveTooNewError extends Error {
  constructor(public version: number) { super(`save version ${version} is newer than this build (${SAVE_VERSION})`); this.name = 'SaveTooNewError'; }
}

export function migrate(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return newSave();
  const d = raw as Record<string, unknown>;
  let v = typeof d.version === 'number' ? d.version : 0;
  if (v > SAVE_VERSION) throw new SaveTooNewError(v);
  // Equipment v2 intentionally starts fresh during development; no old inventory or progress is migrated.
  if (v < 6) return newSave();
  while (v < SAVE_VERSION) {
    const m = migrations[v];
    if (!m) throw new Error('no migration from save version ' + v);
    m(d); v++;
    d.version = v;
  }
  // fill fields added since the save was written, so old saves never miss a key
  const s = deepFill(d, newSave() as unknown as Record<string, unknown>) as unknown as SaveData;
  if (contentLoaded()) dropRetired(s);
  return s;
}

/** a story book retired after the save was written (彩虹谷, 2026-12-17): its region progress, today's commissions from it,
    the boss-challenge record of its boss, an open battle ticket in it and its worn title go; the hero goes back to the
    first region. Its pets, eggs and gear stay (they live in the common tables). Read from the content, not a save
    version, so the server and old clients agree without a version bump. */
export function dropRetired(s: SaveData) {
  const regions = G().regions, ids = new Set(regions.map(r => r.id));
  for (const id of Object.keys(s.regions)) if (!ids.has(id)) delete s.regions[id];
  if (!ids.has(s.currentRegion)) s.currentRegion = regions[0]?.id ?? s.currentRegion;
  // the 故事屋 commission (tales.ts TALE_COMMISSION) is no region's: it always stays
  const comm = new Set(['c_tale', ...regions.flatMap(r => r.commissions.map(c => c.id))]);
  s.daily.commissions = s.daily.commissions.filter(c => comm.has(c.id));
  const battles = new Set(regions.flatMap(r => Object.keys(r.battles)));
  if (s.bossChallenge) for (const id of Object.keys(s.bossChallenge)) if (!battles.has(id)) delete s.bossChallenge[id];
  const t = s.online?.ticket as { regionId?: string } | undefined;
  if (t?.regionId && !ids.has(t.regionId)) delete s.online!.ticket;
  const tales = s.tales;
  if (tales?.title) {
    const known = new Set([...(G().common.tales ?? []).map(b => b.titleReward.id), ...regions.flatMap(r => r.titleReward ? [r.titleReward.id] : [])]);
    if (!known.has(tales.title)) tales.title = null;
  }
}
function deepFill(target: Record<string, unknown>, defaults: Record<string, unknown>) {
  for (const [k, v] of Object.entries(defaults)) {
    if (!(k in target)) target[k] = v;
    else if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k]) && Object.keys(v).length)
      deepFill(target[k] as Record<string, unknown>, v as Record<string, unknown>);
  }
  return target;
}

/* ---- the live save ---- */
let data: SaveData = newSave();
let listener: ((d: SaveData) => void) | null = null;
export const S = () => data;
export function setSave(d: SaveData) { data = d; }
/** put `next`'s contents into the live save object itself, so a `const s = S()` taken earlier sees the new values */
export function replaceSave(next: SaveData) {
  if (next === data) return;
  const live = data as unknown as Record<string, unknown>;
  for (const k of Object.keys(live)) delete live[k];
  Object.assign(live, next);
}
/** called after every change worth keeping; the app wires this to localStorage + the API */
export function onCommit(f: (d: SaveData) => void) { listener = f; }
export function commit() { data.savedAt = Date.now(); listener?.(data); }
export function nextUid(prefix: string) { return `${prefix}_${(data.uidSeq++).toString(36)}`; }

/* ---- time: one "day" is a local calendar day; the debug clock can shift it ---- */
export function dayOf(ms: number) { return Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / 86400000); }
/** while an action runs (core/actions) "now" is the caller's clock (the server's), not this device's */
let fixedClock: { now: number; day: number } | null = null;
export function withClock<T>(clock: { now: number; day: number }, f: () => T): T {
  const old = fixedClock;
  fixedClock = clock;
  try { return f(); } finally { fixedClock = old; }
}
export const nowMs = () => fixedClock ? fixedClock.now : Date.now() + data.settings.clockOffsetDays * 86400000;
export const today = () => fixedClock ? fixedClock.day : dayOf(nowMs());

export function regionState(id: string): RegionState {
  return (data.regions[id] ??= { chapter: 0, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: {}, wins: {} });
}
export const itemCount = (id: string) => data.inventory.items[id] ?? 0;
export function addItem(id: string, n = 1) {
  const v = (data.inventory.items[id] ?? 0) + n;
  if (v <= 0) delete data.inventory.items[id]; else data.inventory.items[id] = v;
}
