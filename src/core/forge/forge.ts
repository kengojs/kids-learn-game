/* Forge (GDD §7): enhance, reroll, salvage and synthesis. Probabilities and costs come from the tables and the Rng
   is injected, so tests can check the rates. Enhance has no ceiling and no pity, and it never breaks a piece: a
   failed try up to +enhanceSafeLevel changes nothing, above that the piece drops enhanceFailDrop levels.
   Shards (for synthesis) come from salvaging pieces the child no longer wants. Monster drops come with a random +N
   (dropEquip); every new piece gets a random base-stat shape and a random number of affixes (newEquip). */
import { cfg, G } from '../data/content';
import type { AffixDef, Quality, Slot, Stats } from '../data/types';
import { addItem, itemCount, nextUid, type EquipInstance, type SaveData } from '../progress/save';
import type { Rng } from '../rng';
import { featureOpen, featureLockText } from '../progress/features';
import { SLOTS, weaponType } from '../stats/stats';

export const QUALITIES: Quality[] = ['white', 'green', 'blue', 'purple', 'orange', 'red', 'set'];
const qIndex = (q: Quality) => QUALITIES.indexOf(q);
const qDef = (q: Quality) => G().common.qualities.find(x => x.id === q)!;

/** 锻造 is open: its storybook is finished (GDD §2.4, progress/features.ts; saves that had it keep it) */
export const forgeUnlocked = (save: SaveData) => featureOpen(save, 'forge');

/* ---- making a piece ---- */
/** one multiplier per stat key, uniform in [lo, hi], kept to 2 decimals */
export function rollStats(stats: Stats, [lo, hi]: [number, number], rng: Rng) {
  return Object.fromEntries(Object.keys(stats).map(k => [k, Math.round((lo + rng() * (hi - lo)) * 100) / 100]));
}
/** a new piece (GDD §7.1): its own base-stat roll (cfg.equipRoll), a random base-stat shape (rollShape) and the colour's
 *  random number of affixes (qualities.affixes – affixMax). Sets, legendaries and PvP pieces keep their base's shape
 *  (sets and relics with a play effect get no affixes either);
 *  `plain` (starter weapon, shop) = no shape and no affixes. */
export function newEquip(save: SaveData, base: string, quality: Quality, rng: Rng, opts: { plain?: boolean } = {}): EquipInstance {
  const def = G().common.equipment[base], noAffix = quality === 'set' || !!def.effectId;
  const e: EquipInstance = { uid: nextUid('e'), base, quality, enhance: 0, affixes: [], roll: rollStats(def.stats, cfg().equipRoll, rng) };
  if (!opts.plain && !isFixed(base)) e.lean = def.slot === 'weapon' ? weaponLean(base) : rng.chance(cfg().equipLeanOwn ?? 0.7) ? heroLean(save) : otherLean(heroLean(save));
  if (!opts.plain && quality !== 'set' && !isFixed(base)) rollShape(e, rng);
  if (!opts.plain && !noAffix) e.affixes = rollAffixes(e, rng);
  if (!def.effectId) e.sockets = rollSockets(quality, rng);
  return e;
}
export function rollSockets(quality: Quality, rng: Rng) {
  const rule = cfg().gemSlotsByQuality?.[quality];
  if (!rule || !rng.chance(rule.chance)) return [];
  return Array.from({ length: rng.int(rule.min, rule.max) }, () => null);
}
/* ---- 物理 / 魔法 (2026-12-12, user: physical pieces roll physical stats, magic ones magic stats) ---- */
export type Lean = 'phys' | 'spell';
/** a weapon's side: a staff is magic, every other weapon physical */
export const weaponLean = (base: string): Lean => ((G().common.equipment[base]?.wtype || 'staff') === 'staff' ? 'spell' : 'phys');
/** the hero's side, by the weapon in hand (no weapon = a little mage) */
export const heroLean = (save: SaveData): Lean => (weaponType(save) === 'staff' ? 'spell' : 'phys');
const otherLean = (l: Lean): Lean => (l === 'phys' ? 'spell' : 'phys');
/** a piece's side: its own, else a weapon's type; undefined = an older armour piece (rolls both) */
export function pieceLean(e: Pick<EquipInstance, 'base' | 'lean'>): Lean | undefined {
  if (e.lean) return e.lean;
  return G().common.equipment[e.base]?.slot === 'weapon' ? weaponLean(e.base) : undefined;
}
/** the attributes that make each side strong: weighed affixLeanCoreMul when a piece of that side rolls */
const LEAN_CORE: Record<Lean, string[]> = {
  phys: ['patk', 'crit_rate', 'crit_dmg', 'combo_rate', 'pierce_rate', 'pierce_depth', 'splash_rate', 'splash_dmg', 'lifesteal', 'counter_rate'],
  spell: ['matk', 'mp', 'spell_crit_rate', 'spell_crit_dmg', 'spell_combo_rate', 'mp_regen', 'dmg_fire', 'dmg_water', 'dmg_thunder', 'dmg_wind', 'dmg_earth', 'dmg_light', 'dmg_dark'],
};
/** the shown name of a side */
export const LEAN_NAME: Record<Lean, string> = { phys: '物理', spell: '魔法' };
/** the element families: seven attributes that count as one when affixes are drawn */
const familyOf = (attr: string) => (/^(dmg|res|pen)_(fire|water|thunder|wind|earth|light|dark)$/.test(attr) ? attr.split('_')[0] : null);

