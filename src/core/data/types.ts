/* Shapes of the built content JSON (public/content/*.json). tools/content/.mjs writes and validates
   these from the Excel workbooks; the rule layer only ever reads these types. */

export type Element = 'fire' | 'water' | 'thunder' | 'wind' | 'earth' | 'wood' | 'light' | 'dark' | 'none';
export type Kind = 'word' | 'sentence' | 'grammar';
export type Quality = 'white' | 'green' | 'blue' | 'purple' | 'orange' | 'red' | 'set';
export type Slot = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'acc';
export type EquipSlot = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'acc1' | 'acc2';
export type Stats = Record<string, number>;
/** 法杖 / 剑 / 短刀 / 锤 / 弓 */
export type WeaponType = 'staff' | 'sword' | 'blade' | 'hammer' | 'bow';
export const WEAPON_TYPES: WeaponType[] = ['staff', 'sword', 'blade', 'hammer', 'bow'];

/** score = what one unit is worth in the equipment rating (威力); card = its section on the equipment card ('main' | 'bonus' | 'skill', '' = hidden) */
export interface AttributeDef { id: string; name: string; kind: 'flat' | 'percent'; min: number; max: number; cap: number | "none"; group: string; score: number; card: string;
  /** 'phys': only the plain attack, counters and weapon skills use it; 'spell': only element skills; '' both (GDD §5.3) */
  use?: 'phys' | 'spell' | '' }
export interface ElementDef { id: Element; name: string; emoji: string; beats: Element[] }
export interface RankDef { id: string; name: string; words: number; sentences: number; grammar: number; reward: string }
/** what a skill does besides its damage. combo: extra chance of a second hit; multi: the damage split into `value`
   hits (each can crit); crit: extra crit chance for this skill; atkDown: lowers the target's attack for `turns` */
/** cleanse: clears stun, burn and lowered attack from the teammate; atkUp: raises its attack by `value` for `turns` (a negative atkDown) */
/** shield / heal with `stat` (pet skills): a fixed amount, flat + perLevel × caster level + ratio × the caster's `stat`
   ('hp' 体力, 'mp' 魔力, 'def', 'atk', 'matk' …) instead of `value` × max HP (battle/support.ts) */
export interface SkillEffect { kind: 'shield' | 'stun' | 'pierce' | 'heal' | 'defUp' | 'atkDown' | 'burn' | 'mp' | 'combo' | 'multi' | 'crit' | 'cleanse' | 'atkUp' | 'spdUp' | 'resUp' | 'sleep' | 'confuse' | 'defDown' | 'resDown'; value: number; turns?: number; chance?: number;
  stat?: string; flat?: number; perLevel?: number; ratio?: number }
/** the hero's class (GDD §5 职业), chosen at cfg.classLevel; '' = not chosen yet */
export type HeroClass = '' | 'warrior' | 'mage';
/** a school of class skills: four tiers (1 单体小, 2 全体小, 3 单体高, 4 全体高).
 *  2026-12-12: support schools (昏睡 / 迷惑 / 加攻 / 加速 / 加防 / 加抗性) have no weapon — any weapon may cast them. */
export interface SkillSchool { id: string; cls: 'warrior' | 'mage' | 'support'; /** 物理 / 魔法 / 辅助 / 控制 (skills-equipment-v3 §2) */ group?: string; name: string; emoji: string; weapon: WeaponType | ''; element: Element; trait: string }
export interface SkillDef {
  /** weapon type the hero must hold to use it ('' = any weapon; magic skills) */
  weapon: WeaponType | '';
  /** target: single = one enemy (or one for a control skill), two = the chosen enemy and one other picked at random
      (2026-12-12: warrior tiers 2 and 4, physical skills hit few targets hard), all = every enemy (or the whole team
      for a support skill), ally / self = a teammate or the caster */
  id: string; name: string; emoji: string; element: Element; /** three = the chosen enemy and two others (横扫 3 级); ally2 = the chosen teammate and one other (木 2 级) */
  target: 'single' | 'two' | 'three' | 'all' | 'self' | 'ally' | 'ally2';
  power: number; mpCost: number; cooldown: number; effects: SkillEffect[];
  unlockRank: string; unlockLevel: number; desc: string; pointsPerLevel: number; fx: string;
  /** study points to learn it at 书爷爷 (shop entry `skill:<id>`); 0 = not taught in a shop */
  learnPoints: number;
  /** '' = 通用 (everyone), warrior / mage = that class's school skill, support = a 辅助 school (after a rebirth the
   *  hero picks 3 schools to learn), pet = a pet's skill (never taught to the hero) */
  cls: '' | 'warrior' | 'mage' | 'support' | 'pet';
  /** the school (class skills) or element (pet tier skills); tier 1–4 inside it (0 = 通用) */
  school: string; tier: number;
  /** words learnt in the game (never placement-assumed ones, never particular words) needed to learn it */
  words: number;
}
export interface ItemDef { id: string; name: string; emoji: string; kind: 'potion' | 'refill' | 'material' | 'gem' | 'key' | 'egg' | 'book' | 'memento' | 'seed'; price: number; points: number; value: Record<string, unknown>; desc: string;
  /** for the bag's order and colour bar (items table `quality`, default white) */
  quality: Quality }
/** level = the adventure level needed to wear it (magic ranks no longer gate equipment) */
export interface EquipDef { id: string; name: string; emoji: string; slot: Slot; quality: Quality; stats: Stats; price: number; region: string; level: number;
  /** weapons: how far one hit can swing either way (伤害区间), e.g. 0.15 = ±15% */
  spread: number;
  /** a legendary's own effect: fixed stats (not scaled by quality, roll or enhance) and its story text */
  special: Stats; lore: string;
  /** weapons only: 法杖 / 剑 / 短刀 / 锤 / 弓 ('' for other slots) */
  wtype: WeaponType | ''; setId?: string; effectId?: string; effectParams?: Record<string, number>;
  /** a PvP piece of the 荣誉商店 (GDD §12.3.5): its series number (1–4); 0 / missing = ordinary gear */
  pvp?: number }
