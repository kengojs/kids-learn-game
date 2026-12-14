/* Bag, gear, pets and hero actions (online-server-spec §2.2): shop, equipment, forge and gems, eggs, pets, points,
   rebirth, class and skills, potions outside battle, the hero's profile, and the debug grant. */
import { G, cfg } from '../data/content';
import { WEAPON_TYPES, type Element, type WeaponType } from '../data/types';
import { addItem, itemCount, cleanColors, type SaveData } from '../progress/save';
import { buy, sell, sellItem, useItem, equip, unequip, hatchEgg, upgradeSkill, skillLevelCap, type Currency } from '../progress/shop';
import { newEquip, bulkEligible, stonesFor, enhance, reroll, salvage, setLock, socketGem, removeGem, mergeGems } from '../forge/forge';
import { evolve } from '../progress/evolve';
import { renamePet, releasePet, rerollApt } from '../progress/pets';
import { allocHero, allocPet, resetPoints } from '../progress/points';
import { rebirth, givePet, gainExp, expNeed, levelCap } from '../progress/adventure';
import { learnSkill } from '../progress/classes';
import { battleOnly, blessed, drinkOutside, fillAll } from '../progress/vitals';
import { cleanName, nameKey, nameProblem, profileChangeCost } from '../progress/names';
import { regionOpen } from '../progress/quests';
import { SLOTS } from '../stats/stats';
import { lastAnswersRight } from './learn';
import { ActError, argsOf, bool, int, need, okOr, oneOf, onlineOf, str, type ActCtx } from './core';

const equipOf = (s: SaveData, uid: unknown) => {
  const e = s.inventory.equipment.find(x => x.uid === str(uid, 'uid'));
  need(e, 'bad_uid', '找不到这件装备');
  return e;
};
const petOf = (s: SaveData, uid: unknown) => {
  const p = s.pets.find(x => x.uid === str(uid, 'uid'));
  need(p, 'bad_uid', '没有这只宠物');
  return p;
};

/* ---- shop and bag ---- */
/** an entry some open region's shop sells */
const onSale = (s: SaveData, entry: string) =>
  G().regions.some(r => regionOpen(s, r.id) && Object.values(r.npcs).some(n => n.shop.includes(entry)));
export function shopBuy(s: SaveData, raw: unknown, ctx: ActCtx) {
  const a = argsOf(raw), entry = str(a.entry, 'entry'), cur = oneOf(a.currency, 'currency', ['gold', 'points'] as const) as Currency;
  const n = int(a.n ?? 1, 'n', 1, 99);
  need(onSale(s, entry), 'not_on_sale', '商店里没有这个');
  const r = okOr(buy(s, entry, cur, ctx.rng, n));
  return { equip: 'equip' in r ? r.equip ?? null : null, n: entry.startsWith('equip:') ? 1 : n };
}
export function shopSell(s: SaveData, raw: unknown) {
  const e = equipOf(s, argsOf(raw).uid);
  need(!Object.values(s.inventory.equipped).includes(e.uid), 'equipped', '穿在身上的不能卖');
  need(!e.favorite && !e.pendingRoll, 'protected', '请先取消收藏或完成洗练选择');
  return { gold: sell(s, e.uid) };
}
export function itemSell(s: SaveData, raw: unknown) {
  const a = argsOf(raw), id = str(a.id, 'id'), n = int(a.n ?? 1, 'n', 1, 99999);
  need((s.inventory.items[id] ?? 0) >= n, 'not_enough', '没有这么多可以卖');
  return okOr(sellItem(s, id, n));
}
export function itemUse(s: SaveData, raw: unknown, ctx: ActCtx) {
  return okOr(useItem(s, str(argsOf(raw).id, 'id'), ctx.rng));
}