/** a base whose stats never change: a boss legendary (effect or special), or a PvP piece */
const isFixed = (base: string) => { const d = G().common.equipment[base]; return !!d.effectId || !!d.pvp || Object.keys(d.special ?? {}).length > 0; };
/** the random base-stat shape (GDD §7.1): equipShapeCut of the piece's main-stat budget (points × equipShapeWeights) goes
 *  into 1 other base stat (2 with equipShapeSecondChance) the base does not have; never one its weapon type cannot use */
export function rollShape(e: EquipInstance, rng: Rng) {
  const c = cfg(), W = c.equipShapeWeights, def = G().common.equipment[e.base];
  const main = Object.keys(def.stats).filter(k => W[k] !== undefined && def.stats[k] > 0);
  if (!main.length) return;
  const budget = main.reduce((sum, k) => sum + def.stats[k] * (e.roll?.[k] ?? 1) * W[k], 0);
  const off = offUseAttrs(e.base, pieceLean(e)), pool = Object.keys(W).filter(k => !main.includes(k) && !off.includes(k));
  // never 物攻 and 魔攻 together: a piece's extra attack is one kind
  const ATK = ['patk', 'matk'], order = rng.shuffle(pool), first = order[0];
  const picks = first === undefined ? [] : [first, ...(rng.chance(c.equipShapeSecondChance) ? order.slice(1).filter(k => !(ATK.includes(k) && ATK.includes(first))).slice(0, 1) : [])];
  if (!picks.length) return;
  const [lo, hi] = c.equipShapeCut, cut = Math.round((lo + rng() * (hi - lo)) * 100) / 100;
  const split = picks.length === 2 ? 0.3 + rng() * 0.4 : 1;
  e.cut = cut;
  e.extra = Object.fromEntries(picks.map((k, i) => [k, Math.max(1, Math.round(budget * cut * (i ? 1 - split : split) / W[k]))]));
}
/** the most affixes a new piece of this quality can have (qualities.affixMax) */
export const affixCap = (q: Quality) => Number(qDef(q).affixMax ?? qDef(q).affixes);
/** a piece a monster drops (GDD §7.1): a new piece with a random +N (cfg.dropEnhance weights) */
export function dropEquip(save: SaveData, base: string, quality: Quality, rng: Rng): EquipInstance {
  const e = newEquip(save, base, quality, rng);
  e.enhance = Number(rng.weighted(Object.entries(cfg().dropEnhance).map(([lv, weight]) => ({ lv, weight }))).lv);
  return e;
}

/* ---- affixes ---- */
/** the attributes a base never rolls as affixes (GDD §5.3): a staff skips the physical-only ones (物理暴击 …), every other
 *  weapon the spell-only ones (法术暴击, 穿透 …); armour and accessories roll both. Read from the attributes table's `use`. */
