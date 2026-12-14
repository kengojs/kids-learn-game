/* Forge and gear making (GDD §7; equipment 3.0, design/skills-equipment-v3.md §3, §8). Probabilities and costs come
   from the tables and the Rng is injected, so tests can check the rates.
   A piece has two layers of extra attributes:
   - 词条 (affixes): set when it drops, `qualities.affixes` of them (white 0 … red 5) from cfg.affixPool; the same
     attribute may come twice; they never change;
   - 洗练 (rerolls): `qualities.rerolls` of them (white 0 … red 4) from cfg.rerollPool, no attribute twice (an element
     family dmg_* / pen_* counts as one); washed in the forge, up to `qualities.lockMax` kept, each lock costs ×(1 + k).
   And green and better pieces carry one 方向线 (`dir`, §4, §5): 1–2 fixed rows of a theme (暴连, 风火雷, 治护 …), picked
   for 60 % of pieces from the hero's loadout schools; its attributes come ×3 as often in a wash. A dropped piece has
   its own level (`level`: the monster's ± cfg.dropLevelSpread) for its lines, its costs and the level to wear it.
   Enhance has no ceiling and no pity, and it never breaks a piece: a failed try up to +enhanceSafeLevel changes
   nothing, above that the piece drops enhanceFailDrop levels. Salvage turns a green or better piece into 洗练石;
   white drops sell themselves (adventure.ts). Monster drops come with a random +N (dropEquip). */
import { cfg, G } from '../data/content';
import type { AffixDef, DirLineDef, Quality, SetAffixDef, Slot } from '../data/types';
import { addItem, itemCount, nextUid, type EquipAffix, type EquipInstance, type SaveData } from '../progress/save';
import { makeRng, type Rng } from '../rng';
import { featureOpen, featureLockText } from '../progress/features';
import { SLOTS } from '../stats/stats';

export const QUALITIES: Quality[] = ['white', 'green', 'blue', 'purple', 'orange', 'red', 'set'];
const qIndex = (q: Quality) => QUALITIES.indexOf(q);
const qDef = (q: Quality) => G().common.qualities.find(x => x.id === q)!;

/** 锻造 is open: its storybook is finished (GDD §2.4, progress/features.ts; saves that had it keep it) */
export const forgeUnlocked = (save: SaveData) => featureOpen(save, 'forge');

/* ---- making a piece ---- */
/** a base whose stats never change: a boss legendary (effect or special), or a PvP piece */
const isFixed = (base: string) => { const d = G().common.equipment[base]; return !!d.effectId || !!d.pvp || Object.keys(d.special ?? {}).length > 0; };
/** a piece's level (装备等级, §4): its own drop level, else its base's. Its lines, enhance / wash / salvage costs, sell
 *  price and the level needed to wear it all go by it (user 2026-12-14: one level). */
export const pieceLevel = (e: Pick<EquipInstance, 'base' | 'level'>) => e.level ?? G().common.equipment[e.base]?.level ?? 1;
/** a dropped piece's level: `level` ± cfg.dropLevelSpread, at least 1 and never above `cap` (a 地宫 floor's level) */
export function dropLevel(level: number, rng: Rng, cap = Infinity) {
  const d = Math.round(cfg().dropLevelSpread ?? 0);
  return Math.max(1, Math.min(cap, Math.round(level) + (d ? rng.int(-d, d) : 0)));
}
/** a new piece: its 方向线 (green and better), its colour's affixes and reroll layer (none for sets, legendaries and
 *  PvP pieces) and maybe gem sockets. `plain` (starter weapon, shop) = none of those lines; `level` = its own level
 *  (a drop), else its base's. The line follows `save`'s loadout (pickDirLine).
 *  @example const e = newEquip(S(), 'wood_wand', 'blue', rng) // a line, 2 affixes, 2 rerolls */
