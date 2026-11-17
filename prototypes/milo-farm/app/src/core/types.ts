/* Shape of public/content/<unit>.json, produced by tools/build-content.mjs from the Excel workbook and Ink file. */

export interface Word { art: string; zh: string; sound: string; intro: string }
export interface Stats { hp: number; atk: number; def: number }
export interface Pet {
  /** pet id; for an ordinary pet also the word it stands for */
  word: string;
  /** the vocabulary this pet stands for (a fusion pet has two) */
  words: string[];
  name: string;
  /** emoji shown when there is no Spine form or sprite */
  art: string;
  /** level (0-based) whose clear adopts this pet; null = only obtainable by fusion */
  unlockLevel: number | null;
  type: string;
  base: Stats;
  learnset: { level: number; move: string }[];
  /** optional sprite sheet from an asset pack (content-src/sprites/<file>) */
  sprite?: string; frameW?: number; frameH?: number; idleFrames?: number;
  /** Spine forms by evolution stage (forms sheet ids, first form from pets.form, then evolvesTo) */
  forms?: string[];
}
export type PetAct = 'idle' | 'happy' | 'attack' | 'hit';
/** a Spine character in assets/spine/<id>/ */
export interface Form {
  id: string; name: string; zh: string; evolvesTo: string | null;
  skeleton: string; atlas: string; skin: string | null; scale: number;
  anims: Record<PetAct, string | null>; animations: string[];
}
export interface Stage { title: string; prefix: string; level: number; memory: number }
export interface TypeInfo { zh: string; color: number; emoji: string; strong: string[]; weak: string[] }
export type MoveEffect = 'boost' | 'combo' | 'shield' | 'heal';
export interface Move {
  name: string; zh: string; type: string; power: number;
  effect: MoveEffect | null; value: number; emoji: string; icon: string | null; desc: string;
}
export interface Growth {
  startLevel: number; maxLevel: number; xpBase: number; xpStep: number;
  hpPerLevel: number; atkPerLevel: number; defPerLevel: number; stageBonus: number; maxMoves: number;
  damageScale: number; enemyDamageScale: number; strong: number; weak: number; ownWordBonus: number; comboStep: number; comboMax: number;
  xpPerEnemyLevel: number; xpPerReview: number; xpPerPractice: number;
  coinsPerStar: number; coinsPerReview: number; wildCoins: number; wildCoinsPerLevel: number; wildDropChance: number; wildDrop?: string;
  repeatTrainerShare: number;
}
export type ItemKind = 'heal' | 'xp' | 'material' | 'hat';
export interface Item { name: string; zh: string; kind: ItemKind; price: number; value: number; emoji: string; desc: string }
export interface ItemCount { id: string; n: number }
export interface Recipe { result: string; a: string; b: string; minLevel: number; coins: number; items: ItemCount[]; level: number }
export interface Zone {
  id: string; name: string; zh: string; emoji: string;
  /** first and last level index (0-based) */
  levels: [number, number];
  wild: string[]; wildLevel: [number, number]; gym: string | null;
}
export interface Trainer {
  name: string; zh: string; emoji: string; team: { pet: string; level: number }[];
  coins: number; items: ItemCount[]; lines: { intro: string; win: string; lose: string };
}
export interface MemoryLevel { level: number; minStability: number; label: string }
export interface ReviewConfig {
  desiredRetention: number; maximumIntervalDays: number; firstReviewAfterDays: number;
  dustDue: number; dustPractice: number; maxWords: number;
}
export interface InkLine { kind: 'line'; voice: string; text: string; tags: Record<string, string | true> }
export interface InkChoice { kind: 'choice'; options: string[]; answer: string }
export type Beat = InkLine | InkChoice;

export type Step =
  | { type: 'story'; ink: string; beats: Beat[] }
  | { type: 'dialog'; ink: string; beats: Beat[] }
  | { type: 'doors'; hidden: string[] }
  | { type: 'listen'; answer: string; options: string[] }
  | { type: 'catch'; rounds: string[]; pool: string[] }
  | { type: 'match'; words: string[] }
  | { type: 'spell'; word: string; extra: string; feed?: boolean }
  | { type: 'order'; words: string[]; zh: string; art: string }
  | { type: 'speak'; word: string; en: string };

/** steps used inside a review session carry the word being reviewed */
export type ReviewStep = Step & { review?: string };

export interface Level { title: string; zh: string; icon: string; steps: Step[] }
export interface Unit {
  id: string; title: string; subtitle: string; voices: Record<string, string>;
  words: Record<string, Word>; pets: Pet[]; forms: Record<string, Form>; stages: Stage[];
  memory: MemoryLevel[]; review: ReviewConfig; levels: Level[];
  types: Record<string, TypeInfo>; moves: Record<string, Move>; growth: Growth; items: Record<string, Item>;
  recipes: Recipe[]; zones: Zone[]; trainers: Record<string, Trainer>;
  speech: { text: string; voice: string }[];
}