export function offUseAttrs(base?: string, lean?: Lean): string[] {
  const d = base ? G().common.equipment[base] : undefined;
  const side = lean ?? (d?.slot === 'weapon' ? weaponLean(base!) : undefined);
  if (!side) return [];
  const skip = side === 'spell' ? 'phys' : 'spell';
  // a physical piece also never rolls 魔力 / 魔力回复 / 元素伤害 / 穿透; a magic one never 物理攻击
  const extra = side === 'phys' ? ['mp', 'mp_regen', 'dmg_fire', 'dmg_water', 'dmg_thunder', 'dmg_wind', 'dmg_earth', 'dmg_light', 'dmg_dark'] : ['patk'];
  return [...G().common.attributes.filter(a => a.use === skip).map(a => a.id), ...extra];
}
/** one random affix (GDD §7.1): any attribute on any slot — the slot's own ones (affix slots) weigh 1, the rest
 *  cfg.affixOffSlotWeight; only the top cfg.affixTierWindow tiers the level reaches, except an elite affix (from
 *  cfg.affixEliteFrom, chance affixEliteChance) one tier above them (at the top tier already: its best number);
 *  the name words are one random pick of the attribute's 10 prefixes and 10 suffixes (affix_names) */
export function rollAffix(slot: Slot, quality: Quality, rng: Rng, exclude: string[] = [], level = 1, base?: string, lean?: Lean) {
  const c = cfg();
  const side = lean ?? (base && G().common.equipment[base]?.slot === 'weapon' ? weaponLean(base) : undefined);
  exclude = [...exclude, ...offUseAttrs(base, side)];
  // an element family counts as one attribute (so 7 kinds of 火…暗 伤害 do not crowd out the rest), and a piece's own
  // side's core attributes weigh more: fewer odd pieces nobody can use
  const famN: Record<string, number> = {};
  for (const a of G().common.affixes) { const f = familyOf(a.attr); if (f) famN[f + ':' + a.tier] = (famN[f + ':' + a.tier] ?? 0) + 1; }
  const attrW = (a: AffixDef) => { const f = familyOf(a.attr); return f ? (c.affixFamilyWeight ?? 1.5) / Math.max(1, famN[f + ':' + a.tier] ?? 7) : 1; };
  const coreW = (attr: string) => (side && LEAN_CORE[side].includes(attr) ? c.affixLeanCoreMul ?? 2.5 : 1);
  const top = c.affixTierLevels.length;
  const reached = c.affixTierLevels.filter(L => L <= level).length || 1, low = reached - (c.affixTierWindow ?? 2) + 1;
  const canElite = quality !== 'set' && qIndex(quality) >= qIndex(c.affixEliteFrom ?? 'purple');
  const elite = canElite && rng.chance(c.affixEliteChance ?? 0), eliteTier = Math.min(top, reached + 1);
  const tierOk = (a: AffixDef) => elite ? Number(a.tier ?? 1) === eliteTier : Number(a.levelMin ?? 1) <= level && Number(a.tier ?? 1) >= low;
  const pool = G().common.affixes.filter(a => !exclude.includes(a.attr) && tierOk(a)).map(a => ({ a,
    weight: a.weight * attrW(a) * coreW(a.attr) * (a.slots.includes('*') || a.slots.includes(slot) ? 1 : c.affixOffSlotWeight ?? 0) })).filter(x => x.weight > 0);
  if (!pool.length) return null;
  const { a } = rng.weighted(pool);
  const roll = elite && reached >= top ? a.max : a.min + rng() * (a.max - a.min);
  const raw = roll * (1 + c.affixQualityStep * qIndex(quality));
  const pct = G().common.attributes.find(x => x.id === a.attr)?.kind === 'percent';
  const tier = Number(a.tier ?? 1), names = G().common.affixNames?.[a.attr];
  const prefix = names?.prefixes.length ? rng.pick(names.prefixes) : a.prefix ?? '';
  const suffix = names?.suffixes.length ? rng.pick(names.suffixes) : a.suffix ?? '';
  return { attr: a.attr, value: pct ? Math.round(raw * 1000) / 1000 : Math.max(1, Math.round(raw)), locked: false, tier, prefix, suffix, ...(elite ? { elite: true } : {}) };
}
export function rollAffixes(e: EquipInstance, rng: Rng) {
  const slot = G().common.equipment[e.base].slot, out: EquipInstance['affixes'] = [], q = qDef(e.quality);
  const n = rng.int(Number(q.affixes), affixCap(e.quality));
  for (let i = 0; i < n; i++) { const a = rollAffix(slot, e.quality, rng, out.map(x => x.attr), G().common.equipment[e.base].level, e.base, pieceLean(e)); if (a) out.push(a); }
  return out;
}
/** a piece's shown name (GDD §7): set pieces and legendaries keep their own; other pieces are 前缀 + base + ·后缀, from
    their two strongest affixes by worth (value × the attribute's `score`, so +5% crit outranks +12 HP). One affix: a
    prefix only; none: the base name.
 *  @example equipmentName(e) // '有力的牧羊杖·迅风' */
