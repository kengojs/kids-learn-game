/* Attribute registry and stat totals. Code never hard-codes the list of attributes: it reads the
   `attributes` table, so adding one is a new row there plus a use in whichever formula needs it.
   Hero stacking: level base → rebirth bonus → attribute points → equipment (its own base (pieceBase) × quality × enhance, then affixes) → set bonuses.
   Pet: base + growth × (level − 1) + its own passive (反击 / 连击 / 吸血 …); the pet fights beside the hero. */
import { G, cfg } from '../data/content';
import type { Element, EquipSlot, MonsterDef, SetAffixDef, Stats, WeaponType } from '../data/types';
import { pointBonus, petPointBonus, heroPointGain } from '../progress/points';
import type { EquipInstance, PetInstance, SaveData } from '../progress/save';
import { aptStat, growthRate } from '../progress/pets';

export const ELEMENTS: Element[] = ['fire', 'water', 'thunder', 'wind', 'earth', 'wood', 'light', 'dark'];
export const attr = (id: string) => G().common.attributes.find(a => a.id === id);

export function clampStats(s: Stats): Stats {
  for (const a of G().common.attributes) {
    if (s[a.id] === undefined) s[a.id] = Math.max(0, a.min); // unset = 0 (or the floor, e.g. crit_dmg 1)
    s[a.id] = Math.max(a.min, a.cap === 'none' ? s[a.id] : Math.min(a.cap, s[a.id]));
  }
  return s;
}
export function add(into: Stats, from: Stats, mul = 1) {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v * mul;
  return into;
}

/** 怪物每点的收益 = 玩家每点（体力 12 / 攻击 2 / 防御 1.5 / 速度 0.5），2026-12-12 起不打折
 *  （cfg.monsterPointScale = 1；配置留着，以后要调平衡还能用） */