/* ---- equipment, forge, gems ---- */
export function equipWear(s: SaveData, raw: unknown) {
  const a = argsOf(raw);
  okOr(equip(s, equipOf(s, a.uid).uid, a.slot === undefined ? undefined : oneOf(a.slot, 'slot', SLOTS)));
  return { equipped: s.inventory.equipped };
}
export function equipRemove(s: SaveData, raw: unknown) {
  unequip(s, oneOf(argsOf(raw).slot, 'slot', SLOTS));
  return { equipped: s.inventory.equipped };
}
export function forgeEnhance(s: SaveData, raw: unknown, ctx: ActCtx) { return okOr(enhance(s, equipOf(s, argsOf(raw).uid).uid, ctx.rng)); }
export function favoriteGear(s: SaveData, raw: unknown) {
  const a = argsOf(raw), e = equipOf(s, a.uid);
  e.favorite = bool(a.favorite, 'favorite');
  return { favorite: e.favorite };
}
export function bulkGear(s: SaveData, raw: unknown) {
  const a = argsOf(raw), mode = oneOf(a.mode, 'mode', ['sell', 'salvage'] as const);
  const ids = a.uids;
  need(Array.isArray(ids) && ids.length > 0 && ids.length <= s.inventory.equipment.length && new Set(ids).size === ids.length, 'bad_args', '请重新选择装备');
  const pieces = ids.map(uid => equipOf(s, uid));
  need(pieces.every(e => bulkEligible(s, e) && (mode === 'sell' || stonesFor(e) > 0)), 'protected', '含受保护或不能处理的装备');
  let total = 0;
  for (const e of pieces) total += mode === 'sell' ? sell(s, e.uid) : okOr(salvage(s, e.uid)).stones!;
  return { total };
}
export function chooseRoll(s: SaveData, raw: unknown) {
  const a = argsOf(raw), e = equipOf(s, a.uid);
  need(e.pendingRoll, 'no_roll', '没有待选结果');
  if (bool(a.accept, 'accept')) e.rerolls = e.pendingRoll;
  delete e.pendingRoll;
  return { rerolls: e.rerolls };
}
export function forgeReroll(s: SaveData, raw: unknown, ctx: ActCtx) {
  const e = equipOf(s, argsOf(raw).uid);
  need(!e.pendingRoll, 'pending', '请先选择洗练结果');
  const old = e.rerolls;
  okOr(reroll(s, e.uid, ctx.rng));
  if (argsOf(raw).preview === true) {
    e.pendingRoll = e.rerolls;
    e.rerolls = old;
    return { rerolls: e.pendingRoll };
  }
  return { rerolls: e.rerolls };
}
export function forgeSalvage(s: SaveData, raw: unknown) { return okOr(salvage(s, equipOf(s, argsOf(raw).uid).uid)); }
/** lock or unlock one 洗练 line against rerolls (Forge.ts); at most the colour's lockMax */
export function forgeLock(s: SaveData, raw: unknown) {
  const a = argsOf(raw), e = equipOf(s, a.uid), i = int(a.index, 'index', 0, 99), line = e.rerolls?.[i];
  need(line, 'bad_args', 'index');
  return okOr(setLock(s, e.uid, i, typeof a.locked === 'boolean' ? a.locked : !line.locked));
}
export function gemSocket(s: SaveData, raw: unknown) {
  const a = argsOf(raw), e = equipOf(s, a.uid);
  return okOr(socketGem(s, e.uid, int(a.socket, 'socket', 0, 9), str(a.gemId, 'gemId')));
}
export function gemRemove(s: SaveData, raw: unknown) {
  const a = argsOf(raw), e = equipOf(s, a.uid);
  return okOr(removeGem(s, e.uid, int(a.socket, 'socket', 0, 9)));
}
export function gemMerge(s: SaveData, raw: unknown) { return okOr(mergeGems(s, str(argsOf(raw).gemId, 'gemId'))); }