export function equipmentName(e: EquipInstance) {
  const def = G().common.equipment[e.base], base = def?.name ?? e.base;
  if (e.quality === 'set' || def?.setId || def?.effectId || Object.keys(def?.special ?? {}).length) return base;
  const worth = (a: EquipInstance['affixes'][number]) => Math.abs(a.value) * (G().common.attributes.find(x => x.id === a.attr)?.score ?? 1);
  const [first, second] = [...e.affixes].sort((a, b) => worth(b) - worth(a));
  return `${first?.prefix ?? ''}${base}${second?.suffix ?? ''}`;
}

export function socketGem(save: SaveData, uid: string, socket: number, gemId: string) {
  const e = save.inventory.equipment.find(x => x.uid === uid), gem = G().common.gems[gemId];
  if (!featureOpen(save, 'socket')) return { ok: false as const, why: featureLockText('socket') };
  if (!e || !gem || itemCount(gemId) < 1) return { ok: false as const, why: '找不到装备或宝石' };
  e.sockets ??= [];
  if (socket < 0 || socket >= e.sockets.length) return { ok: false as const, why: '这个位置没有宝石孔' };
  const old = e.sockets[socket]; if (old) addItem(old, 1);
  addItem(gemId, -1); e.sockets[socket] = gemId;
  return { ok: true as const, removed: old ?? null };
}
export function removeGem(save: SaveData, uid: string, socket: number) {
  const e = save.inventory.equipment.find(x => x.uid === uid), old = e?.sockets?.[socket];
  if (!e || !old) return { ok: false as const, why: '这个孔里没有宝石' };
  addItem(old, 1); e.sockets![socket] = null;
  return { ok: true as const, gem: old };
}
export function mergeGems(save: SaveData, gemId: string) {
  if (!featureOpen(save, 'socket')) return { ok: false as const, why: featureLockText('socket') };
  const gem = G().common.gems[gemId];
  if (!gem || itemCount(gemId) < cfg().gemUpgradeCount) return { ok: false as const, why: `需要 ${cfg().gemUpgradeCount} 颗相同宝石` };
  const next = `${gemId.replace(/_\d+$/, '')}_${gem.level + 1}`;
  if (!G().common.gems[next]) return { ok: false as const, why: '这已经是最高级宝石' };
  addItem(gemId, -cfg().gemUpgradeCount); addItem(next, 1);
  return { ok: true as const, gem: next };
}

/* ---- enhance ---- */
export function enhanceRate(target: number) {
  const t = G().common.forgeRates, c = cfg();
  if (t[target] !== undefined) return t[target];
  const last = t.length - 1;
  return Math.max(c.forgeFloor, t[last] - c.forgeStep * (target - last));
}
/** gold and forge stones for the next enhance (GDD §7.2): more for a higher target, a higher-level piece and a better
   quality. A Lv 1 white piece to +3 costs 60 × 3 = 180 gold and 1 stone; a Lv 51 orange one to +10 costs
   60 × 10 × 3 × 3 = 5400 gold and ⌈10 / 3 × 1.5 × 2.5⌉ = 13 stones. */