/** one piece the 荣誉商店 sells (common.xlsx › pvp_shop, GDD §12.3.5): fixed affixes, and the red upgrade (0 = none) */
export interface PvpShopDef { id: string; series: number; slot: Slot; price: number; affixes: Record<string, number>; redPrice: number; redAffix: Record<string, number> }
/** a PvP rank (段位): its id, name, emoji and the rating it starts at */
export interface PvpTier { id: string; name: string; emoji: string; min: number }
/** a 荣誉商店 series: its level, name, the tier and wins its pieces need, and the tier the red upgrade needs ('' = none) */
export interface PvpSeries { n: number; level: number; name: string; tier: string; wins: number; redTier: string }
/** the arena's numbers (common.xlsx › config › pvp, tools/content/patch-pvp.mjs); GDD §12.3.5 explains each */
export interface PvpConfig {
  roundSec: number; inviteSec: number; readySec: number; reconnectSec: number; afkRounds: number; maxRounds: number;
  levelBand: number; levelBandWide: number; ratingBand: number; ratingBandWide: number; widenSec: number; lobbyMax: number; lobbyActiveMin: number;
  refuseMax: number; refuseCoolMin: number; invitesPerDay: number; blockMax: number; reportAutoOff: number; reportsPerDay: number;
  honorWin: number; honorLose: number; honorDraw: number; honorDayMax: number; sameFoeDaily: number; honorAiWin: number; honorAiDayMax: number;
  ratingStart: number; ratingK: number; resilCap: number; tiers: PvpTier[]; series: PvpSeries[]; seriesPriceStep: number; redPrice: number;
  botAfterSec: number; botLevelMin: number; botLevelMax: number; botRatingBelow: number; botPower: number; botThinkMin: number; botThinkMax: number;
  botDaily: number; botMaxTier: string;
  /** a 陪练 for a player at botMaxTier or above comes only after this many seconds (real players first) */
  botAfterSecHigh: number;
}
/** a 陪练勇者 move script (common.xlsx › pvp_bots): the hero's and the pet's moves, repeated in order */
export interface PvpBotDef { id: string; name: string; hero: ('attack' | 'skill' | 'defend')[]; pet: ('attack' | 'skill' | 'defend')[]; power: number; petPower: number }
/** equipment 3.0 (design/skills-equipment-v3.md §3): affixes = the affixes a new piece of this colour gets (affixMax the
    same), rerolls = its 洗练 lines, lockMax = how many of them can be kept locked; shards = gone with synthesis */
export interface QualityDef { id: Quality; name: string; color: number; affixes: number; affixMax: number; statMul: number; rank: string; shards?: number; rerolls: number; lockMax: number }
export interface AffixDef { id: string; attr: string; slots: (Slot | '*')[]; min: number; max: number; weight: number; tier?: number; levelMin?: number; prefix?: string; suffix?: string }
export interface GemDef { id: string; name: string; level: number; stats: Stats; color: number }
export interface EquipEffectDef { id: string; kind: string; value: number; params: Record<string, unknown> }
/** 宠物的五大定位（GDD §8）：物理攻击 / 魔法 / 防御 / 血量 / 辅助 */
export type PetRole = 'physical' | 'magic' | 'defense' | 'hp' | 'support';
export interface PetDef {
  id: string; name: string; emoji: string; element: Element; stats: Stats; growth: Stats; passive: Stats;
  /** require: the knowledge an egg needs to hatch (evolution steps are in petEvolutions) */
  skill: string; require: KnowledgeGate | null; desc: string;
  /** 定位与细分流派（连击 / 暴击 / 破防 / 击杀追击 / 治疗 / 护盾 …，见 GDD §8） */
  role: PetRole; style: string;
  /** 混合定位的副定位 / 副流派（2026-12-12：主流派占 70% 形状、副流派占 30%，被动叠加副流派的一半）；
   *  单一流派的宠物这两项为空 */
  role2?: PetRole; style2?: string;
  /** 物种基础成长率：宠物的最终成长率 = rate × 自己的资质（0.70–1.00），所以不同种差得很明显 */
  rate: number;
  /** art: whose picture this form borrows until it has its own (an evolved monster form), '' = its own */
  art?: string;
}
/** one evolution step (GDD §8.1): rows with the same `from` are branches; `line` names the branch */
export interface PetEvolution { id: string; from: string; to: string; level: number; rebirth: number; items: Record<string, number>; gold: number; points: number; line: string; desc: string }
/** an equipment set (GDD §7): bonuses are data-driven by school and series. */
export interface SetDef { id: string; name: string; emoji: string; pieces: string[]; bonus: Record<string, Stats>; desc: string; school?: string; cls?: HeroClass; direction?: string; level?: number; skillDamage?: number; manaReduce?: number; special?: string; specialChance?: number }
export interface KnowledgeGate { kind?: Kind; tag?: string; mastered: number }
/** skill and slots: the first life only; items and gold: every time the level is reached (each rebirth too) */
export interface LevelReward { level: number; skill: string; slots: number; items: Record<string, number>; gold: number }