const MONSTER_POINT = { hp: 12, atk: 2, def: 1.5, spd: 0.5 } as const;
const HASH = (s: string) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
const mulberry = (seed: number) => () => { let t = (seed += 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** 一只怪物把自己的点数怎么分：体力 / 攻击 / 防御 / 速度各占多少（合计 1）。
 *  2026-12-12 用户要求「每项 0%–100%」：每场战斗独立抽四个 0–1 的权重再归一化，
 *  所以有的怪几乎全加攻击、有的几乎全加体力、有的四项平均；
 *  不传 `rng` 时用 id + 等级做种子，给界面上的伤害预估一个固定的参考样本（GDD §5.8）。 */
export function monsterAlloc(m: MonsterDef, rng?: () => number): Record<'hp' | 'atk' | 'def' | 'spd', number> {
  const r = rng ?? mulberry(HASH(`${m.id}:${m.level}`));
  const w = { hp: r(), atk: r(), def: r(), spd: r() };
  const total = w.hp + w.atk + w.def + w.spd;
  if (!(total > 0)) return { hp: 0.25, atk: 0.25, def: 0.25, spd: 0.25 };
  return { hp: w.hp / total, atk: w.atk / total, def: w.def / total, spd: w.spd / total };
}
/** 战斗怪物的属性：表里的那一行 + 共享的怪物基础，再按自己的等级随机加点（每级 cfg.pointsPerLevel 点，
 *  每点收益 = 玩家的每点 × cfg.monsterPointScale）。1 级没有点，和表值一样；PvP 的对手是玩家存档，不走这里。
 *  战斗里传 rng（每场重新随机），界面预估不传（固定样本）。 */
export function monsterStats(m: MonsterDef, rng?: () => number): Stats {
  const s: Stats = { ...cfg().monsterBaseStats, ...m.stats, ...m.res };
  const points = Math.max(0, (m.level - 1) * (cfg().pointsPerLevel ?? 4));
  if (!points) return s;
  const share = monsterAlloc(m, rng), scale = cfg().monsterPointScale ?? 1;
  for (const k of ['hp', 'atk', 'def', 'spd'] as const) {
    if (typeof s[k] === 'number') s[k] = Math.round(s[k] + points * share[k] * MONSTER_POINT[k] * scale);
  }
  return s;
}

export function levelStats(level: number): Stats {
  const s: Stats = {};
  for (const [k, v] of Object.entries(G().common.levelStats)) s[k] = v.base + v.perLevel * (level - 1);
  return s;
}

/** the base-stat multiplier of an enhanced piece: 1 + enhanceLinear·lv + enhanceSquare·lv² */
export const enhanceMul = (lv: number) => 1 + cfg().enhanceLinear * lv + cfg().enhanceSquare * lv * lv;
/** how many 主属性 rows a plain piece shows (user 2026-12-14): mainRows.count[colour], +add for each level step its own
 *  level reaches, at most mainRows.max. A white Lv 1 piece shows 2, a red one 5.
 *  @example mainCount('purple', 45) // 3 + 1 = 4 */
export function mainCount(quality: string, level: number) {
  const m = cfg().mainRows;
  if (!m) return Infinity;
  let n = m.count[quality as keyof typeof m.count] ?? 2;
  for (const [lv, add] of m.levelAdd ?? []) if (level >= lv) n += add;
  return Math.min(m.max, n);
}
/** one piece's own base stats, before quality and enhance. A plain base lists its slot's 5 主属性 in order and the piece
 *  shows the first mainCount of them; legendaries and PvP pieces keep all of theirs. */
export function pieceBase(e: EquipInstance): Stats {
  const def = G().common.equipment[e.base];
  if (def.quality !== 'white' || def.effectId || def.pvp || Object.keys(def.special ?? {}).length) return { ...def.stats };
  // Scale the base, not the rolled level: a higher roll on the same base must not make it weaker.
  const mul = curveAt(cfg().mainRows.earlyBase, def.level);
  return Object.fromEntries(Object.entries(def.stats).slice(0, mainCount(e.quality, e.level ?? def.level))
    .map(([k, v]) => [k, v * mul]));
}
/** the hero points the gear's 主属性 give (pt_hp, pt_atk …) turned into what that many allocated points give
 *  (heroPointStats): 攻击点 → 物理攻击, 魔力点 → 魔力 + 魔法攻击 … The pt_* stay in `s` for the cards. */
export function pointStatsOf(s: Stats): Stats {
  const out: Stats = {};
  for (const [k, v] of Object.entries(s)) if (k.startsWith('pt_') && v) for (const [a, x] of Object.entries(heroPointGain(k.slice(3)))) out[a] = (out[a] ?? 0) + x * v;
  return out;
}
export function equipStats(e: EquipInstance): Stats {
  const base = G().common.equipment[e.base], q = G().common.qualities.find(x => x.id === e.quality)!;
  const s: Stats = {};
  const m = q.statMul * enhanceMul(e.enhance);
  for (const [k, v] of Object.entries(pieceBase(e))) s[k] = (s[k] ?? 0) + v * m;
  for (const a of [...(e.dir?.rows ?? []), ...(e.set ? [e.set.row] : []), ...e.affixes, ...(e.rerolls ?? [])]) s[a.attr] = (s[a.attr] ?? 0) + a.value; // 方向线, 套装词条, 词条, 洗练
  for (const gemId of e.sockets ?? []) if (gemId) add(s, G().common.gems[gemId]?.stats ?? {});
  for (const [k, v] of Object.entries(base.special ?? {})) s[k] = (s[k] ?? 0) + v; // a legendary's own effect, never scaled
  return s;
}
/** 威力: one number for how good a piece is — every stat it gives × that attribute's `score` weight (attributes table) */
export function equipScore(e: EquipInstance) {
  let v = 0;
  for (const [k, x] of Object.entries(equipStats(e))) v += x * (attr(k)?.score ?? 0);
  return Math.round(v);
}
/** the slot a piece goes to (or would replace): where it is worn, else the first free one of its kind, else the first */
export function wornSlotFor(save: SaveData, e: EquipInstance): EquipSlot {
  const kind = G().common.equipment[e.base].slot;
  const slots = SLOTS.filter(x => baseSlot(x) === kind);
  return slots.find(x => save.inventory.equipped[x] === e.uid) ?? slots.find(x => !save.inventory.equipped[x]) ?? slots[0];
}
/** one line of a gear comparison: a hero stat now and after putting the piece on; `better` from the attribute's
    score sign (+1 better, −1 worse) */
export interface GearDiffRow { id: string; name: string; now: number; after: number; better: 1 | -1 }
/** what putting `e` on would change (GDD §7.1 获得装备 → 对比 / 穿上): the slot it goes to, the piece it would take off,
    the 威力 of both, and every hero stat that changes — 物攻 / 魔攻 first, then the attributes table in order, set
    bonuses included. Stats whose shown value stays the same, and damage spread, are left out.
 *  @example const d = compareGear(S(), loot); d.rows.forEach(r => console.log(r.name, r.now, '→', r.after)) */
export function compareGear(save: SaveData, e: EquipInstance, slot = wornSlotFor(save, e)) {
  const wornUid = save.inventory.equipped[slot];
  const worn = wornUid && wornUid !== e.uid ? save.inventory.equipment.find(x => x.uid === wornUid) : undefined;
  const now = heroStats(save), after = heroStats(save, e, slot), rows: GearDiffRow[] = [];
  const push = (id: string, name: string, a: number, b: number, score: number) => {
    if (id === 'dmg_spread' || fmt(id, a) === fmt(id, b)) return;
    rows.push({ id, name, now: a, after: b, better: (b - a) * (score || 1) > 0 ? 1 : -1 });
  };
  const atkScore = attr('atk')?.score ?? 1;
  push('patk', '物攻', physAtk(now), physAtk(after), atkScore);
  push('matk', '魔攻', magicAtk(now), magicAtk(after), atkScore);
  for (const a of G().common.attributes)
    if (a.id !== 'atk' && a.id !== 'patk' && a.id !== 'matk') push(a.id, a.name, now[a.id] ?? 0, after[a.id] ?? 0, a.score);
  const active = (pieces: EquipInstance[]) => [
    ...setAffixProgress(pieces).flatMap(w => [2, 4, 6].filter(n => w.count >= n).map(n => w.set.name + ' ' + n + '件')),
    ...setProgress(pieces.map(x => x.base)).flatMap(w => w.tiers.filter(t => t.on).map(t => w.set.name + ' ' + t.n + '件')),
  ];
  const before = active(wornPieces(save)), next = active(wornPieces(save, e, slot));
  const lost = before.filter(x => !next.includes(x)), gained = next.filter(x => !before.includes(x));
  return { slot, worn, lost, gained, wearing: wornUid === e.uid, score: equipScore(e), wornScore: worn ? equipScore(worn) : 0, rows };
}
/** per attribute, how much more (+) or less (−) `e` gives than the piece it would replace (GDD §7.1 对比): this piece's
    equipStats minus the worn one's. Empty when `e` is the one worn or the slot is empty. Attributes with score 0, and
    differences that show as 0, are left out.
 *  @example pieceDiff(S(), loot).atk // 5 → the loot has 5 more 攻击 than the worn weapon */
export function pieceDiff(save: SaveData, e: EquipInstance): Record<string, number> {
  const slot = wornSlotFor(save, e), wornUid = save.inventory.equipped[slot];
  const worn = wornUid && wornUid !== e.uid ? save.inventory.equipment.find(x => x.uid === wornUid) : undefined;
  if (!worn) return {};
  const a = equipStats(e), b = equipStats(worn), out: Record<string, number> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = (a[k] ?? 0) - (b[k] ?? 0);
    if (!attr(k)?.score || fmt(k, Math.abs(d)) === fmt(k, 0)) continue;
    out[k] = d;
  }
  return out;
}
/** one row of the card's 对比 table: an attribute, its total on the worn piece and on this one, and whether the new
 *  one is better (+1), worse (−1) or the same (0) — by the attribute's score sign (a 0-score attribute: more is better) */
export interface CompareRow { id: string; name: string; now: number; after: number; change: string; better: 1 | -1 | 0 }
/** the 对比 table (§10): every visible attribute `e` gives (base × colour × enhance, 方向线, 词条, 洗练, gems,
 *  legendary stats, all added up per piece), in the attributes table's order; rows that show the same both ways
 *  are kept (the same), rows that show 0 on the viewed piece are left out.
 *  @example compareRows(loot, worn).map(r => `${r.name} ${r.now} → ${r.after}`) */
export function compareRows(e: EquipInstance, worn?: EquipInstance): CompareRow[] {
  const a = equipStats(e), b = worn ? equipStats(worn) : {}, out: CompareRow[] = [];
  for (const at of G().common.attributes) {
    const now = b[at.id] ?? 0, after = a[at.id] ?? 0;
    if (fmt(at.id, after) === fmt(at.id, 0)) continue;
    // Round each piece's total once, then subtract at the precision shown on the card.
    const pct = at.kind === 'percent', scale = pct ? 1000 : 1;
    const delta = Math.round(after * scale) - Math.round(now * scale);
    const change = !worn || !delta ? '' : (delta > 0 ? '↑' : '↓') + (pct ? Math.abs(delta) / 10 + '%' : Math.abs(delta));
    const d = delta * (at.score < 0 ? -1 : 1);
    out.push({ id: at.id, name: at.name, now, after, change, better: d > 0 ? 1 : d < 0 ? -1 : 0 });
  }
  return out;
}

/** Keep every source visible. Only the final occurrence carries the whole-piece comparison. */
export function equipmentDetailRows(e: EquipInstance, worn?: EquipInstance) {
  type Source = 'base' | 'dir' | 'set' | 'affix' | 'reroll' | 'gem' | 'special';
  const parts: { source: Source; line: import('../progress/save').EquipAffix }[] = [];
  const stats = (source: Source, values: Stats, mul = 1) => {
    for (const [attr, value] of Object.entries(values)) parts.push({ source, line: { attr, value: value * mul } });
  };
  const common = G().common;
  stats('base', pieceBase(e), common.qualities.find(q => q.id === e.quality)!.statMul * enhanceMul(e.enhance));
  for (const line of e.dir?.rows ?? []) parts.push({ source: 'dir', line });
  if (e.set) parts.push({ source: 'set', line: e.set.row });
  for (const line of e.affixes) parts.push({ source: 'affix', line });
  for (const line of e.rerolls ?? []) parts.push({ source: 'reroll', line });
  for (const gem of e.sockets ?? []) if (gem) stats('gem', common.gems[gem]?.stats ?? {});
  stats('special', common.equipment[e.base].special ?? {});

  const totals = new Map((worn ? compareRows(e, worn) : []).map(r => [r.id, r]));
  const last = new Map(parts.map(({ line }, i) => [line.attr, i]));
  const seen = new Set<string>();
  return parts.map(({ source, line }, i) => {
    const diff = last.get(line.attr) === i ? totals.get(line.attr) : undefined;
    const change = diff?.change ? (seen.has(line.attr) ? '合计 ' : '') + diff.change : '';
    seen.add(line.attr);
    return { source, line, change, better: diff?.better ?? 0 };
  });
}

export const SLOTS: EquipSlot[] = ['weapon', 'head', 'body', 'hands', 'feet', 'acc1', 'acc2'];
export const baseSlot = (s: EquipSlot) => (s === 'acc1' || s === 'acc2' ? 'acc' : s);

/** one pet's battle stats */
/** a value from [x, y] points, straight-line between them, the end values outside (1 with no points)
 *  @example curveAt([[1, 1.3], [10, 1.55]], 4) // 1.383 */
export function curveAt(pts: [number, number][] | undefined, x: number): number {
  if (!pts?.length) return 1;
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return pts[pts.length - 1][1];
}
export function petInstStats(p: PetInstance) {
  const def = G().common.pets[p.base];
  const rate = growthRate(p), s: Stats = {};
  for (const [k, v] of Object.entries(def.stats)) s[k] = v * aptStat(p, k);
  for (const [k, v] of Object.entries(def.growth)) s[k] = (s[k] ?? 0) + v * rate * (p.level - 1);
  add(s, petPointBonus(p));
  add(s, def.passive);
  // pets are tougher, more so in the middle levels (cfg.petBulk, 2026-12-15): 体力 × k, 防御 × (1 + k) / 2
  const bulk = curveAt(cfg().petBulk, p.level);
  if (bulk !== 1) { s.hp = (s.hp ?? 1) * bulk; s.def = (s.def ?? 0) * (1 + bulk) / 2; }
  s.hp = Math.round(s.hp ?? 1); s.atk = Math.round(s.atk ?? 1); s.def = Math.round(s.def ?? 0); s.spd = Math.round(s.spd ?? 1);
  if (s.mp) s.mp = Math.round(s.mp);
  if (s.patk) s.patk = Math.round(s.patk);
  if (s.matk) s.matk = Math.round(s.matk);
  return { def, inst: p, stats: clampStats(s) };
}
/** the pet that goes into battle first */
export function petStats(save: SaveData) {
  const p = save.pets.find(x => x.uid === save.activePet);
  return p ? petInstStats(p) : null;
}

/** the type of weapon the hero holds (法杖 when none is worn: the hero is a little mage) */
export function weaponType(save: SaveData): WeaponType {
  const uid = save.inventory.equipped.weapon, e = uid ? save.inventory.equipment.find(x => x.uid === uid) : undefined;
  return (e && G().common.equipment[e.base]?.wtype) || 'staff';
}
/* ---- equipment sets (GDD §7.1) ---- */
/** the set a base belongs to, if any */
export const setOf = (base: string) => Object.values(G().common.sets ?? {}).find(x => x.pieces.includes(base));
/** every set the hero wears pieces of: how many different pieces, and which bonus tiers that reaches */
export function setProgress(bases: string[]) {
  return Object.values(G().common.sets ?? {}).map(set => {
    const have = set.pieces.filter(p => bases.includes(p)).length;
    const tiers = Object.entries(set.bonus).map(([n, stats]) => ({ n: Number(n), stats, on: have >= Number(n) })).sort((a, b) => a.n - b.n);
    return { set, have, tiers };
  }).filter(x => x.have > 0);
}
/** the stats every reached tier of every worn set adds (different pieces count; two of the same ring count once) */
export function setBonus(bases: string[]): Stats {
  const s: Stats = {};
  for (const p of setProgress(bases)) for (const t of p.tiers) if (t.on) add(s, t.stats);
  return s;
}
/** Skill-specific set multipliers, using the highest reached piece tier of each set. */
export function setSkillBonus(bases: string[]) {
  const out: Record<string, { damage: number; manaReduce: number; special: string; chance: number }> = {};
  for (const { set, have } of setProgress(bases)) {
    if (!set.school) continue;
    const tiers = Object.keys(set.bonus).map(Number).filter(n => have >= n).sort((a,b) => b-a);
    if (!tiers.length) continue;
    const damage = set.skillDamage ?? 0, manaReduce = tiers[0] >= 4 ? set.manaReduce ?? 0 : 0;
    const special = tiers[0] >= 5 ? set.special ?? '' : '', chance = tiers[0] >= 5 ? set.specialChance ?? 0 : 0;
    const prev = out[set.school] ?? { damage: 0, manaReduce: 0, special: '', chance: 0 };
    out[set.school] = { damage: Math.max(prev.damage, damage), manaReduce: Math.max(prev.manaReduce, manaReduce), special: special || prev.special, chance: Math.max(prev.chance, chance) };
  }
  return out;
}
/** the bases the hero is wearing */
export const wornBases = (save: SaveData) => SLOTS.map(sl => save.inventory.equipped[sl]).filter(Boolean).map(uid => save.inventory.equipment.find(x => x.uid === uid)?.base).filter((b): b is string => !!b);

/* ---- 套装词条 (equipment 3.0 step 5, §6) ---- */
/** one 套装词条 the hero wears: how many pieces (at most setAffix.maxPieces), the tier of the lowest-level one and the
 *  multiplier that gives its effects (1 + tierUp per tier above the first) */
export interface WornSet { set: SetAffixDef; count: number; tier: number; mul: number }
/** the attributes a set's numbers never grow with the tier: counts and turns */
const WHOLE = new Set(['combo_count', 'add']);
/** the 套装词条 among these worn pieces, by set
 *  @example setAffixProgress(worn) // [{ set: 裂锋, count: 4, tier: 3, mul: 1.3 }] */
export function setAffixProgress(pieces: EquipInstance[]): WornSet[] {
  const c = cfg().setAffix, by: Record<string, EquipInstance[]> = {};
  for (const e of pieces) if (e.set && G().common.setAffixes?.[e.set.id]) (by[e.set.id] ??= []).push(e);
  return Object.entries(by).map(([id, list]) => {
    const low = Math.min(...list.map(e => e.level ?? G().common.equipment[e.base]?.level ?? 1));
    const tier = Math.max(1, Math.ceil(low / (c?.tierSpan ?? 10)));
    return { set: G().common.setAffixes[id], count: Math.min(c?.maxPieces ?? 6, list.length), tier, mul: 1 + (c?.tierUp ?? 0) * (tier - 1) };
  });
}
/** a set's numbers at its tier (counts and turns stay whole) */
export const setScaled = (v: Record<string, number>, mul: number) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, WHOLE.has(k) ? x : x * mul]));
/** the stats the worn sets switch on: 2 pieces → `two`, 4 → `four` too */
export function setAffixStats(sets: WornSet[]): Stats {
  const s: Stats = {};
  for (const w of sets) { if (w.count >= 2) add(s, setScaled(w.set.two, w.mul)); if (w.count >= 4) add(s, setScaled(w.set.four, w.mul)); }
  return s;
}
/** the set effects in play, by effect id: the 4-piece one (fourFx) and the 6-piece one (six), with their tier's params */
export function setAffixEffects(sets: WornSet[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const w of sets) {
    if (w.count >= 4 && w.set.fourFx) out[w.set.fourFx] = { add: 1 };
    if (w.count >= 6 && w.set.six) out[w.set.six + (w.set.element ? '_' + w.set.element : '')] = setScaled(w.set.sixParams, w.mul); // element ones: aftershock_fire …
  }
  return out;
}
/** the pieces the hero wears (with `tryOn` in its slot, as heroStats does) */
export function wornPieces(save: SaveData, tryOn?: EquipInstance, target?: EquipSlot): EquipInstance[] {
  const trySlot = tryOn ? target ?? wornSlotFor(save, tryOn) : null, out: EquipInstance[] = [];
  for (const slot of SLOTS) {
    const uid = save.inventory.equipped[slot];
    const e = slot === trySlot ? tryOn : uid && uid !== tryOn?.uid ? save.inventory.equipment.find(x => x.uid === uid) : undefined;
    if (e) out.push(e);
  }
  return out;
}