export function enhanceCost(e: Pick<EquipInstance, 'base' | 'quality' | 'enhance'>) {
  const target = e.enhance + 1, c = cfg(), lv = Math.max(0, (G().common.equipment[e.base]?.level ?? 1) - 1);
  const gold = c.enhanceGold * target * (1 + c.enhanceGoldPerLevel * lv) * (c.enhanceQualityMul[e.quality] ?? 1);
  const stones = target / c.enhanceStoneEvery * (1 + c.enhanceStonePerLevel * lv) * (c.enhanceStoneQualityMul[e.quality] ?? 1);
  return { gold: Math.round(gold), stones: Math.ceil(stones - 1e-9) };
}
/** the level a failed try leaves the piece at */
export function failLevel(current: number) {
  const c = cfg();
  return current + 1 <= c.enhanceSafeLevel ? current : Math.max(0, current - c.enhanceFailDrop);
}

export type EnhanceResult = { ok: false; why: string } | { ok: true; result: 'success' | 'kept' | 'dropped'; rate: number; level: number };
export function enhance(save: SaveData, uid: string, rng: Rng): EnhanceResult {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (!forgeUnlocked(save)) return { ok: false as const, why: featureLockText('forge') };
  const cost = enhanceCost(e), target = e.enhance + 1;
  if (save.currencies.gold < cost.gold) return { ok: false as const, why: '金币不够' };
  if (itemCount('forge_stone') < cost.stones) return { ok: false as const, why: '强化石不够' };
  save.currencies.gold -= cost.gold;
  addItem('forge_stone', -cost.stones);
  const rate = enhanceRate(target);
  if (rng.chance(rate)) { e.enhance = target; return { ok: true, result: 'success', rate, level: e.enhance }; }
  const to = failLevel(e.enhance), result = to < e.enhance ? 'dropped' : 'kept';
  e.enhance = to;
  return { ok: true, result, rate, level: e.enhance };
}

/* ---- salvage: a piece the child does not want → shards for synthesis ---- */
/** shards of the piece's own colour (GDD §7.5): one plus one more every cfg.salvageLevelStep levels, times the
   colour's salvageQualityMul, and never fewer than the colour's base (qualities.shards). A Lv 1 white piece gives 1;
   a Lv 91 white one 23, a Lv 91 red one ⌈23 × 2.5⌉ = 58. Set pieces give green shards. */
export function shardsFor(e: Pick<EquipInstance, 'base' | 'quality'>) {
  const c = cfg(), byLevel = 1 + Math.floor((G().common.equipment[e.base]?.level ?? 1) / c.salvageLevelStep);
  const base = qDef(e.quality === 'set' ? 'green' : e.quality).shards;
  return Math.max(base, Math.ceil(byLevel * (c.salvageQualityMul[e.quality] ?? 1) - 1e-9));
}
/** shards a synthesis of pieces at these levels needs: cfg.synthShards + one more every cfg.synthLevelStep of their average level */
export function synthShardsFor(levels: number[]) {
  const avg = levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length);
  return cfg().synthShards + Math.floor(avg / cfg().synthLevelStep);
}
export function salvage(save: SaveData, uid: string) {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (Object.values(save.inventory.equipped).includes(uid)) return { ok: false as const, why: '穿在身上的不能分解' };
  const n = shardsFor(e);
  const shardQuality = e.quality === 'set' ? 'green' : e.quality;
  for (const gem of e.sockets ?? []) if (gem) addItem(gem, 1);
  save.inventory.equipment = save.inventory.equipment.filter(x => x.uid !== e.uid);
  for (const s of SLOTS) if (save.inventory.equipped[s] === e.uid) delete save.inventory.equipped[s];
  addItem('shard_' + shardQuality, n);
  return { ok: true as const, shards: n, quality: shardQuality, gems: (e.sockets ?? []).filter((x): x is string => !!x) };
}

/* ---- reroll ---- */
/** gold and reroll stones for one reroll (GDD §7.3): each locked affix doubles it, and it grows with the piece's level
   and quality. A Lv 1 green piece with no lock costs 200 gold and 1 stone; a Lv 51 orange one costs
   200 × 3 × 3 = 1800 gold and ⌈1.5 × 2⌉ = 3 stones. */