export interface Config {
  counterMul: number; resistedMul: number; comboHitMul: number;
  stageUp: number; dailyCap: number; decay: number[]; fallback: number; masteryDays: number; requireStage: number;
  points: { new: number; learning: number; review: number; nodeBase: number; mastered: number; rankUp: number };
  loadoutMax: number; forgeUnlockLevel: number; trialDays: number;
  /** selling bag items (GDD §7.4): share of the gold price; the price of items with no gold price, by quality; kinds that never sell */
  itemSellRate: number; itemSellByQuality: Record<string, number>; noSellKinds: string[];
  /** a fixed sell price for these item ids, before the rules above (shards: GDD §7.5) */
  itemSellOverride: Record<string, number>;
  /** salvage (§8): a green or better piece gives max(1, ⌈(1 + perLevel × (L − 1)) × quality[colour] × base⌉) 洗练石 */
  salvageStones: { base: number; perLevel: number; quality: Partial<Record<Quality, number>> };
  /** equipment 3.0 (§3, §8): the affix pool (set at drop, may repeat), the reroll pool (washed, no repeats; dmg_* / pen_*
      = one element of rerollElements), and the §5 scale of the reroll trigger rates (level × perLevel × coef × spread;
      `half` attributes at half of it, at least `min`) */
  affixPool: string[]; rerollPool: string[]; rerollElements?: string[];
  rerollRate: { floor: Partial<Record<Quality, number>>; earlyGrowth: number; attrs: string[]; half: string[]; perLevel: number; spread: [number, number]; min: number; coef: Partial<Record<Quality, number>> };
  /** 方向线 (§4, §5): pieces of colour `from` and better carry one; a share `loadout` of them follow the hero's loadout
      schools, the rest are even; in a wash the line's own attributes weigh ×rerollWeight */
  dirLine: { from: Quality; loadout: number; rerollWeight: number };
  /** a dropped piece's level: the monster's level ± this (never above a 地宫 floor's level) */
  dropLevelSpread: number;
  /** 主属性 (user 2026-12-14): each slot's 5 rows in order (attribute points pt_* and flat hp / mp), and how many a piece
      shows: count[colour], + add for each [level, add] its level reaches, at most max */
  /** each slot's 5 主属性 in order; `weapon` is for 剑 / 刀 / 锤 / 弓, `weapon_staff` for 法杖 (2026-12-15) */
  mainTemplate: Record<string, string[]>;
  mainRows: { earlyBase: [number, number][]; count: Partial<Record<Quality, number>>; levelAdd: [number, number][]; max: number };
  /** 套装词条 (equipment 3.0 §6): the chance by colour (× bossMul from a boss, at most max), the +tierUp per tierSpan levels
      of the lowest-level piece worn, the most pieces that count, and the 4-piece effects' text */
  setAffix: { rate: Partial<Record<Quality, number>>; bossMul: number; max: number; tierUp: number; tierSpan: number; maxPieces: number; fourFxText: Record<string, string> };
  /** the 10 legendaries, tier 1 … 10 (one per 10 levels, §7) */
  legendTiers: string[];
  /** a removed book legendary → the legendary of its tier (save migration 17) */
  legacyLegends: Record<string, string>;
  /** the chance a 地宫 boss-floor reward is the floor tier's legendary */
  legendDrop: { dungeon: number };
  /** the skill a weapon hero also gets with the story's first skill, by weapon type (2026-12-15); a staff has none */
  weaponStarterSkill?: Partial<Record<string, string>>;
  /** the 转生 button shows only this many levels before the cap (or after a rebirth) (2026-12-15) */
  rebirthShowBefore?: number;
  /** a pet's 体力 × k and 防御 × (1 + k) / 2, k from these [level, k] points, straight-line between them (2026-12-15) */
  petBulk?: [number, number][];
  /** quality weights of a plain piece a boss drops (better than dropQuality) */
  bossDropQuality: Partial<Record<Quality, number>>;
  /** 首领挑战 (GDD §10.1.1): difficulties, helper tricks, enemy caps (battle/challenge.ts) */
  bossChallenge: import('../battle/challenge').BossChallengeConfig;
  /** a pet point's gain per stat is pointStats × the pet's own starting-stat shape, kept inside [min, max] */
  petPointMul: [number, number];
  /** levels below expEarlyBelow need × expEarlyMul exp (GDD §2.2) */
  /** right answers that open the one magic chest of a story's chest stage (GDD §10.4) */
  chestAnswers: number;
  expEarlyBelow: number; expEarlyMul: number;
  /** from level expFightsFrom a level-up needs expFightK · L² · fightsToLevel(L) exp: expFightsBase battles at
   *  expFightsFrom, each later level adding the step of its band in expFightSteps [[from, step], …] (GDD §2.2) */
  expFightsFrom: number; expFightK: number; expFightsBase: number; expFightSteps: [number, number][];
  expBase: number; expPow: number; rebirthExpMul: number; baseCap: number; rebirthCapAdd: number; rebirthsBeforeAwaken: number; awakenCapAdd: number;
  rebirthBonus: Stats; rebirthRes: number;
  /** random ranges: equipment base stats, and the starting stats / growth of pets that are not story pets */
  equipRoll: [number, number]; splashMul: number; streakMax: number; petStatRoll: [number, number]; petGrowthRoll: [number, number];
  forgeFloor: number; forgeStep: number; rerollGold: number; enhanceGold: number;
  /** enhance stat multiplier 1 + enhanceLinear·lv + enhanceSquare·lv² */
  enhanceLinear: number; enhanceSquare: number;
  /** enhance cost (GDD §7.2), L = the piece's level, t = the target enhance:
      gold = enhanceGold × t × (1 + enhanceGoldPerLevel × (L − 1)) × enhanceQualityMul[quality];
      stones = ⌈t / enhanceStoneEvery × (1 + enhanceStonePerLevel × (L − 1)) × enhanceStoneQualityMul[quality]⌉ */
  enhanceStoneEvery: number; enhanceGoldPerLevel: number; enhanceQualityMul: Record<string, number>;
  enhanceStonePerLevel: number; enhanceStoneQualityMul: Record<string, number>;
  /** reroll cost (GDD §7.3), L = the piece's level, k = locked affixes:
      gold = rerollGold × 2^k × (1 + rerollGoldPerLevel × (L − 1)) × rerollQualityMul[quality];
      stones = ⌈2^k × (1 + rerollStonePerLevel × (L − 1)) × rerollStoneQualityMul[quality]⌉ */
  rerollGoldPerLevel: number; rerollQualityMul: Record<string, number>; rerollStonePerLevel: number; rerollStoneQualityMul: Record<string, number>;
  /** a failed enhance to a target ≤ enhanceSafeLevel keeps the level; above it the piece drops enhanceFailDrop levels (it never breaks) */
  enhanceSafeLevel: number; enhanceFailDrop: number;
  /** affix value × (1 + affixQualityStep × quality index) */
  affixQualityStep: number;
  /** quality weights of a dropped white-table piece */
  dropQuality: Partial<Record<Quality, number>>;
  /** pet exp to the next level = petExpBase · level^petExpPow; a pet can be petLevelLead levels above the hero; a reward pet comes at hero level × eggLevelRatio (a hatched one always at level 1) */
  petExpBase: number; petExpPow: number; petLevelLead: number; eggLevelRatio: number;
  /** eggs: chance per monster beaten (bosses eggDropRateBoss); hatching asks hatchQuestions questions, all must be right */
  eggDropRate: number; eggDropRateBoss: number; hatchQuestions: number;
  /** server checks on actions (online-server-spec §2.6): the fastest answer that counts, answers counted per minute,
     how far under a battle's recommended level a win still counts, minutes a battle ticket lives */
  actMinAnswerMs: number; actMaxAnswersPerMin: number; actMaxUnderLevel: number; actKillsPerAnswer: number; ticketMaxMinutes: number;
  /** online social (online-server-spec §3.0) */
  friendMax: number; friendReqPerDay: number; friendPendingMax: number; rankTop: number;
  /** the 无尽 leaderboard: how many players each floor shows (3) and how many floors at most (highest first) */
  endlessRankPerFloor?: number; endlessRankFloors?: number;
  partyMax: number; partyRoundSec: number; partyDropSec: number; /** offline this long in a fight: the member retreats (default 90) */ partyRetreatSec?: number;
  /** co-op: a member's share of a won fight by their answers in it — the first step whose `acc` (right / asked) is met;
      no cut below `minAsked` questions (default answerRewardMul) */
  partyAnswerCut?: { minAsked: number; steps: { acc: number; mul: number }[] }; partyInviteMin: number; partyIdleMin: number;
  /** level at which the hero picks a class; study points to change it later */
  classLevel: number; classChangePoints: number;
  classes: { id: 'warrior' | 'mage'; name: string; emoji: string; desc: string }[];
  skillSchools: SkillSchool[];
  /** every levelEggEvery hero levels: an elite egg of the map ahead (adventure.levelEggFor) */
  levelEggEvery: number;
  /** 地宫挑战 (GDD §5.8, progress/dungeon.ts) */
  dungeon: DungeonConfig;
  /** PK 挑战榜 (GDD §12.3.3, battle/pk.ts): opening level, fights a day, points for a win = winBase + winGap × (their − mine) in winMin..winMax */
  pk?: Partial<{ unlockLevel: number; dailyMax: number; winBase: number; winMin: number; winMax: number; winGap: number }>;
  /** 实时 PK 竞技场 (GDD §12.3.5, battle/pvp.ts pvpCfg) */
  pvp?: Partial<PvpConfig>;
  /** 功能按书开放 (GDD §2.4, progress/features.ts): feature id → the region whose story opens it */
  features?: Partial<Record<string, string>>;
  /** how many pets can be kept (the same species more than once is fine); a pet's own name: at most petNameMax characters */
  petMax: number; petNameMax: number;
  /** hero names (GDD §5.0): length in characters; gold for a new name / a new look after creation */
  nameMin: number; nameMax: number; renameGold: number; avatarChangeGold: number;
  /** attribute points per level (hero, each pet), what one point adds, the share kept at rebirth */
  pointsPerLevel: number; petPointsPerLevel: number; pointStats: Stats; rebirthPointKeep: number;
  /** what one hero point in each stat gives (2026-12-03: 攻击 → 物理攻击, 魔力 → 魔力 + 魔法攻击); missing = pointStats */
  heroPointStats?: Record<string, Stats>;
  /** a point reset costs gold and study points × the character's level, plus these items */
  pointResetGold: number; pointResetPoints: number; pointResetItems: Record<string, number>;
  /** a monster-dropped piece: weights of its +N */
  dropEnhance: Record<string, number>;
  /** random gear (GDD §7.1): an affix of an attribute the slot is not known for weighs this much */
  affixOffSlotWeight: number;
  /** white piece flat stat = share × hero base stat at its level; key = slot, or 'weapon:<type>' */
  equipBudget: Record<string, Stats>; equipBudgetTolerance: number;
  /** gold paid back for each retired guard gem in an old save */
  gemRefund: Record<string, number>;
  /** a skill's power +this per skill level */
  skillLevelPower: number;
  /** the highest skill level before a rebirth, and how many more levels each rebirth allows (2026-12-12) */
  skillLevelCap: number; skillLevelCapPerRebirth: number;
  /** the levels that open the 1st, 2nd, 3rd school slot, and what forgetting a school costs (2026-12-12) */
  schoolSlotLevels: number[]; schoolForgetCost: { points: number; gold: number };
  mpRegen: number; potionHeal: number;
  /** how many "probably known" items (below the start band) are checked a day */
  checkPerDay: number;
  /** new words a day by start band id (engine newWordCap) */
  newWordCap?: Record<string, number>;
  /** 拼写穿插 (2026-12-12): after this many other questions, a word already met is asked as a spelling question (engine spellDue) */
  spellEvery?: number;
  /** 三类混出 (2026-12-12): after this many answers in a row of one kind (单词 / 句型 / 语法), the next question is
      of another kind when one is askable (engine nextQuestion); 0 = off */
  mixRun?: number;
  /** 难度积分 (2026-12-12, engine pointsMul): a right answer's 学识积分 × kind[kind] × (1 + bandStep × band index)
      × hardType (spelling / build-the-sentence questions); `extra` = base for a rested-item round (was 0);
      every right answer gets at least `min` */
  pointsDifficulty?: { kind: Record<string, number>; bandStep: number; hardType: number; extra: number; min: number };
  /** 头像 (2026-12-12, ui/faces.ts): the portraits a child can pick; picture = public/assets/faces/<id>.png */
  faces?: { id: string; name: string }[];
  /** 小怪 (2026-12-12, battle.ts): calls for help mid-fight (off: helpers stand there from the start), helpers per caller
      at the start, the most monsters a solo fight starts with, party fights' extra monsters, helpers' heal / rally */
  /** 首领抗控 (GDD §5.9): stun chance, burn share and 降攻 multipliers on a boss */
  bossControl?: { stunChance: number; burnMul: number; atkDownMul: number };
  battleHelpers?: { midFight: boolean; start: number; soloMax: number; partyMul: number; partyMax: number; supportChance: number; healPower: number; rallyChance: number; rallyValue: number };
  blessLevel: number; petMpBase: number; petMpPerLevel: number; faintHp: number;
  /** exp: no cut while the receiver is at most expGrace levels above the source, then ×expDecay per level, floor expFloor */
  expGrace: number; expDecay: number; expFloor: number; petExpRate: number;
  /** 野外 kills: when set (> 0) a same-level hero levels up in about fieldExpFights × level field fights (adventure.fieldExp) */
  fieldExpFights?: number;
  spdWobble: number; petAimChance: number; summonMax: number; counterPower: number; petAttackPower: number;
  /** a new save's gold */
  startGold: number;
  /** 补签 (GDD §9): the gold each make-up sign-in costs this month, in order; its length is the month's limit */
  checkinMakeupGold: number[];
  /** story gold (GDD §10.2.1): a right choice / hands-on moment / filled word gap, and a main chapter read to the end;
     both × (1 + storyGoldGrowth × (chapter number − 1)), the chapter counted across all tales */
  storyMomentGold: number; storyReadGold: number; storyGoldGrowth: number;
  /** monsters' stats unless the monster row says otherwise (crit_rate, crit_dmg, combo_*, pierce_*) */
  monsterBaseStats: Stats;
  /** 怪物每点属性点的收益 = 玩家每点的这个比例（2026-12-12：怪物也按等级随机加点） */
  monsterPointScale: number;
  /** every hit swings at least ±spreadMin; defence ignore is capped at pierceCap; monsters summon while fewer than enemyMax stand */
  spreadMin: number; pierceCap: number; enemyMax: number;
  /** a monster's weakening move (attack down) and drain, when its row gives no value */
  atkDownDefault: number; atkDownTurns: number; drainDefault: number;
  /** learn engine: one easier check per checkEvery start-band answers; a short-ladder word's mastery points × shortMasteredMul */
  checkEvery: number; shortMasteredMul: number;
  /** placement test: questions per band, right answers that pass it */
  placementPer: number; placementPass: number;
  /** long-term review after mastery (ts-fsrs) */
  fsrsRetention: number; fsrsMaxDays: number;
  /** bond points needed for bond Lv 1, 2, 3 … */
  bondLevels: number[];
  /** equipment sell price (GDD §7.4) = max(price × sellRate, sellBase + sellPerLevel × level)
      × sellQualityMul[quality] × (1 + enhance × sellEnhanceStep) */
  sellRate: number; sellEnhanceStep: number; sellBase: number; sellPerLevel: number; sellQualityMul: Record<string, number>;
  /** questions in one 场景试炼; wrong taps before an explore hint shows */
  trialRounds: number; exploreHintAfter: number;
  /** magic chests in exploration scenes (GDD §10.4.1): how many per scene, the slot order they give, quality weights */
  chestMin: number; chestMax: number; chestSlots: Slot[]; chestQuality: Partial<Record<Quality, number>>;
  /** read-aloud (GDD §10.8): share of words that counts as said, tries before it passes anyway */
  speakPass: number; speakTries: number;
  /** cutscene dodge: charge time in ms, and where the green window starts (share of the charge) */
  dodgeMs: number; dodgeGreen: number;
  /** equipment v2 tuning, all authored in common.xlsx */
  gearTierBonus: number[]; affixTierLevels: number[]; gemSlotsByQuality: Record<string, { min: number; max: number; chance: number }>;
  gemLevelBonus: number; gemUnequipCost: number; gemUpgradeCount: number; gemDropRate: number; setSeriesLevelSpan: number; setDropRate: number; setBossDropRate: number;
  equipLegendaryRate: number; setLegendaryRate: number; equipPowerFloor: number; equipPowerCeiling: number;
  affixTierScale: number[]; affixTierWindow: number; legendEffectKinds: string[];
  /** 故事屋 reward numbers (GDD §10.17, tools/content/patch-tales.mjs) */
  tales: TaleConfig;
}
/** 故事屋 reward numbers (GDD §10.17): see tools/content/patch-tales.mjs for what each means */
export interface TaleConfig {
  endingGold: Record<TaleEndingType, number>; endingExp: Record<TaleEndingType, number>; levelStep: number;
  chestTypes: TaleEndingType[]; starPoints: number; speakPoints: number; buffBattles: number; buffExp: number;
  completeGold: number; completeExp: number; completePoints: number; titleBase: number; titlePerLevel: number;
  commissionGold: number; commissionExp: number;
}