/** the hero's total stats outside battle; `tryOn` = as if this piece were worn instead of what is in its slot */
export function heroStats(save: SaveData, tryOn?: EquipInstance, target?: EquipSlot): Stats {
  const s = levelStats(save.adventure.level);
  add(s, save.adventure.bonus);
  add(s, pointBonus(save.adventure.alloc));
  const trySlot = tryOn ? target ?? wornSlotFor(save, tryOn) : null, bases: string[] = [];
  for (const slot of SLOTS) {
    const uid = save.inventory.equipped[slot];
    const e = slot === trySlot ? tryOn : uid && uid !== tryOn?.uid ? save.inventory.equipment.find(x => x.uid === uid) : undefined;
    if (e) { add(s, equipStats(e)); bases.push(e.base); if (slot === 'weapon') s.dmg_spread = G().common.equipment[e.base].spread ?? 0; }
  }
  add(s, setBonus(bases));
  add(s, setAffixStats(setAffixProgress(wornPieces(save, tryOn, target)))); // 套装词条 2 / 4 pieces
  add(s, pointStatsOf(s)); // 主属性 attribute points (攻击点, 体力点 …) count as allocated points
  // 物理攻击加成 (攻破 2 件): a share of the whole physical attack, added to 物理攻击
  if (s.patk_pct) s.patk = (s.patk ?? 0) + ((s.atk ?? 0) + (s.patk ?? 0)) * s.patk_pct;
  s.hp = Math.round(s.hp); s.mp = Math.round(s.mp); s.atk = Math.round(s.atk); s.def = Math.round(s.def);
  if (s.patk) s.patk = Math.round(s.patk);
  if (s.matk) s.matk = Math.round(s.matk);
  return clampStats(s);
}