export function newEquip(save: SaveData, base: string, quality: Quality, rng: Rng, opts: { plain?: boolean; level?: number; boss?: boolean } = {}): EquipInstance {
  const def = G().common.equipment[base];
  const e: EquipInstance = { uid: nextUid('e'), base, quality, enhance: 0, affixes: [], rerolls: [] };
  if (opts.level !== undefined && opts.level !== def.level) e.level = opts.level;
  if (!opts.plain && quality !== 'set' && !isFixed(base)) {
    if (hasDirLine(quality)) e.dir = rollDir(e, save.skills?.loadout ?? [], rng);
    e.affixes = rollAffixes(e, rng); e.rerolls = rollRerolls(e, rng);
    const set = rollSet(e, rng, !!opts.boss);
    if (set) e.set = set;
  }
  if (!def.effectId) e.sockets = rollSockets(quality, rng);
  return e;
}
export function rollSockets(quality: Quality, rng: Rng) {
  const rule = cfg().gemSlotsByQuality?.[quality];
  if (!rule || !rng.chance(rule.chance)) return [];
  return Array.from({ length: rng.int(rule.min, rule.max) }, () => null);
}
/** how many affixes a piece of this colour has (qualities.affixes) */
export const affixCap = (q: Quality) => Number(qDef(q).affixes ?? 0);
/** how many reroll lines a piece of this colour has (qualities.rerolls) */
export const rerollCap = (q: Quality) => Number(qDef(q).rerolls ?? 0);
/** the most reroll lines a piece of this colour can keep locked (qualities.lockMax) */
export const lockCap = (q: Quality) => Number(qDef(q).lockMax ?? 0);
/** a piece a monster drops (GDD §7.1): a new piece of `level` (dropLevel) with a random +N (cfg.dropEnhance weights) */
export function dropEquip(save: SaveData, base: string, quality: Quality, rng: Rng, level?: number, boss = false): EquipInstance {
  const e = newEquip(save, base, quality, rng, { level, boss });
  e.enhance = Number(rng.weighted(Object.entries(cfg().dropEnhance).map(([lv, weight]) => ({ lv, weight }))).lv);
  return e;
}

/* ---- affixes and rerolls ---- */
/** the element family of dmg_x / res_x / pen_x, so seven 元素伤害 count as one attribute */
const familyOf = (attr: string) => (/^(dmg|res|pen)_[a-z]+$/.test(attr) ? attr.split('_')[0] : null);
/** one row of the affix table for `attr` at `level`: the top cfg.affixTierWindow tiers the level reaches, by weight */
function tierRows(attr: string, level: number) {
  const c = cfg(), reached = c.affixTierLevels.filter(L => L <= level).length || 1, low = reached - (c.affixTierWindow ?? 2) + 1;
  const rows = G().common.affixes.filter(a => a.attr === attr && Number(a.levelMin ?? 1) <= level && Number(a.tier ?? 1) >= low);
  return rows;
}
function tierRow(attr: string, level: number, rng: Rng): AffixDef | null {
  const rows = tierRows(attr, level);
  return rows.length ? rng.weighted(rows) : null;
}

function triggerValue(attr: string, quality: Quality, level: number, spread: number) {
  const rr = cfg().rerollRate;
  const slope = rr.perLevel * (rr.coef[quality] ?? 0) * (rr.half.includes(attr) ? 0.5 : 1) * spread;
  const floor = rr.floor[quality] ?? rr.min;
  return rateFloor(Math.round(Math.max(level * slope, floor + (level - 1) * slope * rr.earlyGrowth) * 1000) / 1000);
}

export function lineRange(e: EquipInstance, id: string) {
  const level = pieceLevel(e), c = cfg();
  if (isRateAttr(id)) return c.rerollRate.spread.map(x => triggerValue(id, e.quality, level, x));
  const rows = tierRows(id, level);
  if (!rows.length) return [];
  const pct = G().common.attributes.find(a => a.id === id)?.kind === 'percent';
  return [Math.min(...rows.map(r => r.min)), Math.max(...rows.map(r => r.max))].map(x => {
    const v = x * (1 + c.affixQualityStep * qIndex(e.quality));
    return pct ? Math.round(v * 1000) / 1000 : Math.max(1, Math.round(v));
  });
}
/** a trigger-rate line is never below cfg.rerollRate.min (3 %, user 2026-12-14: low-level lines were 0.5 %) */
export const rateFloor = (v: number) => Math.max(cfg().rerollRate.min, v);
/** the attribute uses the §5 rate scale (cfg.rerollRate attrs or half) */
export const isRateAttr = (attr: string) => { const rr = cfg().rerollRate; return !!rr && (rr.attrs.includes(attr) || rr.half.includes(attr)); };
/** one line of attribute `attr` on a `quality` piece of `level`: the tier rows × (1 + affixQualityStep × colour), or
 *  for the trigger rates (cfg.rerollRate.attrs; 全抗 at half) level × perLevel × the colour's coefficient × spread,
 *  at least rerollRate.min (3 %, half-scale ones too).
 *  Names come from one random pick of the attribute's 10 prefixes and 10 suffixes (affix_names). */
