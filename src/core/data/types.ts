/* Shapes of the built content JSON (public/content/*.json). tools/content/.mjs writes and validates
   these from the Excel workbooks; the rule layer only ever reads these types. */

export type Element = 'fire' | 'water' | 'thunder' | 'wind' | 'earth' | 'light' | 'dark' | 'none';
export type Kind = 'word' | 'sentence' | 'grammar';
export type Quality = 'white' | 'green' | 'blue' | 'purple' | 'orange' | 'red';
export type Slot = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'acc';
export type EquipSlot = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'acc1' | 'acc2';
export type Stats = Record<string, number>;
/** 法杖 / 剑 / 短刀 / 锤 / 弓 */
export type WeaponType = 'staff' | 'sword' | 'blade' | 'hammer' | 'bow';
export const WEAPON_TYPES: WeaponType[] = ['staff', 'sword', 'blade', 'hammer', 'bow'];

/** score = what one unit is worth in the equipment rating (威力); card = its section on the equipment card ('main' | 'bonus' | 'skill', '' = hidden) */
export interface AttributeDef { id: string; name: string; kind: 'flat' | 'percent'; min: number; max: number; cap: number; group: string; score: number; card: string }
export interface ElementDef { id: Element; name: string; emoji: string; beats: Element[] }
export interface RankDef { id: string; name: string; words: number; sentences: number; grammar: number; reward: string }
export interface SkillEffect { kind: 'shield' | 'stun' | 'pierce' | 'heal' | 'defUp' | 'atkDown' | 'burn' | 'mp'; value: number; turns?: number; chance?: number }
export interface SkillDef {
  /** weapon type the hero must hold to use it ('' = any weapon; magic skills) */
  weapon: WeaponType | '';
  id: string; name: string; emoji: string; element: Element; target: 'single' | 'all' | 'self' | 'ally';
  power: number; mpCost: number; cooldown: number; effects: SkillEffect[];
  unlockRank: string; unlockLevel: number; desc: string; pointsPerLevel: number; fx: string;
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
  wtype: WeaponType | '' }
export interface QualityDef { id: Quality; name: string; color: number; affixes: number; statMul: number; rank: string; shards: number }
export interface AffixDef { id: string; attr: string; slots: (Slot | '*')[]; min: number; max: number; weight: number }
export interface PetDef {
  id: string; name: string; emoji: string; element: Element; stats: Stats; growth: Stats; passive: Stats;
  /** require: the knowledge an egg needs to hatch (evolution steps are in petEvolutions) */
  skill: string; require: KnowledgeGate | null; desc: string;
}
/** one evolution step (GDD §8.1): rows with the same `from` are branches; `line` names the branch */
export interface PetEvolution { id: string; from: string; to: string; level: number; rebirth: number; items: Record<string, number>; gold: number; points: number; line: string; desc: string }
/** an equipment set (GDD §7.1): bonus = { pieces worn: stats } */
export interface SetDef { id: string; name: string; emoji: string; pieces: string[]; bonus: Record<string, Stats>; desc: string }
export interface KnowledgeGate { kind?: Kind; tag?: string; mastered: number }
/** skill and slots: the first life only; items and gold: every time the level is reached (each rebirth too) */
export interface LevelReward { level: number; skill: string; slots: number; items: Record<string, number>; gold: number }