/** the attack a physical hit uses: the shared 攻击 (level, a pet's own) + 物理攻击 (gear, points) */
export const physAtk = (s: Stats) => Math.round((s.atk ?? 0) + (s.patk ?? 0));
/** the attack a spell uses: the shared 攻击 + 魔法攻击 (staffs, magic sets, 魔力 points) */
export const magicAtk = (s: Stats) => Math.round((s.atk ?? 0) + (s.matk ?? 0));
/** both attacks as a short line for cards, e.g. "物攻 70　魔攻 68" */
export const atkLine = (s: Stats) => `物攻 ${physAtk(s)}　魔攻 ${magicAtk(s)}`;

/** element multiplier: counter ×1.5, countered ×0.75, otherwise 1 */
export function counter(att: Element, def: Element) {
  if (att === 'none' || def === 'none') return 1;
  const els = G().common.elements;
  if (els.find(e => e.id === att)?.beats.includes(def)) return cfg().counterMul;
  if (els.find(e => e.id === def)?.beats.includes(att) && !(att === 'light' || att === 'dark')) return cfg().resistedMul;
  return 1;
}
export const weakTo = (el: Element) => G().common.elements.filter(e => e.beats.includes(el)).map(e => e.id);

/** human-readable value for an attribute */
export function fmt(id: string, v: number) {
  const a = attr(id);
  return a?.kind === 'percent' ? `${Math.round(v * 1000) / 10}%` : String(Math.round(v));
}