export function rollLine(attr: string, quality: Quality, level: number, rng: Rng): EquipAffix | null {
  const c = cfg(), rr = c.rerollRate, names = G().common.affixNames?.[attr];
  const prefix = names?.prefixes.length ? rng.pick(names.prefixes) : '', suffix = names?.suffixes.length ? rng.pick(names.suffixes) : '';
  if (rr && (rr.attrs.includes(attr) || rr.half.includes(attr))) {
    const [lo, hi] = rr.spread;
    return { attr, value: triggerValue(attr, quality, level, lo + rng() * (hi - lo)), prefix, suffix };
  }
  const row = tierRow(attr, level, rng);
  if (!row) return null;
  const raw = (row.min + rng() * (row.max - row.min)) * (1 + c.affixQualityStep * qIndex(quality));
  const pct = G().common.attributes.find(x => x.id === attr)?.kind === 'percent';
  return { attr, value: pct ? Math.round(raw * 1000) / 1000 : Math.max(1, Math.round(raw)), tier: Number(row.tier ?? 1),
    prefix: prefix || row.prefix || '', suffix: suffix || row.suffix || '' };
}
/** an affix-pool attribute for this slot: the slot's own ones weigh 1, the rest cfg.affixOffSlotWeight */
function pickAffixAttr(slot: Slot, level: number, rng: Rng) {
  const pool = cfg().affixPool.map(attr => {
    const rows = G().common.affixes.filter(a => a.attr === attr && Number(a.levelMin ?? 1) <= level);
    const own = rows.some(a => a.slots.includes('*') || a.slots.includes(slot));
    return { attr, weight: rows.length ? (own ? 1 : cfg().affixOffSlotWeight ?? 0) : 0 };
  }).filter(x => x.weight > 0);
  return pool.length ? rng.weighted(pool).attr : null;
}
/** a piece's affixes: affixCap(quality) lines from cfg.affixPool (the same attribute may repeat) */
export function rollAffixes(e: Pick<EquipInstance, 'base' | 'quality' | 'level'>, rng: Rng): EquipAffix[] {
  const def = G().common.equipment[e.base], level = pieceLevel(e), out: EquipAffix[] = [];
  for (let i = 0; i < affixCap(e.quality); i++) {
    const attr = pickAffixAttr(def.slot, level, rng), line = attr ? rollLine(attr, e.quality, level, rng) : null;
    if (line) out.push(line);
  }
  return out;
}
/** the reroll pool as attributes: dmg_* / pen_* become one element of cfg.rerollElements — one of the 方向线's own
 *  elements when it has some there (`lineAttrs`; 风火雷 → 风, 火 or 雷), else any */
const rerollAttr = (id: string, rng: Rng, lineAttrs: string[] = []) => {
  if (!id.endsWith('*')) return id;
  const els = cfg().rerollElements ?? ['fire'];
  const own = lineAttrs.map(a => /^dmg_([a-z]+)$/.exec(a)?.[1]).filter((x): x is string => !!x && els.includes(x));
  return id.replace('*', rng.pick(own.length ? own : els));
};
/** a reroll-pool id is one of the 方向线's attributes (dmg_* matches any dmg_ row of the line) */
const onLine = (id: string, lineAttrs: string[]) => lineAttrs.some(a => a === id || (id.endsWith('*') && a.startsWith(id.slice(0, -1))));
/** one new reroll line, not of an attribute (or element family) in `taken`. The piece's 方向线 attributes (`lineAttrs`)
 *  weigh cfg.dirLine.rerollWeight (×3), the rest 1 (§3). */
