/* Game rules that do not depend on rendering: pets and their levels, stats, moves and evolution; fusion;
   coins, items and the shop; zones, levels and gym trainers. All numbers come from the workbook (U.growth...). */
import type { Unit, Step, Level, Stats, Recipe, Zone, ItemCount } from './types';
import { progress, save, type PetSave } from './save';
import { learn, isDue, memoryLevel, learned } from './memory';

export let U: Unit;
export function setUnit(u: Unit) {
  U = u;
  // v1 saves had stardust and no levels: keep the effort as xp
  for (const [id, st] of Object.entries(progress.pets)) {
    if (!U.pets.some(p => p.word === id)) { delete progress.pets[id]; continue; }
    if (st.level === undefined) { st.level = U.growth.startLevel; st.xp = 0; addXp(id, st.dust ?? 0); }
    delete st.dust;
  }
  progress.coins ??= 0; progress.items ??= {}; progress.trainers ??= {}; progress.team ??= [];
  save();
}

/* ---- pets ---- */
export const word = (w: string) => U.words[w];
export const petOf = (id: string) => U.pets.find(p => p.word === id)!;
export const petState = (id: string): PetSave | null => progress.pets[id] ?? null;
export const ownedPets = () => U.pets.filter(p => progress.pets[p.word]);
const stageOf = (id: string) => petState(id)?.stage ?? 0;

/** the Spine form a pet shows at a stage: its chain's form for that stage, or the last one once the chain runs out */
export function formAt(id: string, stage = stageOf(id)) {
  const ids = petOf(id).forms;
  return ids?.length ? U.forms[ids[Math.min(stage, ids.length - 1)]] ?? null : null;
}
/** a pet's name at a stage: its form's name while the chain lasts, then the stage prefix ("Super ") on the last name */
export function nameAt(id: string, stage = stageOf(id)) {
  const ids = petOf(id).forms ?? [];
  if (stage < ids.length) return U.forms[ids[stage]].name;
  return U.stages[stage].prefix + (ids.length ? U.forms[ids[ids.length - 1]].name : petOf(id).name);
}
export const petName = (id: string) => nameAt(id);
/** "cat" or "cat + dog", with Chinese */
export const petWordsText = (id: string) => petOf(id).words.map(w => `${w} ${word(w).zh}`).join(' + ');
/** a pet's memory level is its weakest word's */
export const petMemory = (id: string) => Math.min(...petOf(id).words.map(memoryLevel));
export const typeOf = (id: string) => U.types[petOf(id).type];

/* ---- levels, xp, stats, moves ---- */
export const xpNeed = (level: number) => U.growth.xpBase + U.growth.xpStep * (level - 1);

/** moves a pet knows at a level: the last maxMoves it has learned */
export function movesAt(id: string, level: number) {
  const known = petOf(id).learnset.filter(l => l.level <= level).map(l => l.move);
  return [...new Set(known)].slice(-U.growth.maxMoves);
}
export function statsAt(id: string, level: number, stage = 0): Stats {
  const b = petOf(id).base, g = U.growth, k = 1 + g.stageBonus * stage;
  return {
    hp: Math.round((b.hp + g.hpPerLevel * (level - 1)) * k),
    atk: Math.round((b.atk + g.atkPerLevel * (level - 1)) * k),
    def: Math.round((b.def + g.defPerLevel * (level - 1)) * k),
  };
}

export interface XpResult { id: string; from: number; to: number; learned: string[] }
/** add xp, levelling up as often as it allows; returns the levels gained and moves learned on the way */
export function addXp(id: string, n: number): XpResult {
  const st = petState(id)!;
  const from = st.level;
  st.xp += Math.max(0, Math.round(n));
  while (st.level < U.growth.maxLevel && st.xp >= xpNeed(st.level)) { st.xp -= xpNeed(st.level); st.level++; }
  if (st.level >= U.growth.maxLevel) st.xp = 0;
  const learned = petOf(id).learnset.filter(l => l.level > from && l.level <= st.level).map(l => l.move);
  save();
  return { id, from, to: st.level, learned };
}

/* ---- evolution: needs a pet level and a memory level ---- */
export const nextStage = (id: string) => U.stages[stageOf(id) + 1] ?? null;
export function canEvolve(id: string) {
  const st = petState(id), nx = nextStage(id);
  return !!st && !!nx && st.level >= nx.level && petMemory(id) >= nx.memory;
}
export function evolve(id: string) {
  if (!canEvolve(id)) return false;
  petState(id)!.stage++; save();
  return true;
}