export function rerollCost(e: Pick<EquipInstance, 'base' | 'quality' | 'affixes'>) {
  const c = cfg(), mul = Math.pow(2, e.affixes.filter(a => a.locked).length), lv = Math.max(0, (G().common.equipment[e.base]?.level ?? 1) - 1);
  const gold = c.rerollGold * mul * (1 + c.rerollGoldPerLevel * lv) * (c.rerollQualityMul[e.quality] ?? 1);
  const stones = mul * (1 + c.rerollStonePerLevel * lv) * (c.rerollStoneQualityMul[e.quality] ?? 1);
  return { gold: Math.round(gold), stones: Math.ceil(stones - 1e-9) };
}
export function reroll(save: SaveData, uid: string, rng: Rng) {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (!forgeUnlocked(save)) return { ok: false as const, why: featureLockText('forge') };
  if (G().common.equipment[e.base]?.pvp) return { ok: false as const, why: 'PvP 装备的词条是固定的，不能洗练' };
  if (!e.affixes.length) return { ok: false as const, why: '白色装备没有词条' };
  if (e.affixes.every(a => a.locked)) return { ok: false as const, why: '全部锁住了，没有可以洗的词条' };
  const cost = rerollCost(e);
  if (save.currencies.gold < cost.gold) return { ok: false as const, why: '金币不够' };
  if (itemCount('reroll_stone') < cost.stones) return { ok: false as const, why: '洗练石不够' };
  save.currencies.gold -= cost.gold; addItem('reroll_stone', -cost.stones);
  const slot = G().common.equipment[e.base].slot;
  // an older armour piece without a side takes the hero's side now (物理 / 魔法)
  if (!pieceLean(e)) e.lean = heroLean(save);
  // every affix on a piece is a different attribute: new ones avoid the locked ones and each other
  const taken = e.affixes.filter(x => x.locked).map(x => x.attr);
  e.affixes = e.affixes.map(a => {
    if (a.locked) return a;
    const n = rollAffix(slot, e.quality, rng, taken, G().common.equipment[e.base].level, e.base, pieceLean(e)) ?? a;
    taken.push(n.attr);
    return n;
  });
  return { ok: true as const };
}

/** Return a school-prioritized, level-matched set item when the source roll succeeds. */
export function dropSetEquip(save: SaveData, level: number, slot: Slot, rng: Rng, boss = false): EquipInstance | null {
  if (!rng.chance(cfg().setDropRate * (boss ? cfg().setBossDropRate / cfg().setDropRate : 1))) return null;
  const span = cfg().setSeriesLevelSpan || 10;
  const series = Math.max(1, Math.min(10, Math.ceil(Math.max(1, level) / span)));
  const eligible = Object.values(G().common.sets).filter(s => s.level === (series - 1) * span + 1);
  // 2026-12-12 (no classes): the school in the loadout first, else the hero's picked schools, else the weapon's
  // school; a hero who picked no school yet gets any set
  const picked = save.skills.schools ?? [];
  const trained = save.skills.loadout.map(id => G().common.skills[id]?.school).filter(Boolean);
  const chosenSchool = trained.find(id => eligible.some(s => s.school === id));
  const weapon = G().common.equipment[save.inventory.equipment.find(e => e.uid === save.inventory.equipped.weapon)?.base ?? '']?.wtype;
  const weaponSchool = ({ sword:'sword', blade:'blade', hammer:'hammer', bow:'bow' } as Record<string,string>)[weapon ?? ''];
  const selected = picked.length ? chosenSchool : undefined;
  const preferred = eligible.filter(s => selected ? s.school === selected : picked.length ? picked.includes(s.school ?? '') : weaponSchool ? s.school === weaponSchool : true);
  const pool = preferred.length ? preferred : eligible;
  if (!pool.length) return null;
  const set = rng.pick(pool), base = rng.pick(set.pieces.filter(id => G().common.equipment[id]?.slot === slot));
  return base ? newEquip(save, base, 'set', rng) : null;
}

/* ---- synthesis: 3 of one slot + quality + cfg.synthShards shards of that colour → 1 item of the next quality,
   its base no better than the three put in (GDD §7.4) ---- */