export function rollReroll(quality: Quality, level: number, rng: Rng, taken: string[] = [], lineAttrs: string[] = []): EquipAffix | null {
  const fam = (a: string) => familyOf(a) ?? a, used = new Set(taken.map(fam)), w = cfg().dirLine?.rerollWeight ?? 1;
  let pool = cfg().rerollPool.filter(id => !used.has(id.endsWith('*') ? id.slice(0, -2) : fam(id))).map(id => ({ id, weight: onLine(id, lineAttrs) ? w : 1 }));
  while (pool.length) {
    const pick = rng.weighted(pool);
    pool = pool.filter(x => x !== pick);
    const line = rollLine(rerollAttr(pick.id, rng, lineAttrs), quality, level, rng);
    if (line) return { ...line, locked: false };
  }
  return null;
}
/** the attributes of a piece's 方向线 rows */
export const lineAttrsOf = (e: Pick<EquipInstance, 'dir'>) => (e.dir?.rows ?? []).map(r => r.attr);
/** a piece's reroll layer: rerollCap(quality) different lines (its 方向线 attributes more likely) */
export function rollRerolls(e: Pick<EquipInstance, 'base' | 'quality' | 'level' | 'dir'>, rng: Rng): EquipAffix[] {
  const level = pieceLevel(e), out: EquipAffix[] = [];
  for (let i = 0; i < rerollCap(e.quality); i++) { const r = rollReroll(e.quality, level, rng, out.map(x => x.attr), lineAttrsOf(e)); if (r) out.push(r); }
  return out;
}

/* ---- 方向线 (§4, §5) ---- */
/** this colour carries a 方向线: cfg.dirLine.from (green) and better; never the old 套装 colour */
export const hasDirLine = (q: Quality) => q !== 'set' && qIndex(q) >= qIndex(cfg().dirLine?.from ?? 'green');
/** the hero's loadout skills that belong to a school (普通攻击 and pet skills have none) */
const loadoutSchools = (loadout: string[]) => loadout.map(id => G().common.skills[id]).filter(sk => !!sk && !!sk.school && sk.cls !== 'pet' && sk.cls !== '');
/** which 方向线 a new piece gets (§4): with chance cfg.dirLine.loadout, one loadout school skill picked evenly (so each
 *  school counts by its share of the loadout) and then one of the lines that list that school — a magic skill also
 *  sets the line's element when the line has it; otherwise (or with no school skill in the loadout) one of the 13
 *  evenly. */
export function pickDirLine(loadout: string[], rng: Rng): { line: DirLineDef; element?: string } {
  const lines = Object.values(G().common.dirLines), own = loadoutSchools(loadout);
  if (own.length && rng.chance(cfg().dirLine.loadout)) {
    const sk = rng.pick(own), fit = lines.filter(l => l.schools.includes(sk.school));
    if (fit.length) { const line = rng.pick(fit); return { line, element: line.elements.includes(sk.element) ? sk.element : undefined }; }
  }
  return { line: rng.pick(lines) };
}
/** a piece's 方向线: the line and its rows at the piece's colour and level (dmg_* = the picked or a random element of the
 *  line; trigger rates on the §5 scale, the rest on the T rows). The rows carry no names: the line's name is the
 *  piece's prefix (equipmentName). */
export function rollDir(e: Pick<EquipInstance, 'base' | 'quality' | 'level'>, loadout: string[], rng: Rng): NonNullable<EquipInstance['dir']> {
  const { line, element } = pickDirLine(loadout, rng), level = pieceLevel(e);
  const el = line.attrs.includes('dmg_*') ? element ?? rng.pick(line.elements) : '';
  const rows = line.attrs.map(a => rollLine(a === 'dmg_*' ? 'dmg_' + el : a, e.quality, level, rng))
    .filter((r): r is EquipAffix => !!r).map(({ attr, value, tier }) => ({ attr, value, ...(tier ? { tier } : {}) }));
  return { id: line.id, rows };
}
/** save migration 14: a green or better ordinary piece without a 方向线 gets one, picked by the hero's current loadout
 *  (§9) and seeded by its uid, so every read of an un-rewritten save gives the same line */
export function addDirLine(e: EquipInstance, loadout: string[]) {
  const def = G().common.equipment[e.base];
  if (!def || e.dir || !hasDirLine(e.quality) || isFixed(e.base) || e.shop) return;
  e.dir = rollDir(e, loadout, makeRng(uidSeed(e.uid) ^ 0x5bd1e995));
}
/* ---- 套装词条 and legendaries (equipment 3.0 step 5, §6, §7) ---- */
/** the chance a piece of this colour carries a 套装词条: setAffix.rate × bossMul from a boss, at most setAffix.max */
export function setChance(q: Quality, boss = false) {
  const c = cfg().setAffix;
  return c ? Math.min(c.max, (c.rate[q] ?? 0) * (boss ? c.bossMul : 1)) : 0;
}
/** the sets a piece with this 方向线 can carry: those listing the line; on 魔治 an element set only for the line's own element */
export function setsForLine(e: Pick<EquipInstance, 'dir'>): SetAffixDef[] {
  if (!e.dir) return [];
  const els = e.dir.rows.map(r => /^dmg_([a-z]+)$/.exec(r.attr)?.[1]).filter(Boolean);
  return Object.values(G().common.setAffixes ?? {}).filter(s => s.lines.includes(e.dir!.id) && (!s.element || e.dir!.id !== 'magic_heal' || els.includes(s.element)));
}
/** a new piece's 套装词条, or none: rolled by setChance among setsForLine; its row is the set's `attr` at the piece's
 *  level and colour (like a 方向线 row) */