/* ---- coins and items ---- */
export const coins = () => progress.coins;
export const itemCount = (id: string) => progress.items[id] ?? 0;
export function addCoins(n: number) { progress.coins += Math.round(n); save(); }
export function addItems(list: ItemCount[]) { list.forEach(({ id, n }) => { progress.items[id] = itemCount(id) + n; }); save(); }
export const hasItems = (list: ItemCount[]) => list.every(({ id, n }) => itemCount(id) >= n);
export function useItem(id: string) {
  if (!itemCount(id)) return false;
  progress.items[id]--; save();
  return true;
}
export function canBuy(id: string) {
  const it = U.items[id];
  return progress.coins >= it.price && !(it.kind === 'hat' && itemCount(id) > 0);
}
export function buy(id: string) {
  if (!canBuy(id)) return false;
  progress.coins -= U.items[id].price;
  progress.items[id] = itemCount(id) + 1;
  save();
  return true;
}
export function setHat(id: string, hat: string | null) {
  const st = petState(id);
  if (!st || (hat && !itemCount(hat))) return;
  // a hat is worn by one pet at a time
  if (hat) Object.values(progress.pets).forEach(p => { if (p.hat === hat) delete p.hat; });
  if (hat) st.hat = hat; else delete st.hat;
  save();
}
/** an xp item used on a pet outside battle */
export function feedItem(id: string, item: string) {
  if (U.items[item]?.kind !== 'xp' || !petState(id) || !useItem(item)) return null;
  return addXp(id, U.items[item].value);
}

/* ---- fusion ---- */
export function recipeCheck(r: Recipe) {
  const a = petState(r.a), b = petState(r.b);
  const check = {
    owned: !!petState(r.result),
    haveA: !!a, haveB: !!b,
    levels: !!a && !!b && a.level >= r.minLevel && b.level >= r.minLevel,
    coins: progress.coins >= r.coins,
    items: hasItems(r.items),
  };
  return { ...check, ok: !check.owned && check.haveA && check.haveB && check.levels && check.coins && check.items };
}
export function fuse(r: Recipe) {
  if (!recipeCheck(r).ok) return false;
  progress.coins -= r.coins;
  r.items.forEach(({ id, n }) => { progress.items[id] -= n; });
  progress.pets[r.result] = { stage: 0, level: r.level, xp: 0 };
  save();
  return true;
}

/* ---- words due for review: those of owned pets ---- */
export const ownedWords = () => [...new Set(ownedPets().flatMap(p => p.words))];
export const dueWords = () => ownedWords().filter(isDue);
/** pets that stand for a word (an ordinary pet and any fusion pet made from it) */
export const petsOfWord = (w: string) => ownedPets().filter(p => p.words.includes(w)).map(p => p.word);

/** every word a level's steps use */
export function levelWords(lv: Level) {
  const s = new Set<string>();
  const add = (w?: string) => { if (w && U.words[w]) s.add(w); };
  for (const st of lv.steps as Step[]) {
    if ('answer' in st) add(st.answer);
    if ('word' in st) add(st.word);
    if ('rounds' in st) st.rounds.forEach(add);
    if ('hidden' in st) st.hidden.forEach(add);
    if (st.type === 'match') st.words.forEach(add);
  }
  return [...s];
}

/** after clearing level i with some stars: coins for new stars, learn its words, adopt the pets it unlocks */
export function grantLevel(i: number, stars: number) {
  const gained = Math.max(0, stars - (progress.stars[i] ?? 0));
  progress.stars[i] = Math.max(progress.stars[i] ?? 0, stars);
  const coinsGot = gained * U.growth.coinsPerStar;
  progress.coins += coinsGot;
  const words = levelWords(U.levels[i]).filter(w => !learned(w));
  words.forEach(learn);
  const fresh = U.pets.filter(p => p.unlockLevel === i && !progress.pets[p.word]).map(p => p.word);
  fresh.forEach(id => { progress.pets[id] = { stage: 0, level: U.growth.startLevel, xp: 0 }; });
  save();
  return { words, fresh, coins: coinsGot };
}

/* ---- zones, levels, gyms ---- */
export const zoneIndexOf = (level: number) => Math.max(0, U.zones.findIndex(z => level >= z.levels[0] && level <= z.levels[1]));
export const trainerWins = (id: string) => progress.trainers[id] ?? 0;
export const zoneCleared = (z: Zone) => !z.gym || trainerWins(z.gym) > 0;
export const zoneOpen = (i: number) => i === 0 || zoneCleared(U.zones[i - 1]);
export const levelDone = (i: number) => (progress.stars[i] ?? 0) > 0;
export const levelOpen = (i: number) => zoneOpen(zoneIndexOf(i)) && (i === 0 || levelDone(i - 1));
export const zoneLevels = (z: Zone) => Array.from({ length: z.levels[1] - z.levels[0] + 1 }, (_, k) => z.levels[0] + k);
export const zoneLevelsDone = (z: Zone) => zoneLevels(z).every(levelDone);
/** wild pets show up once the zone's first level is cleared, so there are words to battle with */
export const wildOpen = (i: number) => zoneOpen(i) && levelDone(U.zones[i].levels[0]) && ownedPets().length > 0;
export const gymOpen = (i: number) => zoneOpen(i) && zoneLevelsDone(U.zones[i]);
/** the zone the player is working on: the first one not cleared */
export const currentZone = () => { const i = U.zones.findIndex(z => !zoneCleared(z)); return i < 0 ? U.zones.length - 1 : i; };

export function shuffle<T>(a: T[]): T[] {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const randInt = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));