/** one 方向线 (§5): its fixed rows (`dmg_*` = one of `elements`), its group, and the skill schools that make it likely */
/** a 套装词条 (§6): the row it adds to a piece, the 2 / 4-piece stats (+ an optional 4-piece effect) and the 6-piece effect;
 *  `lines` = the 方向线 it can come on; `school` = the colour of its full-set aura */
export interface SetAffixDef { id: string; name: string; emoji: string; attr: string; two: Stats; four: Stats; fourFx: string; six: string; sixParams: Record<string, number>; sixText: string; lines: string[]; element: string; school: string }
export interface DirLineDef { id: string; name: string; group: string; attrs: string[]; elements: string[]; schools: string[]; desc: string }
export interface Common {
  config: Config;
  attributes: AttributeDef[];
  elements: ElementDef[];
  ranks: RankDef[];
  reviewSchedule: Record<string, number[]>;
  levelStats: Record<string, { base: number; perLevel: number }>;
  levelRewards: LevelReward[];
  skills: Record<string, SkillDef>;
  items: Record<string, ItemDef>;
  equipment: Record<string, EquipDef>;
  qualities: QualityDef[];
  affixes: AffixDef[];
  /** 10 prefixes and 10 suffixes per affix attribute (common.xlsx › affix_names) */
  affixNames: Record<string, { prefixes: string[]; suffixes: string[] }>;
  /** the 12 方向线 (common.xlsx › dir_lines, design/skills-equipment-v3.md §5) */
  dirLines: Record<string, DirLineDef>;
  setAffixes: Record<string, SetAffixDef>;
  /** the removed set pieces' slot and level (save migration 16 turns them into orange plain pieces) */
  legacySetPieces: Record<string, { slot: Slot; level: number }>;
  gems: Record<string, GemDef>;
  equipEffects: Record<string, EquipEffectDef>;
  forgeRates: number[]; // index = target level (1-based), rate 0..1
  pets: Record<string, PetDef>;
  petEvolutions: PetEvolution[];
  sets: Record<string, SetDef>;
  /** hero looks; voice: the American Kokoro voice of the hero's story lines with this look */
  avatars: { id: string; emoji: string; name: string; voice: string }[];
  /** the hero's colour swatches per part; slot 0 is the picture's own colour (color '') */
  heroColors: Record<'hair' | 'clothes' | 'cape', { name: string; color: string }[]>;
  /** the sign-in calendar (GDD §9, common.xlsx › checkin): the reward of each date 1–31 */
  checkinDays: Reward[];
  /** the month's sign-in chests (common.xlsx › checkin_chests): need = days signed this month, 0 = every day of it */
  checkinChests: (Reward & { need: number })[];
  /** hero names: random names are adj + noun; banned = words a name may not contain; taken = names the mock backend treats as used */
  names: { adj: string[]; noun: string[]; banned: string[]; taken: string[] };
  plans: { id: string; name: string; days: number; price: string }[];
  /** 地宫 monsters, 3 per floor (GDD §5.8) */
  dungeonMonsters: Record<string, DungeonMonsterDef>;
  /** 实时 PK 竞技场 (GDD §12.3.5): the 荣誉商店 and the 陪练勇者 scripts */
  pvpShop: Record<string, PvpShopDef>; pvpBots: Record<string, PvpBotDef>;
  /** 故事屋 picture books (GDD §10.17), from assets/content-src/books/*.json, in reading order */
  tales: TaleDef[];
  /** 过场动画 (GDD §10.7.1), from assets/content-src/films/*.json */
  films: FilmDef[];
}