/* ---- eggs and pets ---- */
export function eggHatch(s: SaveData, raw: unknown, ctx: ActCtx) {
  const a = argsOf(raw), id = str(a.id, 'id'), allRight = bool(a.allRight, 'allRight'), on = onlineOf(s);
  // "all right" only counts when the server saw the last hatchQuestions answers right, and they hatched nothing yet
  if (allRight) need(lastAnswersRight(s, cfg().hatchQuestions, ctx.now, on.hatchUsedAt ?? 0), 'bad_hatch', `要连续答对 ${cfg().hatchQuestions} 道题`);
  const r = okOr(hatchEgg(s, id, allRight, ctx.rng));
  on.hatchUsedAt = ctx.now;
  return r;
}
export function petEvolve(s: SaveData, raw: unknown) {
  const a = argsOf(raw);
  return okOr(evolve(s, petOf(s, a.uid).uid, str(a.evoId, 'evoId')));
}
export function petRename(s: SaveData, raw: unknown) {
  const a = argsOf(raw), p = petOf(s, a.uid), name = typeof a.name === 'string' ? a.name.trim() : '';
  const len = [...name].length;
  // empty = back to the species name (Pets page)
  need(len <= cfg().petNameMax, 'bad_name', `名字最多 ${cfg().petNameMax} 个字`);
  okOr(renamePet(s, p.uid, name));
  return { name: p.name ?? null };
}
/** 星泉露 on a pet (2026-12-15): a new aptitude, same level and points; uses one 星泉露 */
export function petReroll(s: SaveData, raw: unknown, ctx: ActCtx) {
  const p = petOf(s, argsOf(raw).uid);
  need((s.inventory.items.star_dew ?? 0) >= 1, 'no_item', '没有星泉露');
  const r = okOr(rerollApt(s, p.uid, ctx.rng));
  s.inventory.items.star_dew -= 1;
  if (s.inventory.items.star_dew <= 0) delete s.inventory.items.star_dew;
  return { apt: r.apt };
}
export function petRelease(s: SaveData, raw: unknown) { return okOr(releasePet(s, petOf(s, argsOf(raw).uid).uid)); }
export function petSetActive(s: SaveData, raw: unknown) {
  s.activePet = petOf(s, argsOf(raw).uid).uid;
  return { activePet: s.activePet };
}

/* ---- points, rebirth, class, skills ---- */
export function pointsAlloc(s: SaveData, raw: unknown) {
  const a = argsOf(raw), stat = str(a.stat, 'stat', 40), n = int(a.n ?? 1, 'n', 1, 9999);
  const ok = a.target === 'hero' ? allocHero(s, stat, n) : allocPet(petOf(s, a.target), stat, n);
  need(ok, 'refused', '没有剩余属性点了');
  return { ok };
}
export function pointsReset(s: SaveData, raw: unknown) {
  const a = argsOf(raw);
  return okOr(resetPoints(s, a.target === 'hero' ? null : petOf(s, a.target).uid));
}
export function heroRebirth(s: SaveData, raw: unknown) {
  const el = str(argsOf(raw).element, 'element', 20);
  need(G().common.elements.some(e => e.id === el && e.id !== 'none'), 'bad_args', 'element');
  need(rebirth(s, el as Element), 'refused', '还不能转生');
  return { rebirth: s.adventure.rebirth };
}
export function skillLearn(s: SaveData, raw: unknown) { return okOr(learnSkill(s, str(argsOf(raw).id, 'id'))); }
export function skillUpgrade(s: SaveData, raw: unknown) {
  const id = str(argsOf(raw).id, 'id');
  need(G().common.skills[id], 'bad_args', 'id');
  const cap = skillLevelCap(s);
  need((s.skills.owned[id] ?? 0) < cap, 'refused', `技能最高 ${cap} 级${s.adventure.rebirth ? '' : '，转生后能再升 ' + cfg().skillLevelCapPerRebirth + ' 级'}`);
  need(upgradeSkill(s, id), 'refused', '学识积分不够');
  return { level: s.skills.owned[id] };
}