export function rollSet(e: EquipInstance, rng: Rng, boss = false): EquipInstance['set'] | undefined {
  const pool = setsForLine(e);
  if (!pool.length || !rng.chance(setChance(e.quality, boss))) return undefined;
  const set = rng.pick(pool), r = rollLine(set.attr, e.quality, pieceLevel(e), rng);
  return r ? { id: set.id, row: { attr: r.attr, value: r.value, ...(r.tier ? { tier: r.tier } : {}) } } : undefined;
}
/** the legendary of the tier `level` is in (1–10 → tier 1 …), from cfg.legendTiers */
export function legendFor(level: number): string | null {
  const t = cfg().legendTiers ?? [];
  return t[Math.min(t.length, Math.max(1, Math.ceil(level / 10))) - 1] ?? null;
}
/** save migration 17: a removed book legendary becomes the legendary of its tier (same uid, +N kept); when the new one
 *  goes on another slot it comes off and waits in the bag. Returns whether it changed. */
export function reissueLegend(e: EquipInstance, equipped: Record<string, string | null | undefined>) {
  const now = cfg().legacyLegends?.[e.base];
  if (!now || !G().common.equipment[now]) return false;
  e.base = now; e.quality = G().common.equipment[now].quality; delete e.level;
  const slot = G().common.equipment[now].slot;
  for (const [sl, uid] of Object.entries(equipped)) if (uid === e.uid && (sl === 'acc1' || sl === 'acc2' ? 'acc' : sl) !== slot) equipped[sl] = null;
  return true;
}
/** the plain base of `slot` for a piece of `level`: the highest-level white base at or below it (else the lowest) */
export function plainBaseFor(slot: Slot, level: number): string | null {
  const all = Object.values(G().common.equipment).filter(d => d.slot === slot && d.quality === 'white' && !d.effectId && !d.pvp && !d.setId && !Object.keys(d.special ?? {}).length)
    .sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1));
  return (all.find(d => d.level <= level) ?? all[all.length - 1])?.id ?? null;
}
/** save migration 16 (user 2026-12-14: the old sets are gone): a removed set piece comes back as an orange plain piece of
 *  its slot at its old level, keeping its uid (so it stays worn), +N and gems, with a new 方向线, affixes and rerolls
 *  (seeded by its uid). A piece whose 方向线 no longer exists gets a new one. Returns whether it changed. */