/* ---- 过场动画 films (GDD §10.7.1) ---- */
/** where the camera looks: zoom ≥ 1 (the picture always covers the screen), x / y = offset of the picture in game px */
export interface FilmCam { zoom: number; x: number; y: number }
/** one painted keyframe: shown for `ms`, the camera moving from `from` to `to` */
export interface FilmShot {
  id: string; ms: number; from: FilmCam; to: FilmCam;
  /** the drawn picture (public/…, set by build-content when the file exists); without it the `fallback` hd background */
  src?: string; fallback?: string;
  /** caption, English read aloud by the narrator */
  en?: string; zh?: string;
  /** the player's own hero hops in on this shot (game px, sprite height) */
  hero?: { x: number; y: number; size: number; delayMs: number };
}
export interface FilmDef {
  id: string;
  /** false = never played */
  enabled: boolean;
  /** when it plays: on = 'clear' → the first time the region's tale is finished, before the Clear animation */
  trigger: { region: string; on: 'clear' };
  /** a tap skips it */
  skippable: boolean;
  crossfadeMs: number;
  sparkles: boolean;
  shots: FilmShot[];
}

/* ---- 故事屋 picture books (GDD §10.17) ---- */
/** how an ending feels: perfect (best), warm, lesson (a gentle lesson), nearly (almost made it) */
export type TaleEndingType = 'perfect' | 'warm' | 'lesson' | 'nearly';
/** one page: a line with its Chinese, and exactly one of next / choices / ending */
export interface TalePage {
  id: string; image: string; en: string; zh: string;
  /** the Chinese of each word of `en` split on spaces (built by build-content; '' for a token with no letters), for
      tap-to-translate */
  gl: string[];
  /** a line the child may read aloud for 学识积分 */
  speak?: boolean;
  next?: string; choices?: TaleChoice[]; ending?: string;
  /** goes on by what the child carries: to `yes` with the item, else to `no` (an earlier choice decides a later scene) */
  check?: { item: string; yes: string; no: string };
}
/** an option of a choice page; `gets` = the item taken with it (TaleDef.items) */
export interface TaleChoice { en: string; zh: string; next: string; gets?: string }
/** a thing the child can take along and use later in the book */
export interface TaleItem { id: string; emoji: string; en: string; zh: string }
/** the book's word study: opposite pairs (big ↔ small) and groups of related words (colours, animals…), word ids */
export interface TaleWords { pairs: [string, string][]; groups: { zh: string; words: string[] }[] }
export interface TaleEnding { id: string; type: TaleEndingType; title: string; titleZh: string; en: string; zh: string }
/** a comprehension question; `when` = only asked when the path went through that page */
export interface TaleQuiz { when?: string; en: string; zh: string; options: string[]; answer: number }
export interface TaleDef {
  id: string; order: number; level: number; band: string; title: string; titleZh: string; desc: string; cover: string;
  /** words the child must know before the book opens */
  targetWords: string[];
  /** the title (称谓) for reading every ending */
  titleReward: { id: string; name: string };
  /** the picture ids already drawn (public/assets/tales/<id>.webp); the prompts stay in the source book file */
  drawn: string[];
  /** things a choice can give, used by check pages */
  items?: TaleItem[];
  words: TaleWords;
  /** the Chinese of every study word (target words, pairs, groups) in the sense this book uses, word id → 中文 */
  wordZh: Record<string, string>;
  pages: TalePage[]; endings: TaleEnding[]; quiz: TaleQuiz[];
}