/* ---- potions outside battle ---- */
export function vitalsDrink(s: SaveData, raw: unknown) {
  const id = str(argsOf(raw).id, 'id'), it = G().common.items[id];
  need(it && (it.kind === 'potion' || it.kind === 'refill') && !battleOnly(id), 'bad_args', 'id');
  need(itemCount(id) >= 1, 'no_potion', '没有这个药水');
  addItem(id, -1);
  return { why: drinkOutside(s, id) };
}
/** everyone full again: only what the 新手祝福 gives anyway (or the debug server) */
export function vitalsFillAll(s: SaveData, _raw: unknown, ctx: ActCtx) {
  need(blessed(s) || ctx.dev, 'refused', '新手祝福已经结束了');
  fillAll(s);
  return { ok: true };
}

/* ---- the hero's profile (CreateHero.ts) ---- */
const nameRules = () => ({ min: cfg().nameMin, max: cfg().nameMax, banned: G().common.names.banned });
function checkName(name: string, playerId: string, ctx: ActCtx) {
  const bad = nameProblem(name, nameRules());
  need(!bad, 'bad_name', bad);
  const owner = ctx.nameOwner?.(nameKey(name));
  if (ctx.nameOwner) need(owner === playerId, 'name_taken', '这个名字已经有勇者用了');
}
const avatarOf = (v: unknown) => {
  const id = str(v, 'avatar', 60);
  need(G().common.avatars.some(x => x.id === id), 'bad_args', 'avatar');
  return id;
};
/** the [hair, clothes, cape] swatch slots; missing means the picture's own colours, a slot out of range is refused */
const colorsOf = (v: unknown) => {
  if (v === undefined) return [0, 0, 0];
  need(Array.isArray(v) && v.length <= 3, 'bad_args', 'colors');
  const c = cleanColors(v);
  need((v as unknown[]).every((x, i) => x === c[i]), 'bad_args', 'colors');
  return c;
};
export function profileCreate(s: SaveData, raw: unknown, ctx: ActCtx) {
  need(!s.profile, 'has_profile');
  const a = argsOf(raw), name = cleanName(str(a.heroName, 'heroName', 60)), avatar = avatarOf(a.avatar);
  const playerId = str(a.playerId, 'playerId', 60);
  need(/^p_[0-9a-z_]+$/i.test(playerId), 'bad_args', 'playerId');
  checkName(name, playerId, ctx);
  const weapon = oneOf(a.weapon ?? 'staff', 'weapon', WEAPON_TYPES) as WeaponType;
  s.profile = { heroName: name, avatar, createdAt: ctx.now, playerId, colors: colorsOf(a.colors) };
  // the weapon style picked on the creation screen comes as a plain (white, no affixes) starter weapon, already worn,
  // so the hero on the map and in battle looks like the preview (GDD §5.0)
  const base = starterWeapon(weapon);
  if (base && !s.inventory.equipped.weapon) {
    const e = newEquip(s, base, 'white', ctx.rng, { plain: true });
    e.sockets = [];
    s.inventory.equipment.push(e);
    s.inventory.equipped.weapon = e.uid;
  }
  return { profile: s.profile };
}
/** the starter weapon of a weapon style: the lowest-level ordinary white weapon of that type in the equipment table */
export function starterWeapon(type: WeaponType): string | undefined {
  return Object.values(G().common.equipment)
    .filter(e => e.slot === 'weapon' && (e.wtype || 'staff') === type && e.quality === 'white' && !e.pvp && !e.effectId && !e.setId)
    .sort((x, y) => x.level - y.level || x.price - y.price)[0]?.id;
}
export function profileEdit(s: SaveData, raw: unknown, ctx: ActCtx) {
  const p = s.profile;
  need(p, 'no_profile');
  const a = argsOf(raw), avatar = avatarOf(a.avatar);
  const colors = a.colors === undefined ? cleanColors(p.colors) : colorsOf(a.colors);
  const name = a.heroName === undefined ? p.heroName : cleanName(str(a.heroName, 'heroName', 60));
  const cost = profileChangeCost(s, { name, avatar, colors }, cfg(), G().common.avatars.map(x => x.id));
  if (cost.rename) checkName(name, p.playerId, ctx);
  need(s.currencies.gold >= cost.gold, 'refused', `金币不够（要 🪙${cost.gold}）`);
  s.currencies.gold -= cost.gold;
  s.profile = { ...p, heroName: cost.rename ? name : p.heroName, avatar, colors };
  return { gold: cost.gold, profile: s.profile };
}