export interface Config {
  counterMul: number; resistedMul: number; comboHitMul: number; resCap: number;
  stageUp: number; dailyCap: number; decay: number[]; fallback: number; masteryDays: number; requireStage: number;
  points: { new: number; learning: number; review: number; nodeBase: number; mastered: number; rankUp: number };
  loadoutMax: number; forgeUnlockLevel: number; trialDays: number;
  expBase: number; expPow: number; rebirthExpMul: number; baseCap: number; rebirthCapAdd: number; rebirthsBeforeAwaken: number; awakenCapAdd: number;
  rebirthBonus: Stats; rebirthRes: number;
  /** random ranges: equipment base stats, and the starting stats / growth of pets that are not story pets */
  equipRoll: [number, number]; splashMul: number; streakMax: number; petStatRoll: [number, number]; petGrowthRoll: [number, number];
  forgeFloor: number; forgeStep: number; rerollGold: number; enhanceGold: number; synthLoss: number;
  /** enhance stat multiplier 1 + enhanceLinear·lv + enhanceSquare·lv² */
  enhanceLinear: number; enhanceSquare: number;
  /** forge stones = ceil(target / enhanceStoneEvery); gold × (1 + enhanceGoldQualityStep × quality index) */
  enhanceStoneEvery: number; enhanceGoldQualityStep: number;
  /** a failed enhance to a target ≤ enhanceSafeLevel keeps the level; above it the piece drops enhanceFailDrop levels (it never breaks) */
  enhanceSafeLevel: number; enhanceFailDrop: number;
  /** affix value × (1 + affixQualityStep × quality index) */
  affixQualityStep: number;
  /** salvage gives the quality's shards + floor(enhance / shardPerEnhance) */
  shardPerEnhance: number;
  /** quality weights of a dropped white-table piece */
  dropQuality: Partial<Record<Quality, number>>;
  /** pet exp to the next level = petExpBase · level^petExpPow; a pet can be petLevelLead levels above the hero; an egg hatches at hero level × eggLevelRatio */
  petExpBase: number; petExpPow: number; petLevelLead: number; eggLevelRatio: number;
  /** attribute points per level (hero, each pet), what one point adds, the share kept at rebirth */
  pointsPerLevel: number; petPointsPerLevel: number; pointStats: Stats; rebirthPointKeep: number;
  /** a point reset costs gold and study points × the character's level, plus these items */
  pointResetGold: number; pointResetPoints: number; pointResetItems: Record<string, number>;
  /** a monster-dropped piece: weights of its +N, and extra affixes (each dropAffixChance, up to capBase + capStep × quality index) */
  dropEnhance: Record<string, number>; dropAffixChance: number; dropAffixCapBase: number; dropAffixCapStep: number;
  /** white piece flat stat = share × hero base stat at its level; key = slot, or 'weapon:<type>' */
  equipBudget: Record<string, Stats>; equipBudgetTolerance: number;
  /** gold paid back for each retired guard gem in an old save */
  gemRefund: Record<string, number>;
  /** a skill's power +this per skill level */
  skillLevelPower: number;
  mpRegen: number; potionHeal: number;
  /** how many "probably known" items (below the start band) are checked a day */
  checkPerDay: number;
  blessLevel: number; petMpBase: number; petMpPerLevel: number; faintHp: number;
  expDecay: number; expFloor: number; petExpRate: number;
  spdWobble: number; petAimChance: number; summonMax: number; counterPower: number; petAttackPower: number;
}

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
  forgeRates: number[]; // index = target level (1-based), rate 0..1
  synthRates: Record<Quality, number>;
  pets: Record<string, PetDef>;
  petEvolutions: PetEvolution[];
  sets: Record<string, SetDef>;
  avatars: { id: string; emoji: string; name: string }[];
  plans: { id: string; name: string; days: number; price: string }[];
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
  /** sentences from the bank that use this word (more contexts for the in-sentence questions) */
  ctx: string[];
}
/** one chunk of a sentence with its meaning, and the word-bank entry it belongs to ('' = none) */
export interface Gloss { en: string; zh: string; word: string }
export interface SentenceDef { id: string; kind: 'sentence'; en: string; zh: string; chunks: string[]; blank: number; requires: string[]; order: number; band: string; core: boolean; gloss: Gloss[] }
export interface GrammarDef {
  id: string; kind: 'grammar'; title: string; explain: string; examples: string[]; wrongs: string[];
  choices: { q: string; options: string[]; answer: string }[];
  make: { zh: string; chunks: string[]; extra: string[] }[];
  requires: string[]; order: number; band: string; core: boolean;
}
export type KnowledgeDef = WordDef | SentenceDef | GrammarDef;
export interface Knowledge { bands: BandDef[]; words: WordDef[]; sentences: SentenceDef[]; grammar: GrammarDef[] }

/* ---- regions ---- */
export interface Intent { kind: 'attack' | 'charge' | 'defend' | 'status' | 'heal' | 'summon' | 'howl'; skill?: string; power: number; weight: number; value?: number; summon?: string; phase?: number }
export interface MonsterDef {
  id: string; name: string; emoji: string; element: Element; level: number;
  stats: Stats; res: Stats; intents: Intent[]; drops: { item: string; rate: number; min?: number; max?: number }[];
  exp: number; gold: number; boss: boolean; phase2At: number; desc: string;
}
export interface BattleDef { id: string; name: string; waves: string[][]; recLevel: number; recRank: string; tutorial: string; firstReward: Reward; reward: Reward; repeatable: boolean; field: boolean }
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
  chapters: ChapterDef[]; monsters: Record<string, MonsterDef>; battles: Record<string, BattleDef>;
  npcs: Record<string, NpcDef>; quests: Record<string, QuestDef>; commissions: { id: string; target: string; min: number; max: number; reward: Reward }[];
  equipment: Record<string, EquipDef>; items: Record<string, ItemDef>;
  ink: unknown; voices: Record<string, string>;
  /** the story's VARs (except hero): remembered between chapters, so a choice can change later chapters */
  inkVars: string[];
  explores: Record<string, ExploreDef>;
}
export interface Manifest { version: string; regions: { id: string; version: string; url: string; size: number }[]; knowledgeVersion: string }