/* ---- knowledge ---- */
/** a stage of schooling (小学低 → 雅思); the word bank is graded by band, never tied to a region */
export interface BandDef { id: string; name: string; grades: string; desc: string }
export type Pos = 'n' | 'v' | 'adj' | 'adv' | 'num' | 'int' | 'prep' | 'pron' | 'func';
export interface WordDef {
  id: string; kind: 'word'; en: string; zh: string; emoji: string; tags: string[]; order: number;
  band: string; pos: Pos;
  /** core: full ladder + 30-day review; otherwise a short ladder + one next-day check */
  core: boolean;
  example: { en: string; zh: string; chunks: string[] };
  /** its other forms (词形选择, word-forms.json from ECDICT): p past, d past participle, i -ing, 3 -s, s plural, r -er, t -est */
  forms?: Partial<Record<'p' | 'd' | 'i' | '3' | 's' | 'r' | 't', string>>;
  /** sentences from the bank that use this word (more contexts for the in-sentence questions) */
  ctx: string[];
}
/** one chunk of a sentence with its meaning, and the word-bank entry it belongs to ('' = none) */
export interface Gloss { en: string; zh: string; word: string }
export interface SentenceDef { id: string; kind: 'sentence'; en: string; zh: string; chunks: string[]; blank: number; requires: string[]; order: number; band: string; core: boolean; gloss: Gloss[];
  /** a question sentence's reply (补全对话, dialogues.json) */
  reply?: { en: string; zh: string } }