export function synthCheck(save: SaveData, uids: string[]) {
  const items = uids.map(u => save.inventory.equipment.find(x => x.uid === u)).filter(Boolean) as EquipInstance[];
  if (items.length !== 3 || new Set(uids).size !== 3) return { ok: false as const, why: '要放 3 件装备' };
  const slot = G().common.equipment[items[0].base].slot, q = items[0].quality;
  if (items.some(i => G().common.equipment[i.base].slot !== slot || i.quality !== q)) return { ok: false as const, why: '3 件要同部位、同品质' };
  if (items.some(i => Object.values(save.inventory.equipped).includes(i.uid))) return { ok: false as const, why: '穿在身上的不能合成' };
  if (items.some(i => G().common.equipment[i.base]?.pvp)) return { ok: false as const, why: 'PvP 装备不能合成' };
  const rate = G().common.synthRates[q];
  if (rate === undefined) return { ok: false as const, why: '这个品质已经是最高了' };
  const shards = synthShardsFor(items.map(i => G().common.equipment[i.base].level));
  if (itemCount('shard_' + q) < shards) return { ok: false as const, why: `还要 ${shards} 个${qDef(q).name}色碎片（分解${qDef(q).name}色装备得到）` };
  return { ok: true as const, slot, quality: q, rate, items, shards };
}
/** how many of the three a failed synthesis loses (cfg.synthLoss, at least one) */
export const synthLost = () => Math.max(1, Math.round(3 * cfg().synthLoss));
export function synthesize(save: SaveData, uids: string[], rng: Rng) {
  const chk = synthCheck(save, uids);
  if (!chk.ok) return chk;
  const levels = chk.items.map(i => G().common.equipment[i.base].level);
  return finishSynth(save, synthBasesFor(chk.slot, levels), QUALITIES[qIndex(chk.quality) + 1], chk.rate, rng, () => {
    save.inventory.equipment = save.inventory.equipment.filter(x => !uids.includes(x.uid));
    addItem('shard_' + chk.quality, -chk.shards);
  }, () => {
    addItem('shard_' + chk.quality, -chk.shards); // a failed try takes the shard too
    const lost = rng.shuffle(uids).slice(0, synthLost()); // the rest come back
    save.inventory.equipment = save.inventory.equipment.filter(x => !lost.includes(x.uid));
    return String(lost.length);
  });
}
/** bases synthesis can make: the slot's ordinary pieces (legendaries only ever drop from their boss) that the hero
   can wear now; if none is low enough, the lowest ones */
export function synthBases(slot: Slot, level = Infinity) {
  const all = Object.values(G().common.equipment).filter(e => e.slot === slot && e.quality === 'white' && !Object.keys(e.special ?? {}).length);
  const fit = all.filter(e => e.level <= level);
  if (fit.length) return fit;
  const low = Math.min(...all.map(e => e.level));
  return all.filter(e => e.level === low);
}
/** the bases three pieces of these levels can make: the slot's ordinary pieces from the lowest input level up to the
   inputs' average level (rounded down), so three cheap pieces make a cheap one; the nearest lower ones if none fit */
export function synthBasesFor(slot: Slot, levels: number[]) {
  const lo = Math.min(...levels), hi = Math.floor(levels.reduce((a, b) => a + b, 0) / levels.length);
  const all = synthBases(slot), fit = all.filter(e => e.level >= lo && e.level <= hi);
  if (fit.length) return fit;
  return synthBases(slot, hi);
}
/** q = the quality of the piece made, picked from `bases` */
function finishSynth(save: SaveData, bases: ReturnType<typeof synthBases>, q: Quality, rate: number, rng: Rng, consume: () => void, lose: () => string) {
  if (rng.chance(rate)) {
    consume();
    const base = rng.pick(bases).id;
    const e = newEquip(save, base, q, rng);
    save.inventory.equipment.push(e);
    return { ok: true as const, success: true, rate, item: e };
  }
  return { ok: true as const, success: false, rate, lost: lose() };
}

/** what makes a piece special: a boss relic (传说, with a play effect) or a series set piece (套装); plain gear: null */
export function specialKind(e: EquipInstance): 'legend' | 'set' | null {
  const def = G().common.equipment[e.base];
  return def?.effectId ? 'legend' : def?.setId ? 'set' : null;
}