export function reissueLegacy(e: EquipInstance, loadout: string[]) {
  const old = G().common.legacySetPieces?.[e.base];
  if (old || (e.quality === 'set' && !G().common.equipment[e.base])) {
    const base = plainBaseFor(old?.slot ?? 'body', old?.level ?? 1);
    if (!base) return false;
    e.base = base; e.quality = 'orange';
    const L = old?.level ?? G().common.equipment[base].level;
    if (L !== G().common.equipment[base].level) e.level = L; else delete e.level;
    delete e.dir; e.affixes = []; e.rerolls = [];
    addDirLine(e, loadout); reissueV3(e);
    return true;
  }
  if (e.dir && !G().common.dirLines?.[e.dir.id]) { delete e.dir; addDirLine(e, loadout); return true; }
  return false;
}
/** a 32-bit seed from a uid (FNV-1a) */
function uidSeed(uid: string) {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** save migration 13 (equipment 3.0, user 2026-12-14: 原件重生): the same piece — same base, colour, +N, gems and
 *  place — gets new affixes and a new reroll layer by the new rules. Seeded by its uid, so every read of an
 *  un-rewritten save gives the same lines. Sets, legendaries, PvP and shop pieces keep theirs (they have none to redo). */
export function reissueV3(e: EquipInstance) {
  const def = G().common.equipment[e.base];
  e.rerolls ??= [];
  if (!def || e.quality === 'set' || isFixed(e.base) || e.shop) return;
  const rng = makeRng(uidSeed(e.uid));
  e.affixes = rollAffixes(e, rng); e.rerolls = rollRerolls(e, rng);
}
/** a piece's shown name (GDD §7): set pieces and legendaries keep their own; a piece with a 方向线 is 线名·base (§5);
    other pieces are 前缀 + base + ·后缀, from their two strongest lines by worth (value × the attribute's `score`, so +5%
    crit outranks +12 HP). One line: a prefix only; none: the base name.
 *  @example equipmentName(e) // '暴连·铁盔', or '有力的牧羊杖·迅风' for an older piece with no line */
export function equipmentName(e: EquipInstance) {
  const def = G().common.equipment[e.base], base = def?.name ?? e.base;
  if (e.quality === 'set' || def?.setId || def?.effectId || Object.keys(def?.special ?? {}).length) return base;
  const line = e.dir ? G().common.dirLines?.[e.dir.id] : undefined;
  if (line) return `${line.name}·${base}`;
  const worth = (a: EquipAffix) => Math.abs(a.value) * (G().common.attributes.find(x => x.id === a.attr)?.score ?? 1);
  const [first, second] = [...e.affixes, ...(e.rerolls ?? [])].sort((a, b) => worth(b) - worth(a));
  return `${first?.prefix ?? ''}${base}${second?.suffix ?? ''}`;
}

/* ---- gems ---- */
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
export function enhanceCost(e: Pick<EquipInstance, 'base' | 'quality' | 'enhance' | 'level'>) {
  const target = e.enhance + 1, c = cfg(), lv = Math.max(0, pieceLevel(e) - 1);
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

/* ---- salvage: a green or better piece → 洗练石 (§8) ---- */
/** reroll stones a piece salvages into: max(1, ⌈(1 + perLevel × (L − 1)) × colour × base⌉) (cfg.salvageStones);
 *  a Lv 1 green piece gives 2, a Lv 100 red one ⌈1.99 × 3 × 2⌉ = 12; white pieces cannot be salvaged (0) */
export function stonesFor(e: Pick<EquipInstance, 'base' | 'quality' | 'level'>) {
  const s = cfg().salvageStones, mul = s.quality[e.quality];
  if (!mul) return 0;
  const L = pieceLevel(e);
  return Math.max(1, Math.ceil((1 + s.perLevel * (L - 1)) * mul * s.base - 1e-9));
}
/** Bulk cleanup is restricted to disposable low-quality pieces, including on the server. */
export function bulkEligible(s: SaveData, e: EquipInstance) {
  const d = G().common.equipment[e.base];
  return !!d && ['white', 'green', 'blue'].includes(e.quality) && !e.set && !d.setId && !d.effectId && !d.pvp
    && !Object.keys(d.special ?? {}).length && !e.enhance && !e.favorite && !e.pendingRoll
    && !e.sockets?.some(Boolean) && !e.rerolls?.some(a => a.locked) && !Object.values(s.inventory.equipped).includes(e.uid);
}
export function salvage(save: SaveData, uid: string) {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (Object.values(save.inventory.equipped).includes(uid)) return { ok: false as const, why: '穿在身上的不能分解' };
  if (e.favorite || e.pendingRoll) return { ok: false as const, why: '请先取消收藏或完成洗练选择' };
  const n = stonesFor(e);
  if (!n) return { ok: false as const, why: '白色装备不能分解，可以卖掉' };
  for (const gem of e.sockets ?? []) if (gem) addItem(gem, 1);
  save.inventory.equipment = save.inventory.equipment.filter(x => x.uid !== e.uid);
  for (const s of SLOTS) if (save.inventory.equipped[s] === e.uid) delete save.inventory.equipped[s];
  addItem('reroll_stone', n);
  return { ok: true as const, stones: n, gems: (e.sockets ?? []).filter((x): x is string => !!x) };
}

/* ---- reroll (洗练) ---- */
/** gold and reroll stones for one reroll (§3): each locked line adds one more share (× (1 + k)), and it grows with
   the piece's level and quality. A Lv 1 green piece with no lock costs 200 gold and 1 stone; a Lv 51 orange one with
   2 locks costs 200 × 3 × 3 × 3 = 5400 gold and ⌈3 × 1.5 × 2⌉ = 9 stones. */
export function rerollCost(e: Pick<EquipInstance, 'base' | 'quality' | 'rerolls' | 'level'>) {
  const c = cfg(), mul = 1 + (e.rerolls ?? []).filter(a => a.locked).length, lv = Math.max(0, pieceLevel(e) - 1);
  const gold = c.rerollGold * mul * (1 + c.rerollGoldPerLevel * lv) * (c.rerollQualityMul[e.quality] ?? 1);
  const stones = mul * (1 + c.rerollStonePerLevel * lv) * (c.rerollStoneQualityMul[e.quality] ?? 1);
  return { gold: Math.round(gold), stones: Math.ceil(stones - 1e-9) };
}
/** lock or unlock reroll line `index`; at most lockCap(quality) locked */
export function setLock(save: SaveData, uid: string, index: number, locked: boolean) {
  const e = save.inventory.equipment.find(x => x.uid === uid), line = e?.rerolls?.[index];
  if (e?.pendingRoll) return { ok: false as const, why: '请先完成洗练选择' };
  if (!e || !line) return { ok: false as const, why: '没有这条洗练属性' };
  if (locked && !line.locked && e.rerolls!.filter(a => a.locked).length >= lockCap(e.quality)) {
    return { ok: false as const, why: lockCap(e.quality) ? `${qDef(e.quality).name}色装备最多锁 ${lockCap(e.quality)} 条` : `${qDef(e.quality).name}色装备不能锁` };
  }
  line.locked = locked;
  return { ok: true as const, locked };
}
export function reroll(save: SaveData, uid: string, rng: Rng) {
  const e = save.inventory.equipment.find(x => x.uid === uid);
  if (!e) return { ok: false as const, why: '找不到这件装备' };
  if (!forgeUnlocked(save)) return { ok: false as const, why: featureLockText('forge') };
  if (G().common.equipment[e.base]?.pvp) return { ok: false as const, why: 'PvP 装备的属性是固定的，不能洗练' };
  if (!e.rerolls?.length) return { ok: false as const, why: e.quality === 'white' ? '白色装备没有洗练属性' : '这件装备没有洗练属性' };
  if (e.rerolls.every(a => a.locked)) return { ok: false as const, why: '全部锁住了，没有可以洗的属性' };
  const cost = rerollCost(e);
  if (save.currencies.gold < cost.gold) return { ok: false as const, why: '金币不够' };
  if (itemCount('reroll_stone') < cost.stones) return { ok: false as const, why: '洗练石不够' };
  save.currencies.gold -= cost.gold; addItem('reroll_stone', -cost.stones);
  const level = pieceLevel(e), own = lineAttrsOf(e);
  // no attribute twice: new lines avoid the locked ones and each other; the 方向线's attributes come ×3 as often
  const taken = e.rerolls.filter(x => x.locked).map(x => x.attr);
  e.rerolls = e.rerolls.map(a => {
    if (a.locked) return a;
    const n = rollReroll(e.quality, level, rng, taken, own) ?? a;
    taken.push(n.attr);
    return n;
  });
  return { ok: true as const };
}

/** a set piece for this level and slot — none drop since equipment 3.0 (cfg.setDropRate / setBossDropRate 0, user
 *  2026-12-14); the new 套装词条 come in a later step (§6). Kept so the drop code stays in one place. */
export function dropSetEquip(save: SaveData, level: number, slot: Slot, rng: Rng, boss = false): EquipInstance | null {
  const rate = boss ? cfg().setBossDropRate : cfg().setDropRate;
  if (!(rate > 0) || !rng.chance(rate)) return null;
  const span = cfg().setSeriesLevelSpan || 10, series = Math.max(1, Math.min(10, Math.ceil(Math.max(1, level) / span)));
  const pool = Object.values(G().common.sets).filter(s => s.level === (series - 1) * span + 1);
  if (!pool.length) return null;
  const set = rng.pick(pool), base = rng.pick(set.pieces.filter(id => G().common.equipment[id]?.slot === slot));
  return base ? newEquip(save, base, 'set', rng) : null;
}

/** what makes a piece special: a boss relic (传说, with a play effect) or a series set piece (套装); plain gear: null */
export function specialKind(e: EquipInstance): 'legend' | 'set' | null {
  const def = G().common.equipment[e.base];
  return def?.effectId ? 'legend' : def?.setId ? 'set' : null;
}