export interface GrammarDef {
  id: string; kind: 'grammar'; title: string; explain: string;
  /** one-line rule shown on every question of the point (grammar-help.xlsx) */
  tip: string;
  /** the 📖 讲解 card: 口诀, how to decide, a right / wrong pair */
  lesson: string[];
  examples: string[]; wrongs: string[];
  /** why each wrong sentence is wrong (same order as wrongs) */
  wrongWhy: string[];
  choices: { q: string; options: string[]; answer: string; why: string }[];
  make: { zh: string; chunks: string[]; extra: string[]; why: string }[];
  requires: string[]; order: number; band: string; core: boolean;
}
export type KnowledgeDef = WordDef | SentenceDef | GrammarDef;
export interface Knowledge { bands: BandDef[]; words: WordDef[]; sentences: SentenceDef[]; grammar: GrammarDef[] }

/* ---- regions ---- */
/** a monster's move. Boss moves (2026-11-19): `sweep` hits everyone on our side at `power`; `drain` hits one and heals
   the boss by `value` × the damage; `summon` calls `summon` (bosses also call one helper the moment phase 2 starts) */
/** a monster's move. 'skill' (GDD §5.8) is a named skill attack: `power` split over `hits`, on everyone when `all`,
    ignoring `pierce` of the defence; then on each target hit: burn (`burn` of max HP for `burnTurns`), stun (chance
    `stun`), weaken (`weaken` off attack); `drain` heals the monster by that part of the damage; `chance` gates the burn */
export interface Intent {
  kind: 'attack' | 'charge' | 'defend' | 'status' | 'heal' | 'summon' | 'howl' | 'sweep' | 'drain' | 'skill';
  skill?: string; power: number; weight: number; value?: number; summon?: string; phase?: number;
  /** two: a PK copy's 打两个 skill — its aim and one other teammate of the aim at random */
  name?: string; hits?: number; all?: boolean; two?: boolean; pierce?: number; drain?: number; burn?: number; burnTurns?: number; chance?: number; stun?: number; weaken?: number;
  /** a PK copy's skill (battle/pk.ts): the skill's own element instead of the unit's, and whether it hits as a spell */
  element?: Element; spell?: boolean;
  /** a PK copy's skill touches (battle/pk.ts): extra crit / combo chance, the chance its 降攻 lands (missing = always),
      and a shield of that share of its own max HP for shieldTurns rounds */
  crit?: number; combo?: number; weakenChance?: number; shield?: number; shieldTurns?: number;
  /** a helper's support move (2026-12-12): heal / rally the teammate named by the unit's `aim` (an enemy) instead of itself */
  ally?: boolean;
}
/** a 地宫 monster row (common.dungeonMonsters, GDD §5.8): stats come from the floor's level (progress/dungeon.ts) */
export interface DungeonMonsterDef {
  id: string; floor: number; slot: number; name: string; emoji: string; element: Element; creature: string;
  /** multipliers on the floor's stats (hp / atk / def / spd) */
  shape: Stats; intents: Intent[];
  /** the signature skill in words, for the dungeon page */
  skill: string;
  /** what the picture shows (English, the GPT prompt) */
  desc: string;
}
export interface MonsterDef {
  id: string; name: string; emoji: string; element: Element; level: number;
  stats: Stats; res: Stats; intents: Intent[]; drops: { item: string; rate: number; min?: number; max?: number }[];
  exp: number; gold: number; boss: boolean; phase2At: number; desc: string;
  /** a 地宫 monster past its first round of floors is drawn in this colour (GDD §5.8) */
  tint?: number;
  /** 剧情加强（GDD §5.9, 2026-12-12）: how much its HP / attack were lifted for story fights; the 地宫 takes it off again
   *  when it borrows the monster (floorMonster), so its boss floors keep their own balance */
  storyMul?: { hp?: number; atk?: number };
}
/** 地宫挑战 numbers (config key `dungeon`, GDD §5.8) */
export interface DungeonConfig {
  /** floors 1..floors */
  floors: number;
  /** adventure level that opens the dungeon */
  unlockLevel: number;
  /** 闯关: wins in a row that clear a floor */
  winsPerFloor: number;
  /** floor N's monster level = levelStart + (N - 1) × levelPerFloor */
  levelStart: number; levelPerFloor: number;
  /** monsters in one fight: enemiesMin..enemiesMax (rolled each fight) */
  enemiesMin: number; enemiesMax: number;
  /** a 地宫 monster's stats = the hero's levelStats at the floor level × statMul (× its own shape) */
  statMul: Stats;
  /** its own element resisted by this much */
  ownRes: number;
  /** exp = expK × level², gold = goldK × level */
  expK: number; goldK: number;
  /** when set (> 0) a kill's exp replaces expK: a same-level hero levels up in about expFights × level fights
      (progress/dungeon.ts dungeonExp); a borrowed boss gives that × bossExpMul */
  expFights?: number; bossExpMul?: number;
  /** drops of every 地宫 monster, plus 2 white equipment bases of about its level at equipRate each */
  drops: { item: string; rate: number; min?: number; max?: number }[]; equipRate: number;
  /** past the table's floors the monsters come round again: each round a name prefix and a colour, skills +roundPower */
  rounds: { prefix: string; tint: number }[]; roundPower: number;
  /** the first 闯关 clear of a floor: the first tier whose `every` divides the floor number (big / medium / small) */
  floorRewards: { every: number; name: string; emoji: string; goldBase: number; goldPerFloor: number; items: Record<string, number>; equip?: string }[];
  /** every bossEvery floors the last fight of each set is a boss (2026-12-15: 1 = every floor, its one fight has the boss) */
  bossEvery: number;
  /** how hard each floor is (2026-12-15): [floor, k] points, k straight-line between them (the last k past the end); every
      地宫 monster's and borrowed boss's HP and attack × k. Tuned with the balance sim so a same-level child wins a floor's
      one fight (boss and monsters together) about 70% of the time */
  hardness?: [number, number][];
  /** 无尽 gets harder: +levelStep monster levels per levelEvery wins, +1 monster per moreEvery wins (at most enemiesMax) */
  endless?: { levelEvery: number; levelStep: number; moreEvery: number; enemiesMax: number;
    /** on a boss floor, every bossEvery-th 无尽 wave has the boss (missing: winsPerFloor) */
    bossEvery?: number;
    /** per wave cleared in one 无尽 fight: monster HP / attack / defence × (1 + statStep·n), skill power × (1 + skillStep·n) */
    statStep?: number; skillStep?: number };
  /** 组队地宫: count = roll(enemiesMin..enemiesMax) × max(mulMin, partySize) capped at enemiesMax;
      fights per floor (last is boss); nextSec between fights (party-dungeon-spec) */
  party?: { mulMin: number; enemiesMax: number; fights: number; nextSec: number;
    /** a 地宫 fight's kills pay at most expCap × an average solo fight's exp (adventure.dungeonExpCut) */
    expCap?: number };
}
export interface BattleDef {
  fox?: { shield: number; turns: number; fire: number; reduction: number; shadows: number };
  id: string; name: string; waves: string[][]; recLevel: number; recRank: string; tutorial: string; firstReward: Reward; reward: Reward; repeatable: boolean; field: boolean;
  /** a field battle: the chapter whose battle (or reading) opens it; empty = the first chapter at or above its level */
  opensAt?: string;
  /** 无尽 (地宫): the waves already cleared in this fight; each makes the monsters stronger (dungeon.endless statStep / skillStep) */
  boost?: number;
  /** 首领挑战 (battle/challenge.ts): this boss fight's difficulty tier and number of players */
  challenge?: { tier: number; size: number } }