/** 头像 (2026-12-12): pick one of the config `faces` portraits (free, any time); '' goes back to the hero's head */
export function profileFace(s: SaveData, raw: unknown) {
  const p = s.profile;
  need(p, 'no_profile');
  const v = argsOf(raw).face;
  const face = v === undefined || v === null || v === '' ? '' : str(v, 'face', 40);
  need(!face || (cfg().faces ?? []).some(f => f.id === face), 'bad_face', '没有这个头像');
  s.profile = { ...p, face: face || undefined };
  return { profile: s.profile };
}

/* ---- debug (DEV_CHEATS=1 only) ---- */
export function debugGrant(s: SaveData, raw: unknown, ctx: ActCtx) {
  if (!ctx.dev) throw new ActError('not_dev', '只有开发服务器能用');
  const a = argsOf(raw), gold = int(a.gold ?? 0, 'gold', 0, 1e7), points = int(a.points ?? 0, 'points', 0, 1e7);
  // pets to try out new art (each line once, at the usual new-pet level)
  const pets = (Array.isArray(a.pets) ? a.pets : []).map(id => str(id, 'pets'));
  for (const id of pets) need(G().common.pets[id], 'bad_pet', '没有这只宠物');
  // levels: exactly the exp for that many level-ups, so level rewards, points and eggs come as in play (stops at the cap)
  const levels = int(a.levels ?? 0, 'levels', 0, 100);
  // gear to look at (2026-12-15): [{ base, quality, level? }] straight into the bag, with lines and affixes as a drop
  const gear = (Array.isArray(a.equip) ? a.equip : []).slice(0, 200).map(x => {
    const o = argsOf(x), base = str(o.base, 'equip.base');
    need(G().common.equipment[base], 'bad_equip', '没有这件装备');
    return { base, quality: oneOf(o.quality ?? 'white', 'equip.quality', G().common.qualities.map(q => q.id)), level: o.level == null ? undefined : int(o.level, 'equip.level', 1, 200) };
  });
  s.currencies.gold += gold; s.currencies.points += points;
  // hatched: the pets come with their own aptitude, as from an egg (to try 星泉露)
  const hatched = bool(a.hatched ?? false, 'hatched');
  const given = pets.filter(id => (hatched ? givePet(s, id, undefined, ctx.rng) : givePet(s, id)));
  let exp = -s.adventure.exp;
  for (let l = s.adventure.level, cap = levelCap(s.adventure); l < Math.min(cap, s.adventure.level + levels); l++) exp += expNeed(l, s.adventure.rebirth);
  const up = levels > 0 && exp > 0 ? gainExp(s, exp) : null;
  for (const g of gear) s.inventory.equipment.push(newEquip(s, g.base, g.quality as never, ctx.rng, { level: g.level }));
  // items to try (2026-12-15): { id: count }
  const items = a.items && typeof a.items === 'object' ? Object.entries(a.items as Record<string, unknown>) : [];
  for (const [id, n] of items) { need(G().common.items[id], 'bad_item', '没有这个物品'); s.inventory.items[id] = (s.inventory.items[id] ?? 0) + int(n, 'items', 1, 999); }
  return { gold, points, pets: given, level: s.adventure.level, levelUp: up, equip: gear.length };
}