export interface NpcDef { id: string; name: string; emoji: string; role: string; shop: string[]; knot: string; companion: boolean }
export interface QuestDef {
  id: string; type: 'main' | 'side' | 'daily'; giver: string; title: string; desc: string;
  goal: { kind: 'kill' | 'win' | 'collect' | 'talk' | 'level'; target: string; n: number };
  reward: Reward; requires: string; bond: Record<string, number>;
}
export interface Reward { exp?: number; gold?: number; points?: number; items?: Record<string, number>; equip?: string[]; pet?: string; skill?: string[] }
export interface ChapterDef { knot: string; title: string; battle: string; recLevel: number; tags: string[]; explore: string }

/* ---- exploration scenes (assets/content-src/regions/<id>/explore.json); a chapter's "# explore: id" runs it before the story ---- */
/** a thing in the scene. `hidden`: an emoji covering it until tapped; `box`: drawn as a coloured block [w, h, "0xRRGGBB"] */
export interface ExploreObject {
  id: string; emoji: string; x: number; y: number; size?: number; en: string; zh: string;
  word?: string; hidden?: string; box?: [number, number, string]; clue?: boolean;
}
/** lines are "English ｜ 中文", optionally starting "@speaker " */
export type ExploreStep =
  | { kind: 'find'; say: string; answer: string[]; need?: number; hint: string; word?: string }
  | { kind: 'choose'; say: string; options: { en: string; zh: string; emoji?: string }[]; answer: number; hint: string; word?: string }
  | { kind: 'spell'; say: string; spell: string; extra: string; hint: string; word?: string };
export interface ExploreDef {
  id: string; title: string; look: 'meadow' | 'forest' | 'indoor';
  intro: string[]; outro: string[]; objects: ExploreObject[]; steps: ExploreStep[]; reward: Reward;
}
export interface RegionDef {
  id: string; name: string; emoji: string; order: number; desc: string; recLevel: [number, number]; unlockAfter: string;
  themeTags: string[]; bg: [number, number]; finalBattle: string;
  /** the fairy tale's own pet, given once the region's story is finished ('' = none) */
  storyPet: string;
  titleReward?: { id: string; name: string; level: number };
  /** no longer used: every monster drops its own egg (GDD §8); kept empty */
  eggs: string[];
  chapters: ChapterDef[]; monsters: Record<string, MonsterDef>; battles: Record<string, BattleDef>;
  npcs: Record<string, NpcDef>; quests: Record<string, QuestDef>; commissions: { id: string; target: string; min: number; max: number; reward: Reward }[];
  equipment: Record<string, EquipDef>; items: Record<string, ItemDef>;
  ink: unknown; voices: Record<string, string>;
  /** the story's VARs (except hero): remembered between chapters, so a choice can change later chapters */
  inkVars: string[];
  /** bond scenes (GDD §10.8): Ink knots named bond_<npc>_<bond level>, played once each when that bond level is reached */
  bondScenes?: { knot: string; npc: string; level: number }[];
  explores: Record<string, ExploreDef>;
}
export interface Manifest { version: string; regions: { id: string; version: string; url: string; size: number }[]; knowledgeVersion: string }
