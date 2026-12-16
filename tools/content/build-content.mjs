// Builds the game's content JSON from the designer-edited sources and checks every cross-reference.
//   assets/content-src/common.xlsx        → public/content/common.json
//   assets/content-src/knowledge.xlsx (+ assets/content-src/knowledge/*.xlsx, extra word banks by band) → public/content/knowledge.json
//   assets/content-src/regions/<id>/      → public/content/regions/<id>.json   (region.xlsx + story.ink)
//   + public/content/manifest.json (region list) and public/content/speech.json (lines for tools/gen_audio.py)
// A new region is a new folder under assets/content-src/regions — no code changes.
// Column conventions: "name[]" = list split on |, "name{}" = JSON, anything else = text or number.
import ExcelJS from 'exceljs';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, statSync } from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { Story } from 'inkjs';
import { parseDirection, namesIn, valleyPaintings } from '../../src/story/stage.ts'; // cutscene stage directions (GDD §10.8)
import { parseWord, wordProblems, fillBlank, BLANK } from '../../src/story/reading.ts'; // # word blanks (GDD §10.5)

const errors = [];
const fail = m => errors.push(m);
const OUT = 'public/content';
mkdirSync(OUT + '/regions', { recursive: true });

function cellValue(v) {
  if (v && typeof v === 'object') {
    if ('result' in v) return v.result;            // formula
    if ('richText' in v) return v.richText.map(t => t.text).join('');
    if ('text' in v) return v.text;               // hyperlink
  }
  return v;
}
async function readBook(path) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const out = {};
  wb.eachSheet(ws => {
    const head = [];
    ws.getRow(1).eachCell((c, i) => { head[i] = String(cellValue(c.value)).trim(); });
    const rows = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const o = {}; let any = false;
      head.forEach((h, i) => {
        if (!h) return;
        let v = cellValue(row.getCell(i).value);
        if (v === null || v === undefined) v = '';
        if (v !== '') any = true;
        const key = h.replace(/(\[\]|\{\})$/, '');
        if (h.endsWith('[]')) v = String(v).split('|').map(s => s.trim()).filter(Boolean);
        else if (h.endsWith('{}')) {
          if (v === '') v = null;
          else try { v = JSON.parse(String(v)); } catch { fail(`${path} › ${ws.name} row ${n}: column ${h} is not valid JSON`); v = null; }
        } else if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) && !/^0x/i.test(v)) v = Number(v);
        o[key] = v;
      });
      if (any) rows.push(o);
    });
    out[ws.name] = rows;
  });
  return out;
}
/** key/value sheet → object; "a.b" keys nest; JSON-looking values are parsed */
/** a region's first recommended level (equipment level default) */
const recLevelOf = rb => { const r = (rb.region ?? []).find(x => x.key === 'recLevel')?.value; try { return JSON.parse(r)[0] ?? 1; } catch { return 1; } };
/** one equipment row: level defaults to the region's first recommended level; weapons swing ±15% unless `spread` says otherwise */
const equipRow = (e, lv) => ({ ...e, wtype: e.slot === 'weapon' ? (e.wtype || 'staff') : '', stats: e.stats ?? {}, level: Number(e.level ?? lv), spread: e.spread === '' || e.spread == null ? (e.slot === 'weapon' ? 0.15 : 0) : Number(e.spread), special: e.special ?? {}, lore: e.lore ?? '' });
function kv(rows) {
  const o = {};
  for (const { key, value } of rows) {
    let v = value;
    if (typeof v === 'string' && /^[[{]/.test(v.trim())) try { v = JSON.parse(v); } catch { fail(`bad JSON for ${key}`); }
    const parts = String(key).split('.');
    let t = o;
    parts.slice(0, -1).forEach(p => { t = t[p] ??= {}; });
    t[parts[parts.length - 1]] = v;
  }
  return o;
}
const hex = v => (typeof v === 'number' ? v : parseInt(String(v).replace(/^0x|^#/i, ''), 16));
const byId = (rows, what) => {
  const m = {};
  for (const r of rows) { if (!r.id) { fail(`${what}: a row has no id`); continue; } if (m[r.id]) fail(`${what}: duplicate id ${r.id}`); m[r.id] = r; }
  return m;
};
const bool = v => v === 1 || v === true || v === '1' || v === 'true' || v === 'TRUE';

/* ================= common ================= */
const cb = await readBook('assets/content-src/common.xlsx');
const config = kv(cb.config);
const common = {
  config,
  attributes: cb.attributes.map(a => ({ ...a, score: Number(a.score ?? 0), card: a.card ?? '' })),
  elements: cb.elements.map(e => ({ ...e, beats: e.beats ?? [] })),
  ranks: cb.ranks,
  reviewSchedule: {},
  levelStats: Object.fromEntries(cb.level_stats.map(r => [r.stat, { base: r.base, perLevel: r.perLevel }])),
  levelRewards: cb.level_rewards.map(r => ({ level: Number(r.level), skill: r.skill ?? '', slots: Number(r.slots || 0), items: r.items ?? {}, gold: Number(r.gold || 0) })),
  skills: byId(cb.skills.map(s => ({ ...s, effects: s.effects ?? [], weapon: s.weapon ?? '', learnPoints: s.learnPoints ?? 0 })), 'skills'),
  items: byId(cb.items.map(i => ({ ...i, value: i.value ?? {}, quality: i.quality || 'white' })), 'items'),
  equipment: byId(cb.equipment.map(e => equipRow(e, 1)), 'equipment'),
  qualities: cb.qualities.map(q => ({ ...q, color: hex(q.color) })),
  affixes: cb.affixes,
  // equipment 3.0 §5: the 12 方向线 (patch-1214-equip-v3-lines.mjs)
  // the old set pieces' slot and level, for save migration 16 (patch-1214-equip-v3-main.mjs)
  legacySetPieces: Object.fromEntries((cb.legacy_set_pieces ?? []).map(r => [r.id, { slot: r.slot, level: Number(r.level || 1) }])),
  // 套装词条 (equipment 3.0 step 5, patch-1214-equip-v3-sets.mjs)
  setAffixes: byId((cb.set_affixes ?? []).map(r => ({ id: r.id, name: r.name, emoji: r.emoji ?? '', attr: r.attr, two: r.two ?? {}, four: r.four ?? {}, fourFx: r.fourFx ?? '', six: r.six ?? '', sixParams: r.sixParams ?? {}, sixText: r.sixText ?? '', lines: r.lines ?? [], element: r.element ?? '', school: r.school ?? '' })), 'set_affixes'),
  dirLines: byId((cb.dir_lines ?? []).map(r => ({ id: r.id, name: r.name, group: r.group, attrs: r.attrs ?? [], elements: r.elements ?? [], schools: r.schools ?? [], desc: r.desc ?? '' })), 'dir_lines'),
  // 10 prefixes and 10 suffixes per affix attribute, one of each picked when an affix is rolled (GDD §7.1)
  affixNames: Object.fromEntries((cb.affix_names ?? []).map(r => [r.attr, { prefixes: r.prefixes ?? [], suffixes: r.suffixes ?? [] }])),
  // socket gems and legendary/set combat effects are declarative rows in common.xlsx
  gems: Object.fromEntries((cb.items ?? []).filter(i => i.kind === 'gem').map(i => { const v = i.value ?? {}; return [i.id, { id: i.id, name: i.name, level: Number(v.level ?? 1), stats: v.stats ?? {}, color: typeof v.color === 'number' ? v.color : parseInt(String(v.color ?? (i.quality === 'green' ? '#54cf7a' : i.quality === 'blue' ? '#4ea8ff' : '#ffae43')).replace(/^#|^0x/, ''), 16) }]; })),
  equipEffects: Object.fromEntries((cb.equipment ?? []).filter(e => e.effectId).map(e => { let params = e.effectParams ?? {}; if (typeof params === 'string') try { params = JSON.parse(params); } catch { params = {}; } return [e.effectId, { id: e.effectId, kind: e.effectId, value: Number(params.strength ?? 1), params }]; })),
  forgeRates: [],

  pets: byId(cb.pets.map(p => ({ ...p, stats: p.stats ?? {}, growth: p.growth ?? {}, passive: p.passive ?? {}, require: p.require ?? null })), 'pets'),
  // one row per evolution step; several rows with the same `from` are branches the child picks between (GDD §8.1)
  petEvolutions: (cb.pet_evolutions ?? []).map(e => ({ id: e.id, from: e.from, to: e.to, level: Number(e.level || 1), rebirth: Number(e.rebirth || 0), items: e.items ?? {}, gold: Number(e.gold || 0), points: Number(e.points || 0), line: e.line ?? '', desc: e.desc ?? '' })),
  // equipment sets: bonus {"pieces worn": stats} (GDD §7.1)
  sets: byId((cb.sets ?? []).map(s => ({ id: s.id, name: s.name, emoji: s.emoji ?? '', pieces: s.pieces ?? [], bonus: s.bonus ?? {}, desc: s.desc ?? '', school: s.school ?? '', cls: s.cls ?? '', direction: s.direction ?? '', level: Number(s.level ?? 1), skillDamage: Number(s.skillDamage ?? 0), manaReduce: Number(s.manaReduce ?? 0), special: s.special ?? '', specialChance: Number(s.specialChance ?? 0) })), 'sets'),
  // voice: the American Kokoro voice of the hero's story lines with this look (tools/content/patch-voices.mjs)
  avatars: cb.avatars.map(a => ({ ...a, voice: a.voice || 'am_liam' })),
  // the hero's colour swatches per part (hair / clothes / cape), slot 0 = the picture's own colour ('' color); patch-hero-looks.mjs
  heroColors: Object.fromEntries(['hair', 'clothes', 'cape'].map(part => [part, (cb.heroColors ?? []).filter(r => r.part === part)
    .sort((x, y) => Number(x.slot) - Number(y.slot)).map(r => ({ name: String(r.name), color: r.color ? String(r.color) : '' }))])),
  // the month's sign-in calendar (GDD §9, patch-checkin-month.mjs): one row per date 1–31, and the month's chests
  checkinDays: (cb.checkin ?? []).sort((a, b) => a.day - b.day).map(r => ({ ...(r.gold ? { gold: Number(r.gold) } : {}), ...(r.points ? { points: Number(r.points) } : {}), ...(r.items ? { items: r.items } : {}) })),
  checkinChests: (cb.checkin_chests ?? []).map(r => ({ need: Number(r.need || 0), ...(r.gold ? { gold: Number(r.gold) } : {}), ...(r.points ? { points: Number(r.points) } : {}), ...(r.items ? { items: r.items } : {}) })),
  // hero names (GDD §5.0): random-name parts, banned words, names the mock backend counts as taken
  names: Object.fromEntries(['adj', 'noun', 'banned', 'taken'].map(k => [k, (cb.names ?? []).filter(r => r.kind === k).map(r => String(r.text))])),
  plans: cb.plans,
  // 地宫 monsters (GDD §5.8): 3 of their own per floor; stats come from the floor's level in the game
  // 实时 PK 竞技场 (GDD §12.3.5, tools/content/patch-pvp.mjs): the 荣誉商店's pieces and the 陪练勇者 move scripts
  pvpShop: byId((cb.pvp_shop ?? []).map(r => ({ id: r.id, series: Number(r.series), slot: r.slot, price: Number(r.price), affixes: r.affixes ?? {}, redPrice: Number(r.redPrice || 0), redAffix: r.redAffix ?? {} })), 'pvp_shop'),
  pvpBots: byId((cb.pvp_bots ?? []).map(r => ({ id: r.id, name: r.name, hero: r.hero ?? [], pet: r.pet ?? [], power: Number(r.power || 1.5), petPower: Number(r.petPower || 1) })), 'pvp_bots'),
  dungeonMonsters: byId((cb.dungeon_monsters ?? []).map(m => ({ id: m.id, floor: Number(m.floor), slot: Number(m.slot), name: m.name, emoji: m.emoji, element: m.element, creature: m.creature, shape: m.shape ?? {}, intents: m.intents ?? [], skill: m.skill ?? '', desc: m.desc ?? '' })), 'dungeon_monsters'),
};
{ // every floor up to the last one in the table has exactly 3 monsters; only attacks and skill attacks (GDD §5.8)
  const dm = Object.values(common.dungeonMonsters), top = Math.max(0, ...dm.map(m => m.floor)), els = new Set(common.elements.map(e => e.id));
  for (let f = 1; f <= top; f++) { const n = dm.filter(m => m.floor === f).length; if (n !== 3) fail(`dungeon_monsters: floor ${f} has ${n} monsters (needs 3)`); }
  for (const m of dm) {
    if (!els.has(m.element)) fail(`dungeon_monsters ${m.id}: unknown element ${m.element}`);
    if (!m.intents.length || m.intents.some(i => !['attack', 'skill', 'sweep', 'drain'].includes(i.kind))) fail(`dungeon_monsters ${m.id}: moves must be attacks or skill attacks`);
  }
}
{ // 实时 PK (GDD §12.3.5): every shop row is a PvP piece of the equipment table, every bot move is known
  for (const r of Object.values(common.pvpShop)) {
    const e = common.equipment[r.id];
    if (!e || !Number(e.pvp)) fail(`pvp_shop ${r.id}: not a PvP piece of the equipment table (column pvp)`);
    else if (Number(e.pvp) !== r.series) fail(`pvp_shop ${r.id}: series ${r.series} but the equipment says ${e.pvp}`);
    if (!(r.price > 0)) fail(`pvp_shop ${r.id}: price must be > 0`);
  }
  for (const b of Object.values(common.pvpBots)) for (const m of [...b.hero, ...b.pet]) if (!['attack', 'skill', 'defend'].includes(m)) fail(`pvp_bots ${b.id}: unknown move ${m}`);
  const pv = config.pvp;
  if (pv && (!Array.isArray(pv.tiers) || !Array.isArray(pv.series) || pv.series.some(s => !pv.tiers.some(t => t.id === s.tier)))) fail('config pvp: tiers / series missing or a series names an unknown tier');
}
// 首领挑战 (GDD §10.1.1): four tiers, each harder and paying more than the one before; first-clear items must exist
{ const bc = config.bossChallenge;
  if (!bc || !Array.isArray(bc.tiers) || bc.tiers.length < 2 || !(bc.enemyMax >= 1) || !(bc.partyEnemyMax >= bc.enemyMax)) fail('config bossChallenge: tiers / enemyMax / partyEnemyMax missing');
  else {
    for (const k of ['guard', 'heal', 'rally', 'blast', 'revive']) if (!(bc.mech?.[k] >= 0)) fail(`config bossChallenge.mech.${k} missing`);
    bc.tiers.forEach((t, i) => {
      const p = bc.tiers[i - 1];
      for (const k of ['levelAdd', 'hp', 'atk', 'res', 'every', 'open', 'enrage', 'mechs', 'mechKinds', 'minionRes', 'exp', 'gold', 'drop', 'legend']) if (typeof t[k] !== 'number') fail(`config bossChallenge tier ${t.id}: ${k} missing`);
      if (p && (t.hp < p.hp || t.atk < p.atk || t.exp <= p.exp || t.drop < p.drop || t.legend < p.legend)) fail(`config bossChallenge tier ${t.id}: must be at least as hard and pay more than ${p.id}`);
      for (const id of Object.keys(t.first?.items ?? {})) if (!common.items[id]) fail(`config bossChallenge tier ${t.id}: unknown first-clear item ${id}`);
    });
  }
}
for (const k of ['adj', 'noun']) if (!common.names[k].length) fail(`names: no ${k} rows (random names need both)`);
for (const [part, list] of Object.entries(common.heroColors)) if (!list.length || list[0].color || list.slice(1).some(c => !/^#[0-9a-f]{6}$/i.test(c.color))) fail(`heroColors ${part}: slot 0 is the own colour (empty), the others #rrggbb`);
if (common.checkinDays.length !== 31) fail(`checkin: needs 31 days (one per date), has ${common.checkinDays.length}`);
{ const needs = common.checkinChests.map(c => c.need); // ascending day counts, the full-month chest (0) last
  if (!needs.length || needs.slice(0, -1).some((n, i) => !(n > 0) || (i && n <= needs[i - 1])) || needs.at(-1) !== 0) fail('checkin_chests: need must rise (days signed), with the full-month chest (need 0) last');
  if (!Array.isArray(config.checkinMakeupGold) || config.checkinMakeupGold.some(g => !(Number(g) > 0))) fail('config checkinMakeupGold: a list of gold prices'); }
for (const k of ['startGold', 'spreadMin', 'pierceCap', 'enemyMax', 'atkDownDefault', 'atkDownTurns', 'drainDefault', 'checkEvery', 'shortMasteredMul', 'placementPer', 'placementPass', 'fsrsRetention', 'fsrsMaxDays', 'sellRate', 'sellEnhanceStep', 'sellBase', 'sellPerLevel', 'trialRounds', 'exploreHintAfter', 'speakPass', 'speakTries', 'dodgeMs', 'dodgeGreen',
  'actMinAnswerMs', 'actMaxAnswersPerMin', 'actMaxUnderLevel', 'ticketMaxMinutes', 'hatchQuestions', 'storyMomentGold', 'storyReadGold', 'storyGoldGrowth'])
  if (typeof config[k] !== 'number') fail(`config: ${k} missing or not a number`);
// 魔法宝箱 (GDD §10.4.1)
for (const k of ['expFightsFrom', 'expFightK', 'expFightsBase']) if (typeof config[k] !== 'number') fail(`config: ${k} missing or not a number`);
if (!Array.isArray(config.expFightSteps) || !config.expFightSteps.length || config.expFightSteps[0][0] !== config.expFightsFrom
  || config.expFightSteps.some((b, i, a) => !Array.isArray(b) || b.length !== 2 || b.some(v => typeof v !== 'number') || b[1] < 0 || (i && b[0] <= a[i - 1][0])))
  fail('config: expFightSteps must be [[from, step], …] starting at expFightsFrom, sorted by from, steps ≥ 0');
if (typeof config.chestMin !== 'number' || typeof config.chestMax !== 'number' || config.chestMin < 0 || config.chestMax < config.chestMin) fail('config: chestMin / chestMax missing or out of order');
if (!Number.isInteger(config.chestAnswers) || config.chestAnswers < 1) fail('config: chestAnswers (right answers that open a story chest) missing or below 1');
if (!Array.isArray(config.chestSlots) || !config.chestSlots.length || config.chestSlots.some(s => !['weapon', 'head', 'body', 'hands', 'feet', 'acc'].includes(s))) fail('config: chestSlots must list equipment slots');
if (!config.chestQuality || typeof config.chestQuality !== 'object' || Object.keys(config.chestQuality).some(q => !common.qualities.some(x => x.id === q)) || !Object.values(config.chestQuality).some(v => v > 0)) fail('config: chestQuality must weigh known qualities');
for (const k of ['enhanceGoldPerLevel', 'enhanceStonePerLevel', 'rerollGoldPerLevel', 'rerollStonePerLevel']) if (!(config[k] >= 0)) fail(`config: ${k} missing or below 0`);
for (const k of ['enhanceQualityMul', 'enhanceStoneQualityMul', 'rerollQualityMul', 'rerollStoneQualityMul']) if (!config[k] || typeof config[k] !== 'object' || common.qualities.some(q => !(config[k][q.id] > 0))) fail(`config: ${k} must give every quality a multiplier > 0`);
if (!config.itemSellOverride || typeof config.itemSellOverride !== 'object' || Object.entries(config.itemSellOverride).some(([id, g]) => !common.items[id] || !(g >= 0))) fail('config: itemSellOverride must map known item ids to a gold price ≥ 0');
if (!config.sellQualityMul || typeof config.sellQualityMul !== 'object' || common.qualities.some(q => !(config.sellQualityMul[q.id] > 0))) fail('config: sellQualityMul must give every quality a multiplier > 0');
if (!config.monsterBaseStats || typeof config.monsterBaseStats !== 'object') fail('config: monsterBaseStats missing');
for (const k of ['setSeriesLevelSpan', 'setDropRate', 'setBossDropRate', 'gemDropRate', 'gemUpgradeCount', 'gemUnequipCost', 'equipLegendaryRate', 'equipPowerFloor', 'equipPowerCeiling'])
  if (typeof config[k] !== 'number') fail(`config: ${k} missing or not a number`);
if (!Array.isArray(config.affixTierLevels) || !config.affixTierLevels.length || !Array.isArray(config.affixTierScale) || config.affixTierScale.length !== config.affixTierLevels.length) fail('config: affixTierLevels and affixTierScale must be matching arrays');
if (common.qualities.filter(q => q.id === 'set').length !== 1) fail('qualities: must define the set quality');
// the old sets are gone (equipment 3.0, user 2026-12-14); the new 套装词条 come in step 5
if (Object.values(common.equipment).some(e => e.quality === 'set')) fail('equipment: no base may have the set quality any more');
for (const a of common.affixes) { const nm = common.affixNames[a.attr]; if (!nm || nm.prefixes.length !== 10 || nm.suffixes.length !== 10 || new Set(nm.prefixes).size !== 10 || new Set(nm.suffixes).size !== 10) fail(`affix_names ${a.attr}: needs 10 different prefixes and 10 different suffixes`); }
Object.keys(common.affixNames).forEach(k => common.attributes.some(a => a.id === k) || fail(`affix_names ${k}: unknown attribute`));
common.qualities.forEach(q => { if (!(Number(q.affixMax) >= Number(q.affixes))) fail(`quality ${q.id}: affixMax must be ≥ affixes`); });
if (!(config.affixOffSlotWeight >= 0 && config.affixOffSlotWeight <= 1)) fail('config: affixOffSlotWeight must be 0–1');
// equipment 3.0 (design/skills-equipment-v3.md §3, §8): the two pools, the reroll layer, salvage stones
{
  const attrIds = new Set(common.attributes.map(a => a.id)), els = config.rerollElements ?? [];
  const known = id => id === 'dmg_*' || id === 'pen_*' ? els.every(e => attrIds.has(id.replace('*', e))) : attrIds.has(id);
  if (!Array.isArray(config.affixPool) || !config.affixPool.length || config.affixPool.some(a => !attrIds.has(a) || !common.affixes.some(x => x.attr === a))) fail('config: affixPool must list attributes that have affix rows');
  if (!Array.isArray(config.rerollPool) || config.rerollPool.some(a => !known(a)) || new Set(config.rerollPool).size !== config.rerollPool.length) fail('config: rerollPool must list different known attributes (dmg_* / pen_* need rerollElements)');
  const rr = config.rerollRate;
  if (!rr || !(rr.perLevel > 0) || !Array.isArray(rr.spread) || common.qualities.some(q => q.id !== 'white' && !(rr.coef?.[q.id] > 0))) fail('config: rerollRate needs perLevel, spread and a coef for every colour above white');
  const floors = ['green', 'blue', 'purple', 'orange', 'red'].map(q => rr.floor?.[q]);
  if (!(rr.earlyGrowth > 0 && rr.earlyGrowth < 1) || floors.some((v, i) => !Number.isFinite(v) || v < rr.min || (i && v <= floors[i - 1])))
    fail('config: rerollRate needs rising quality floors and earlyGrowth between 0 and 1');
  for (const a of config.rerollPool) if (!rr.attrs.includes(a) && !rr.half.includes(a) && !a.endsWith('*') && !common.affixes.some(x => x.attr === a)) fail(`config: reroll attribute ${a} has neither a rate scale nor affix rows`);
  const ss = config.salvageStones;
  if (!ss || !(ss.base > 0) || !(ss.perLevel >= 0) || common.qualities.some(q => q.id !== 'white' && !(ss.quality?.[q.id] > 0))) fail('config: salvageStones needs base, perLevel and a multiplier for every colour above white');
  common.qualities.forEach(q => { if (!Number.isInteger(Number(q.rerolls)) || !Number.isInteger(Number(q.lockMax)) || Number(q.lockMax) > Math.max(0, Number(q.rerolls) - 1)) fail(`quality ${q.id}: rerolls and lockMax (at most rerolls − 1) required`); });
}
// equipment 3.0 step 4 (§4, §5): 12 方向线, each row known; magic lines name their elements; the line config
{
  const attrIds = new Set(common.attributes.map(a => a.id)), schools = new Set((config.skillSchools ?? []).map(x => x.id)), lines = Object.values(common.dirLines);
  if (lines.length !== 13) fail(`dir_lines: expected 13 方向线, found ${lines.length}`);
  for (const l of lines) {
    if (!l.name || !l.attrs.length) fail(`dir_lines ${l.id}: name and attrs required`);
    for (const a of l.attrs) {
      if (a === 'dmg_*') { if (!l.elements.length || l.elements.some(e => !attrIds.has('dmg_' + e) || !common.affixes.some(x => x.attr === 'dmg_' + e))) fail(`dir_lines ${l.id}: dmg_* needs elements with dmg_ affix rows`); continue; }
      const rr = config.rerollRate;
      if (!attrIds.has(a) || (!rr.attrs.includes(a) && !rr.half.includes(a) && !common.affixes.some(x => x.attr === a))) fail(`dir_lines ${l.id}: ${a} is unknown or has neither a rate scale nor affix rows`);
    }
    for (const s of l.schools) if (!schools.has(s)) fail(`dir_lines ${l.id}: unknown school ${s}`);
  }
  const dl = config.dirLine;
  if (!dl || !common.qualities.some(q => q.id === dl.from) || !(dl.loadout >= 0 && dl.loadout <= 1) || !(dl.rerollWeight >= 1)) fail('config: dirLine needs from (a quality), loadout 0–1 and rerollWeight ≥ 1');
  if (!(config.dropLevelSpread >= 0)) fail('config: dropLevelSpread must be ≥ 0');
  // 主属性 (user 2026-12-14): attribute points and flat 体力 / 魔力, 5 rows per slot, shown by colour and level
  const mr = config.mainRows, mt = config.mainTemplate ?? {};
  if (!mr || common.qualities.some(q => !(mr.count?.[q.id] >= 1 && mr.count[q.id] <= mr.max)) || !(mr.max >= 1)) fail('config: mainRows needs a count (1 … max) for every colour and a max');
  for (const slot of ['weapon', 'weapon_staff', 'head', 'body', 'hands', 'feet', 'acc']) if (!Array.isArray(mt[slot]) || mt[slot].length < mr.max || mt[slot].some(a => !attrIds.has(a))) fail(`config: mainTemplate.${slot} needs ${mr.max} known attributes`);
  for (const k of ['dropQuality', 'bossDropQuality']) if (Object.keys(config[k] ?? {}).some(q => !common.qualities.some(x => x.id === q))) fail(`config: ${k} names an unknown quality`);
}
// equipment 3.0 step 5 (§6, §7): 11 set affixes, each on known 方向线 with known attributes; 10 legendaries, one per tier
{
  const attrIds = new Set(common.attributes.map(a => a.id)), sets = Object.values(common.setAffixes), sx = config.setAffix;
  if (sets.length !== 11) fail(`set_affixes: expected 11 sets, found ${sets.length}`);
  const SIX = ['crit_burst', 'combo_ramp', 'splash_crit', 'aftershock', 'heal_shield', 'weaken_turn', 'break_boost', 'control_dmg'];
  for (const st of sets) {
    if (!st.name || !st.emoji || !attrIds.has(st.attr)) fail(`set_affixes ${st.id}: name, emoji and a known row attribute required`);
    if (!st.lines.length || st.lines.some(l => !common.dirLines[l])) fail(`set_affixes ${st.id}: lines must be known 方向线`);
    for (const k of ['two', 'four']) for (const a of Object.keys(st[k])) if (!attrIds.has(a)) fail(`set_affixes ${st.id}: ${k} names unknown attribute ${a}`);
    if (!SIX.includes(st.six)) fail(`set_affixes ${st.id}: unknown 6-piece effect ${st.six}`);
    if (st.fourFx && !sx?.fourFxText?.[st.fourFx]) fail(`set_affixes ${st.id}: 4-piece effect ${st.fourFx} has no text`);
  }
  for (const l of Object.keys(common.dirLines)) if (!sets.some(st => st.lines.includes(l))) fail(`dir_lines ${l}: no set affix can appear on it`);
  if (!sx || common.qualities.some(q => !(sx.rate?.[q.id] >= 0)) || !(sx.bossMul >= 1) || !(sx.max <= 1) || !(sx.maxPieces >= 6) || !(sx.tierSpan > 0)) fail('config: setAffix needs a rate per colour, bossMul, max, maxPieces and tierSpan');
  const tiers = config.legendTiers ?? [];
  if (tiers.length !== 10 || tiers.some(id => !common.equipment[id]?.effectId)) fail('config: legendTiers must name 10 legendaries');
  tiers.forEach((id, i) => { const L = common.equipment[id]?.level ?? 0; if (L < i * 10 + 1 || L > i * 10 + 10) fail(`legendary ${id}: its level ${L} is not in tier ${i + 1}`); });
  for (const [old, now] of Object.entries(config.legacyLegends ?? {})) if (!tiers.includes(now) || common.equipment[old]) fail(`config: legacyLegends ${old} → ${now} must map a removed piece to a legendary`);
}
for (const a of common.affixes) if (!Number.isInteger(Number(a.tier)) || !Number.isInteger(Number(a.levelMin)) || !a.prefix || !a.suffix || !(a.max >= a.min)) fail(`affixes ${a.id}: tier, levelMin, range and naming are required`);
// 地宫挑战 (GDD §5.8)
for (const k of ['floors', 'unlockLevel', 'winsPerFloor', 'levelStart', 'levelPerFloor', 'enemiesMin', 'enemiesMax', 'bossEvery', 'ownRes', 'expK', 'goldK', 'equipRate', 'roundPower'])
  if (typeof config.dungeon?.[k] !== 'number') fail(`config: dungeon.${k} missing or not a number`);
if (config.fieldExpFights !== undefined && !(config.fieldExpFights > 0)) fail('config: fieldExpFights must be > 0');
for (const k of ['expFights', 'bossExpMul']) if (config.dungeon[k] !== undefined && !(config.dungeon[k] > 0)) fail(`config: dungeon.${k} must be > 0`);
if (config.dungeon.floors < 1 || config.dungeon.winsPerFloor < 1 || config.dungeon.enemiesMin < 1 || config.dungeon.enemiesMax < config.dungeon.enemiesMin) fail('config: dungeon numbers out of range');
if (typeof config.dungeon.statMul !== 'object' || !Array.isArray(config.dungeon.drops) || !Array.isArray(config.dungeon.rounds) || !config.dungeon.rounds.length || config.dungeon.rounds.some(r => !r.prefix || typeof r.tint !== 'number')) fail('config: dungeon.statMul / drops / rounds missing');
if (!Array.isArray(config.dungeon.floorRewards) || !config.dungeon.floorRewards.some(r => r.every === 1)) fail('config: dungeon.floorRewards needs a tier with every 1');
for (const r of config.dungeon.floorRewards ?? []) {
  for (const id of Object.keys(r.items ?? {})) if (!common.items[id]) fail(`config: dungeon.floorRewards ${r.name}: unknown item ${id}`);
  if (r.equip && r.equip !== 'boss' && !common.qualities.some(q => q.id === r.equip)) fail(`config: dungeon.floorRewards ${r.name}: unknown quality ${r.equip}`);
}
if (!Array.isArray(config.bondLevels) || config.bondLevels.some((v, i, a) => i && v <= a[i - 1])) fail('config: bondLevels must be a rising list');
if (config.placementPass > config.placementPer) fail('config: placementPass is more than placementPer');
for (const k of ['nameMin', 'nameMax', 'renameGold', 'avatarChangeGold']) if (typeof config[k] !== 'number') fail(`config: ${k} missing`);
for (const a of common.names.adj) for (const n of common.names.noun) if ([...a + n].length > config.nameMax) fail(`names: random name ${a + n} is longer than nameMax`);
for (const r of cb.review_schedule) (common.reviewSchedule[r.kind] ??= [])[r.node - 1] = r.gapDays;
for (const r of cb.forge_rates) common.forgeRates[r.level] = r.rate;
common.forgeRates[0] = 1;
const attrIds = new Set(common.attributes.map(a => a.id));
const elIds = new Set(common.elements.map(e => e.id));
const rankIds = new Set(common.ranks.map(r => r.id));
const qIds = common.qualities.map(q => q.id);
for (const k of ['word', 'sentence', 'grammar']) if (!common.reviewSchedule[k]?.length) fail(`review_schedule: no nodes for ${k}`);
const checkStats = (s, where) => Object.keys(s ?? {}).forEach(k => attrIds.has(k) || fail(`${where}: unknown attribute ${k}`));

/* ================= knowledge ================= */
/* The word bank is graded by band (小学低 → 雅思), never by region: the child picks a grade, a short test finds the
   start, and battles / trials ask from there. Sentences are linked to the words in them automatically, so a
   sentence waits until its words are known and can be taken apart word by word (gloss). */
const kb = await readBook('assets/content-src/knowledge.xlsx');
// extra banks (bulk imports per band, grammar.xlsx) live in assets/content-src/knowledge/*.xlsx with the same words / sentences / gloss / grammar sheets
if (existsSync('assets/content-src/knowledge')) for (const f of readdirSync('assets/content-src/knowledge').filter(f => f.endsWith('.xlsx')).sort()) {
  const extra = await readBook('assets/content-src/knowledge/' + f);
  for (const k of ['words', 'sentences', 'gloss', 'forms', 'grammar', 'grammar_help']) if (extra[k]) kb[k] = [...(kb[k] ?? []), ...extra[k]];
}
const bands = (kb.bands ?? []).sort((x, y) => x.order - y.order).map(b => ({ id: b.id, name: b.name, grades: b.grades, desc: b.desc }));
const bandIdx = new Map(bands.map((b, i) => [b.id, i]));
const POS = new Set(['n', 'v', 'adj', 'adv', 'num', 'int', 'prep', 'pron', 'func']);
const help = new Map((kb.grammar_help ?? []).map(h => [h.id, h]));
const knowledge = {
  bands,
  words: kb.words.map(w => ({ id: w.id, kind: 'word', en: String(w.en), zh: w.zh, emoji: w.emoji ?? '', tags: w.tags, order: w.order,
    band: w.band || 'p1', pos: w.pos || 'n',
    // core words take the full ladder + 30-day review; the rest a short ladder + one next-day check (GDD §4.7)
    core: w.core === '' || w.core === undefined ? String(w.band || 'p1').startsWith('p') : !!Number(w.core),
    example: { en: w.exEn, zh: w.exZh, chunks: String(w.exEn).split(/\s+/).filter(Boolean) }, ctx: [] })),
  sentences: kb.sentences.map(s => ({ id: s.id, kind: 'sentence', en: s.en, zh: s.zh, chunks: String(s.en).split(/\s+/).filter(Boolean), blank: s.blank,
    requires: s.requires ?? [], order: s.order, band: s.band || 'p1', core: true, gloss: [] })),
  // the teaching side (grammar-help.xlsx › grammar_help): tip, lesson card, and a 「为什么」 per wrong sentence / choice / make row
  grammar: kb.grammar.map(g => {
    const h = help.get(g.id) ?? {}, choices = g.choices ?? [], make = g.make ?? [];
    return { id: g.id, kind: 'grammar', title: g.title, explain: g.explain, tip: h.tip || g.explain, lesson: h.lesson?.length ? h.lesson : [g.explain],
      examples: g.examples, wrongs: g.wrongs, wrongWhy: h.wrongWhy ?? [],
      choices: choices.map((c, i) => ({ ...c, why: h.choiceWhy?.[i] ?? '' })), make: make.map((m, i) => ({ ...m, why: h.makeWhy?.[i] ?? '' })),
      requires: g.requires, order: g.order, band: g.band || 'p1', core: true };
  }),
};
const kIds = new Set();
for (const k of [...knowledge.words, ...knowledge.sentences, ...knowledge.grammar]) { if (kIds.has(k.id)) fail(`knowledge: duplicate id ${k.id}`); kIds.add(k.id); }
for (const k of [...knowledge.words, ...knowledge.sentences, ...knowledge.grammar]) if (!bandIdx.has(k.band)) fail(`${k.id}: unknown band ${k.band}`);
for (const w of knowledge.words) {
  if (!w.id.startsWith('w:')) fail(`word ${w.id}: id must start with w:`);
  if (!/^[a-z]+$/i.test(w.en)) fail(`word ${w.id}: letter tiles need a single word of letters`);
  if (w.example.chunks.length < 2) fail(`word ${w.id}: example sentence is too short`);
  if (!POS.has(w.pos)) fail(`word ${w.id}: unknown part of speech ${w.pos}`);
}
// token → word (by simple English endings) and → gloss
const wordByEn = new Map(knowledge.words.map(w => [w.en.toLowerCase(), w]));
const glossMap = new Map((kb.gloss ?? []).map(g => [String(g.en).toLowerCase(), g.zh]));
const bare = tok => tok.toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
// irregular forms (brought → bring) come from the bulk import's forms sheet
const irregular = new Map((kb.forms ?? []).map(f => [String(f.form).toLowerCase(), String(f.lemma).toLowerCase()]));
function forms(t) {
  const c = [t];
  if (irregular.has(t)) c.push(irregular.get(t));
  if (t.endsWith("'s")) c.push(t.slice(0, -2));
  if (t.endsWith('ies') || t.endsWith('ied')) c.push(t.slice(0, -3) + 'y');
  if (t.endsWith('es')) c.push(t.slice(0, -2));
  if (t.endsWith('s')) c.push(t.slice(0, -1));
  if (t.endsWith('ed')) { c.push(t.slice(0, -2), t.slice(0, -1)); if (/(.)\1ed$/.test(t)) c.push(t.slice(0, -3)); }
  if (t.endsWith('ing')) { c.push(t.slice(0, -3), t.slice(0, -3) + 'e'); if (/(.)\1ing$/.test(t)) c.push(t.slice(0, -4)); }
  return c;
}
function lookup(tok) {
  const t = bare(tok), c = forms(t);
  const w = c.map(x => wordByEn.get(x)).find(Boolean);
  const zh = glossMap.get(t) ?? w?.zh ?? c.map(x => glossMap.get(x)).find(Boolean) ?? '';
  return { w, zh };
}
const noGloss = new Set();
for (const s of knowledge.sentences) {
  if (s.blank < 0 || s.blank >= s.chunks.length) fail(`sentence ${s.id}: blank ${s.blank} is outside the sentence`);
  s.requires.forEach(r => kIds.has(r) || fail(`sentence ${s.id}: requires unknown ${r}`));
  const need = new Set(s.requires);
  s.gloss = s.chunks.map(ch => {
    const { w, zh } = lookup(ch);
    if (!zh && /[a-z]/i.test(ch)) noGloss.add(bare(ch));
    // a sentence waits for its words of the same band or below (a harder word is only glossed)
    if (w && bandIdx.get(w.band) <= bandIdx.get(s.band)) need.add(w.id);
    if (w && !w.ctx.includes(s.id) && w.ctx.length < 4) w.ctx.push(s.id);
    return { en: ch, zh, word: w?.id ?? '' };
  });
  s.requires = [...need];
}
if (noGloss.size) console.warn(`gloss missing (add to the gloss sheet): ${[...noGloss].join(', ')}`);
// 词形选择 (GDD §4.2, 2026-12-12): each word's forms (gen-word-forms.mjs from ECDICT): p past, d past participle, i -ing,
// 3 -s (verbs), s plural (nouns), r / t -er / -est (adjectives)
if (existsSync('assets/content-src/knowledge/word-forms.json')) {
  const wf = JSON.parse(readFileSync('assets/content-src/knowledge/word-forms.json', 'utf8'));
  for (const w of knowledge.words) { const f = wf[w.en.toLowerCase()]; if (f) w.forms = f; }
}
// 补全对话 (GDD §4.2, 2026-12-12): the reply to a question sentence (dialogues.json, keyed by sentence id)
if (existsSync('assets/content-src/knowledge/dialogues.json')) {
  const dl = JSON.parse(readFileSync('assets/content-src/knowledge/dialogues.json', 'utf8'));
  for (const [id, r] of Object.entries(dl)) {
    if (id.startsWith('_')) continue;
    const s = knowledge.sentences.find(x => x.id === id);
    if (!s) fail(`dialogues.json: unknown sentence ${id}`);
    else if (!r?.en || !r?.zh) fail(`dialogues.json: ${id} needs en and zh`);
    else s.reply = { en: r.en, zh: r.zh };
  }
}
for (const g of knowledge.grammar) {
  g.requires.forEach(r => kIds.has(r) || fail(`grammar ${g.id}: requires unknown ${r}`));
  if (g.examples.length < 1 || g.wrongs.length < 2) fail(`grammar ${g.id}: needs ≥1 example and ≥2 wrong sentences`);
  g.choices.forEach((c, i) => c.options.includes(c.answer) || fail(`grammar ${g.id}: choice ${i + 1} answer is not an option`));
  if (!g.make.length) fail(`grammar ${g.id}: needs at least one make (造句) row`);
  const h = help.get(g.id);
  if (!h) { fail(`grammar ${g.id}: no row in grammar_help (tools/content/seed-grammar-help.mjs)`); continue; }
  for (const [what, n, list] of [['wrongWhy', g.wrongs.length, h.wrongWhy], ['choiceWhy', g.choices.length, h.choiceWhy], ['makeWhy', g.make.length, h.makeWhy]])
    if ((list ?? []).length !== n) fail(`grammar_help ${g.id}: ${what} has ${(list ?? []).length} lines, the point has ${n}`);
}
for (const id of help.keys()) if (!knowledge.grammar.some(g => g.id === id)) fail(`grammar_help: unknown grammar point ${id}`);

/* ================= regions ================= */
const regions = [];
const speechVoices = {};
const storySpeech = []; // [english, voice] from bilingual story lines "English ｜ 中文"
const NARRATOR = 'af_heart';
const heroVoices = [...new Set(common.avatars.map(a => a.voice))]; // a hero line is voiced once per hero voice
for (const dir of readdirSync('assets/content-src/regions')) {
  const base = `assets/content-src/regions/${dir}`;
  if (!statSync(base).isDirectory()) continue;
  if (!existsSync(`${base}/region.xlsx`)) { fail(`${base}: missing region.xlsx`); continue; }
  const rb = await readBook(`${base}/region.xlsx`);
  const meta = kv(rb.region);
  if (meta.id !== dir) fail(`${base}: region id "${meta.id}" must match the folder name`);
  const inkSrc = existsSync(`${base}/story.ink`) ? readFileSync(`${base}/story.ink`, 'utf8') : '';
  let ink = null;
  try {
    const comp = new Compiler(inkSrc);
    ink = JSON.parse(comp.Compile().ToJson());
    comp.errors.forEach(e => fail(`${dir}/story.ink: ${e}`));
    new Story(ink); // make sure it loads
  } catch (e) { fail(`${dir}/story.ink: ${e.message}`); }
  // knot bodies for tag checks
  const knots = {};
  inkSrc.split(/^===\s*/m).slice(1).forEach(part => {
    const name = part.match(/^(\w+)/)?.[1];
    if (name) knots[name] = part;
  });
  const tagsOf = knot => [...(knots[knot] ?? '').matchAll(/#\s*(\w+)\s*:?\s*([^\n#]*)/g)].map(m => ({ tag: m[1], arg: m[2].trim() }));
  const voices = {};
  Object.entries(meta.voice ?? {}).forEach(([k, v]) => { voices[k] = v; });
  Object.assign(speechVoices, voices);
  // every voice is an American one (af_* / am_*); every speaker of a line has one, the hero has one per look
  for (const [k, v] of Object.entries(voices)) if (!/^a[fm]_[a-z]+$/.test(v)) fail(`${dir}: voice.${k} "${v}" is not an American Kokoro voice`);
  const lineVoices = who => {
    if (who === 'hero') return heroVoices;
    if (who && !voices[who]) fail(`${dir}: no voice.${who} in region.xlsx for its lines`);
    return [voices[who ?? 'narrator'] ?? voices.narrator ?? NARRATOR];
  };
  for (const raw of inkSrc.split(/\r?\n/)) {
    // the English of a cutscene instruction (# tap / # drag / # timing) is read aloud too
    for (const t of raw.matchAll(/#\s*(tap|drag|timing)\s*:?\s*([^\n#]*)/g)) {
      let d = null;
      try { d = parseDirection({ tag: t[1], arg: t[2].trim() }); } catch { /* reported by the tag checks below */ }
      const en = d && 'prompt' in d && d.prompt.includes('｜') ? d.prompt.split('｜')[0].trim() : '';
      if (en) storySpeech.push([en, voices.narrator ?? NARRATOR]);
    }
    if (raw.trim().startsWith('#')) continue;
    const line = raw.trim().replace(/^[-*]\s*\[?/, '').replace(/\]\s*$/, '');
    const m = line.match(/^(?:@(\w+)\s+)?(.+?)\s*｜/);
    if (!m || line.startsWith('//') || m[2].includes('{')) continue; // lines with the hero's name are spoken by the device voice
    let en = m[2].replace(/^.*[\u4e00-\u9fff：]\s*/, '').trim(); // a Chinese lead-in before the English is not spoken
    if (en.includes(BLANK)) { // a # word line is read out once its blank is filled
      const wt = raw.match(/#\s*word\s*:?\s*([^\n#]*)/);
      try { en = wt ? fillBlank(en, parseWord(wt[1].trim()).answer) : ''; } catch { en = ''; /* reported by the checks below */ }
    }
    if (en) for (const v of lineVoices(m[1])) storySpeech.push([en, v]);
  }

  const region = {
    id: meta.id, name: meta.name, emoji: meta.emoji, order: meta.order, desc: meta.desc,
    recLevel: meta.recLevel, unlockAfter: meta.unlockAfter || '', themeTags: String(meta.themeTags ?? '').split('|').filter(Boolean),
    bg: (meta.bg ?? ['0xbfe6ff', '0xcdeccf']).map(hex), finalBattle: meta.finalBattle, titleReward: meta.titleReward, storyPet: meta.storyPet || '', eggs: String(meta.eggs ?? '').split('|').filter(Boolean),
    chapters: rb.chapters.map(c => {
      const tags = tagsOf(c.knot);
      return { knot: c.knot, title: c.title, recLevel: c.recLevel, battle: tags.find(t => t.tag === 'battle')?.arg ?? '', explore: tags.find(t => t.tag === 'explore')?.arg ?? '', tags: tags.map(t => t.tag) };
    }),
    monsters: byId(rb.monsters.map(m => ({ ...m, res: m.res ?? {}, intents: m.intents ?? [], drops: m.drops ?? [], boss: bool(m.boss), phase2At: m.phase2At || 0 })), `${dir} monsters`),
    battles: byId(rb.battles.map(b => ({ ...b, firstReward: b.firstReward ?? {}, reward: b.reward ?? {}, repeatable: bool(b.repeatable), field: bool(b.field), opensAt: b.opensAt ? String(b.opensAt).trim() : '' })), `${dir} battles`),
    npcs: byId(rb.npcs.map(n => ({ ...n, shop: n.shop ?? [], companion: bool(n.companion) })), `${dir} npcs`),
    quests: byId(rb.quests.map(q => ({ ...q, reward: q.reward ?? {}, bond: q.bond ?? {}, requires: q.requires || '' })), `${dir} quests`),
    commissions: rb.commissions ?? [],
    // level = adventure level needed to wear it; left empty → the region's first recommended level
    equipment: byId((rb.equipment ?? []).map(e => equipRow(e, recLevelOf(rb))), `${dir} equipment`),
    items: byId((rb.items ?? []).map(i => ({ ...i, value: i.value ?? {}, quality: i.quality || 'white' })), `${dir} items`),
    ink, voices,
    inkVars: [...inkSrc.matchAll(/^VAR\s+(\w+)/gm)].map(m => m[1]).filter(v => v !== 'hero'),
    bondScenes: Object.keys(knots).map(k => k.match(/^bond_(\w+)_(\d+)$/)).filter(Boolean).map(m => ({ knot: m[0], npc: m[1], level: Number(m[2]) })),
    explores: existsSync(`${base}/explore.json`) ? JSON.parse(readFileSync(`${base}/explore.json`, 'utf8')) : {},
  };
  for (const [id, e] of Object.entries(region.explores)) {
    e.id = id;
    const lines = [...e.intro, ...e.outro, ...e.steps.map(s => s.say), ...e.steps.flatMap(s => s.kind === 'choose' ? s.options.map(o => o.en) : [])];
    for (const l of lines) {
      const m = String(l).match(/^(?:@(\w+)\s+)?(.+?)\s*｜/);
      if (m && !m[2].includes('{')) for (const v of lineVoices(m[1])) storySpeech.push([m[2].trim(), v]);
    }
    for (const o of e.objects) storySpeech.push([o.en, voices.narrator ?? NARRATOR]);
  }
  // merge region-local tables into the global ones (for reference checks; the game merges them at load too)
  Object.assign(common.equipment, region.equipment);
  Object.assign(common.items, region.items);
  regions.push({ region, knots, tagsOf, base });
}

/* ================= cross-reference checks ================= */
const skillIds = new Set(Object.keys(common.skills));
const itemOk = id => !!common.items[id];
const equipOk = id => !!common.equipment[id];
const checkReward = (r, where) => {
  Object.keys(r?.items ?? {}).forEach(i => itemOk(i) || fail(`${where}: reward item ${i} unknown`));
  (r?.equip ?? []).forEach(e => equipOk(e) || fail(`${where}: reward equipment ${e} unknown`));
  (r?.skill ?? []).forEach(s => skillIds.has(s) || fail(`${where}: reward skill ${s} unknown`));
  if (r?.pet && !common.pets[r.pet]) fail(`${where}: reward pet ${r.pet} unknown`);
};
const setPieceIds = new Set(Object.values(common.sets ?? {}).flatMap(x => x.pieces));
const shopRef = (s, where) => (s.startsWith('equip:') ? equipOk(s.slice(6)) : itemOk(s)) || fail(`${where}: ${s} unknown`);

for (const s of Object.values(common.skills)) {
  if (!elIds.has(s.element)) fail(`skill ${s.id}: unknown element ${s.element}`);
  if (!['single', 'two', 'three', 'all', 'self', 'ally', 'ally2'].includes(s.target)) fail(`skill ${s.id}: target must be single/two/three/all/self/ally/ally2`);
  if (!rankIds.has(s.unlockRank)) fail(`skill ${s.id}: unknown rank ${s.unlockRank}`);
}
common.levelRewards.forEach(r => {
  if (r.skill && !skillIds.has(r.skill)) fail(`level_rewards ${r.level}: unknown skill ${r.skill}`);
  Object.keys(r.items).forEach(id => itemOk(id) || fail(`level_rewards ${r.level}: unknown item ${id}`));
});
const WTYPES = ['staff', 'sword', 'blade', 'hammer', 'bow'];
Object.values(common.equipment).forEach(e => e.slot !== 'weapon' || WTYPES.includes(e.wtype) || fail(`equipment ${e.id}: unknown weapon type ${e.wtype}`));
Object.values(common.skills).forEach(s => !s.weapon || WTYPES.includes(s.weapon) || fail(`skill ${s.id}: unknown weapon type ${s.weapon}`));
for (const k of Object.keys(config.pointStats ?? {})) attrIds.has(k) || fail(`config pointStats: unknown attribute ${k}`);
for (const [k, g] of Object.entries(config.heroPointStats ?? {})) {
  (config.pointStats ?? {})[k] !== undefined || fail(`config heroPointStats: ${k} is not a point stat`);
  for (const a of Object.keys(g)) attrIds.has(a) || fail(`config heroPointStats.${k}: unknown attribute ${a}`);
}
Object.values(common.items).forEach(i => {
  if (i.kind === 'book' && !skillIds.has(i.value.skill)) fail(`item ${i.id}: book teaches unknown skill`);
  if (i.kind === 'egg' && !common.pets[i.value.pet]) fail(`item ${i.id}: egg hatches unknown pet`);
  if (!qIds.includes(i.quality)) fail(`item ${i.id}: unknown quality ${i.quality}`);
});
Object.values(common.equipment).forEach(e => { checkStats(e.stats, `equipment ${e.id}`); if (!(e.level >= 1)) fail(`equipment ${e.id}: level must be ≥ 1`); checkStats(e.special, `equipment ${e.id} special`); if (Object.keys(e.special).length && !e.lore) fail(`equipment ${e.id}: a special needs its lore text`); if (!qIds.includes(e.quality)) fail(`equipment ${e.id}: unknown quality`); });
common.qualities.forEach(q => rankIds.has(q.rank) || fail(`quality ${q.id}: unknown rank`));
common.affixes.forEach(a => attrIds.has(a.attr) || fail(`affix ${a.id}: unknown attribute ${a.attr}`));
const PET_ROLES = new Set(['physical', 'magic', 'defense', 'hp', 'support']);
Object.values(common.pets).forEach(p => {
  if (!skillIds.has(p.skill)) fail(`pet ${p.id}: unknown skill ${p.skill}`);
  checkStats(p.passive, `pet ${p.id} passive`);
  // 2026-12-11 宠物定位（GDD §8）: every form names one of the five roles, a style and a species growth rate
  if (!PET_ROLES.has(p.role)) fail(`pet ${p.id}: role must be physical / magic / defense / hp / support (got ${p.role})`);
  if (!p.style) fail(`pet ${p.id}: no style`);
  if (!(Number(p.rate) > 0)) fail(`pet ${p.id}: rate must be > 0`);
  // 混合定位（GDD §8, design/pet-roles.md）: role2 and style2 go together or not at all
  if (p.role2 && !PET_ROLES.has(p.role2)) fail(`pet ${p.id}: role2 must be one of the five roles (got ${p.role2})`);
  if (!!p.role2 !== !!p.style2) fail(`pet ${p.id}: role2 and style2 must be set together`);
});
const evoIds = new Set();
common.petEvolutions.forEach(e => {
  const w = `pet_evolutions ${e.id}`;
  if (evoIds.has(e.id)) fail(`${w}: duplicate id`); evoIds.add(e.id);
  if (!common.pets[e.from]) fail(`${w}: from ${e.from} is not a pet`);
  if (!common.pets[e.to]) fail(`${w}: to ${e.to} is not a pet`);
  if (e.from === e.to) fail(`${w}: evolves into itself`);
  if (!(e.level >= 1)) fail(`${w}: level must be ≥ 1`);
  Object.keys(e.items).forEach(id => itemOk(id) || fail(`${w}: unknown item ${id}`));
  if (common.petEvolutions.filter(x => x.from === e.from).length > 1 && !e.line) fail(`${w}: a branch needs its line name`);
});
const setOf = {};
Object.values(common.sets).forEach(s => {
  if (s.pieces.length < 2) fail(`set ${s.id}: needs at least 2 pieces`);
  s.pieces.forEach(p => { equipOk(p) || fail(`set ${s.id}: unknown piece ${p}`); if (setOf[p]) fail(`set ${s.id}: ${p} is already in ${setOf[p]}`); setOf[p] = s.id; });
  for (const [n, st] of Object.entries(s.bonus)) { if (!(Number(n) >= 2 && Number(n) <= s.pieces.length)) fail(`set ${s.id}: bonus at ${n} pieces is out of range`); checkStats(st, `set ${s.id} bonus ${n}`); }
});
for (const k of ['pointResetItems']) Object.keys(config[k] ?? {}).forEach(id => itemOk(id) || fail(`config ${k}: unknown item ${id}`));
common.checkinDays.forEach((r, i) => Object.keys(r.items ?? {}).forEach(id => itemOk(id) || fail(`checkin day ${i + 1}: unknown item ${id}`)));
common.checkinChests.forEach(r => Object.keys(r.items ?? {}).forEach(id => itemOk(id) || fail(`checkin chest ${r.need || 'full'}: unknown item ${id}`)));
Object.values(common.levelStats).length || fail('level_stats is empty');

const allMonsters = Object.assign({}, ...regions.map(r => r.region.monsters));
const regionIds = new Set(regions.map(r => r.region.id));
// battles, quests, commissions, monsters, NPCs and explore scenes are looked up by id across every book (findBattle, the save's
// quest and commission records), so an id may be used by one book only
for (const kind of ['battles', 'quests', 'monsters', 'npcs', 'explores', 'commissions']) {
  const seen = new Map();
  for (const { region: r } of regions) {
    const ids = Array.isArray(r[kind]) ? r[kind].map(x => x.id) : Object.keys(r[kind] ?? {});
    for (const id of ids) seen.has(id) ? fail(`${kind} id ${id} is used by both ${seen.get(id)} and ${r.id}`) : seen.set(id, r.id);
  }
}
for (const { region: r, knots, tagsOf } of regions) {
  const w = r.id;
  if (r.unlockAfter && !regionIds.has(r.unlockAfter)) fail(`${w}: unlockAfter ${r.unlockAfter} is not a region`);
  if (!r.battles[r.finalBattle]) fail(`${w}: finalBattle ${r.finalBattle} unknown`);
  if (r.storyPet && !common.pets[r.storyPet]) fail(`${w}: storyPet ${r.storyPet} is not a pet`);
  // eggs a region's monsters drop: egg items only, so only this map's pets (GDD §8)
  (r.eggs ?? []).forEach(e => common.items[e]?.kind === 'egg' || fail(`${w} eggs: ${e} is not an egg item`));
  for (const m of Object.values(r.monsters)) {
    if (!elIds.has(m.element)) fail(`${w} monster ${m.id}: unknown element`);
    checkStats(m.res, `${w} monster ${m.id} res`);
    // a hit on ≥ 100 % resistance only does 1 damage (equipment 3.0 §5), so a monster's must stay below it
    for (const [k, v] of Object.entries(m.res ?? {})) if (/^res_/.test(k) && !(Number(v) < 1)) fail(`${w} monster ${m.id}: ${k} ${v} must be below 1 (100 %)`);
    if (!m.intents.length) fail(`${w} monster ${m.id}: needs at least one intent`);
    m.intents.forEach(i => { if (i.kind === 'summon' && !allMonsters[i.summon]) fail(`${w} monster ${m.id}: summons unknown ${i.summon}`); });
    m.intents.forEach(i => ['attack', 'skill', 'sweep', 'drain'].includes(i.kind) || fail(`${w} monster ${m.id}: move ${i.kind} is not an attack (monsters only attack and use skill attacks, GDD §5.8)`));
    m.drops.forEach(d => d.item === 'gold' || shopRef(d.item, `${w} monster ${m.id} drop`));
  }
  for (const b of Object.values(r.battles)) {
    if (!Array.isArray(b.waves) || !b.waves.length) fail(`${w} battle ${b.id}: waves must be [[monster,...],...]`);
    else b.waves.flat().forEach(m => allMonsters[m] || fail(`${w} battle ${b.id}: unknown monster ${m}`));
    if (b.opensAt && !r.chapters.some(c => c.knot === b.opensAt)) fail(`${w} battle ${b.id}: opensAt ${b.opensAt} is not a chapter`);
    checkReward(b.firstReward, `${w} battle ${b.id}`); checkReward(b.reward, `${w} battle ${b.id}`);
  }
  // a wrong turn in the story: "# fail: why" (shown to the child) ends the run; there must be a reason
  for (const [name, body] of Object.entries(knots)) for (const m of body.matchAll(/#\s*fail\b\s*:?\s*([^\n#]*)/g)) if (!m[1].trim()) fail(`${w}: knot ${name} has a "# fail" without a reason`);
  for (const c of r.chapters) {
    if (c.explore && !r.explores[c.explore]) fail(`${w}: chapter ${c.knot} explore ${c.explore} not in explore.json`);
    if (!knots[c.knot]) fail(`${w}: chapter knot ${c.knot} not in story.ink`);
    if (c.battle && !r.battles[c.battle]) fail(`${w}: chapter ${c.knot} battle ${c.battle} unknown`);
  }
  for (const n of Object.values(r.npcs)) {
    if (n.knot && !knots[n.knot]) fail(`${w} npc ${n.id}: knot ${n.knot} not in story.ink`);
    // a shop can also teach a skill (skill:<id>, priced by skills.learnPoints); set gear is never sold (GDD §7.4)
    n.shop.forEach(s => s.startsWith('skill:')
      ? (common.skills[s.slice(6)]?.learnPoints > 0 || fail(`${w} npc ${n.id} shop: ${s} unknown or has no learnPoints`))
      : shopRef(s, `${w} npc ${n.id} shop`));
    n.shop.forEach(s => s.startsWith('equip:') && setPieceIds.has(s.slice(6)) && fail(`${w} npc ${n.id} shop: ${s} is set gear (drops only)`));
  }
  for (const q of Object.values(r.quests)) {
    if (!r.npcs[q.giver]) fail(`${w} quest ${q.id}: giver ${q.giver} unknown`);
    if (q.goal.kind === 'kill' && !allMonsters[q.goal.target]) fail(`${w} quest ${q.id}: unknown monster ${q.goal.target}`);
    if (q.goal.kind === 'collect' && !itemOk(q.goal.target)) fail(`${w} quest ${q.id}: unknown item ${q.goal.target}`);
    if (q.requires && !q.requires.startsWith('chapter:') && !r.quests[q.requires]) fail(`${w} quest ${q.id}: requires unknown ${q.requires}`);
    Object.keys(q.bond).forEach(b => r.npcs[b] || fail(`${w} quest ${q.id}: bond with unknown npc ${b}`));
    checkReward(q.reward, `${w} quest ${q.id}`);
  }
  r.commissions.forEach(c => { allMonsters[c.target] || fail(`${w} commission ${c.id}: unknown monster`); checkReward(c.reward, `${w} commission ${c.id}`); });
  // exploration scenes
  const wordIds = new Set([...knowledge.words, ...knowledge.sentences, ...knowledge.grammar].map(k => k.id));
  for (const e of Object.values(r.explores)) {
    const ew = `${w} explore ${e.id}`, objs = new Set(e.objects.map(o => o.id));
    if (!['meadow', 'forest', 'indoor'].includes(e.look)) fail(`${ew}: look must be meadow/forest/indoor`);
    if (!e.steps?.length) fail(`${ew}: needs at least one step`);
    for (const o of e.objects) if (o.word && !wordIds.has(o.word)) fail(`${ew} object ${o.id}: unknown word ${o.word}`);
    e.steps.forEach((st, i) => {
      if (st.word && !wordIds.has(st.word)) fail(`${ew} step ${i + 1}: unknown word ${st.word}`);
      if (!String(st.say).includes('｜')) fail(`${ew} step ${i + 1}: say must be "English ｜ 中文"`);
      if (st.kind === 'find') { st.answer.forEach(a => objs.has(a) || fail(`${ew} step ${i + 1}: answer ${a} is not an object`)); if ((st.need ?? st.answer.length) > st.answer.length) fail(`${ew} step ${i + 1}: need > answers`); }
      else if (st.kind === 'choose') { if (!(st.answer >= 0 && st.answer < st.options.length)) fail(`${ew} step ${i + 1}: answer out of range`); }
      else if (st.kind === 'spell') { if (!/^[a-z]+$/.test(st.spell)) fail(`${ew} step ${i + 1}: spell must be lower-case letters`); }
      else fail(`${ew} step ${i + 1}: unknown kind ${st.kind}`);
    });
    checkReward(e.reward, ew);
  }
  // ink tags
  for (const k of Object.keys(knots)) for (const { tag, arg } of tagsOf(k)) {
    const a = arg.split(/\s+/)[0];
    if (tag === 'battle' && !r.battles[a]) fail(`${w} ink ${k}: # battle ${a} unknown`);
    if (tag === 'explore' && !r.explores[a]) fail(`${w} ink ${k}: # explore ${a} unknown`);
    if (tag === 'skill' && !skillIds.has(a)) fail(`${w} ink ${k}: # skill ${a} unknown`);
    if (tag === 'pet' && !common.pets[a]) fail(`${w} ink ${k}: # pet ${a} unknown`);
    if (tag === 'give' && !itemOk(a)) fail(`${w} ink ${k}: # give ${a} unknown`);
    if (tag === 'equip' && !equipOk(a)) fail(`${w} ink ${k}: # equip ${a} unknown`);
  }
  // cutscene stage directions (GDD §10.8): well formed, known characters, a stage picture, things to tap that exist
  for (const k of Object.keys(knots)) {
    const props = new Set(tagsOf(k).filter(t => t.tag === 'prop').map(t => t.arg.split(/\s+/)[0]));
    const isWho = x => x === 'hero' || !!r.npcs[x] || !!r.monsters[x]; // monsters can act on a stage too
    for (const t of tagsOf(k)) {
      let d;
      try { d = parseDirection(t); } catch (e) { fail(`${w} ink ${k}: ${e.message}`); continue; }
      if (!d) continue;
      const n = namesIn(d);
      for (const x of n.who) if (!isWho(x)) fail(`${w} ink ${k}: # ${t.tag} ${x} is not an npc (or hero)`);
      for (const x of n.props) if (!props.has(x)) fail(`${w} ink ${k}: # ${t.tag} prop ${x} is never put down with # prop`);
      if (d.op === 'tap' && !isWho(d.target) && !props.has(d.target)) fail(`${w} ink ${k}: # tap ${d.target} is neither a character nor a prop`);
      if (d.op === 'drag' && !isWho(d.target)) fail(`${w} ink ${k}: # drag target ${d.target} is not a character`);
      if (d.op === 'stage' && !existsSync(`public/assets/hd/bg/${valleyPaintings[`stage_${r.id}_${d.name}`] ?? `stage_${r.id}_${d.name}`}.png`)) fail(`${w} ink ${k}: # stage ${d.name} has no picture public/assets/hd/bg/stage_${r.id}_${d.name}.png`);
    }
  }
  // # word blanks (GDD §10.5, 2026-12-11): three words with ｜ 中文, a ___ in the line, the answer read somewhere in the chapter
  for (const k of Object.keys(knots)) {
    const lines = knots[k].split(/\r?\n/);
    const english = lines.map(l => l.replace(/#.*$/, '').match(/^\s*[-*+]?\s*\[?\s*(?:@\w+\s+)?([^｜]*)｜/)?.[1]?.trim() ?? '').filter(Boolean);
    for (const l of lines) {
      const wt = l.match(/#\s*word\s*:?\s*([^\n#]*)/);
      if (!wt) continue;
      const own = l.replace(/#.*$/, '').match(/^\s*[-*+]?\s*\[?\s*(?:@\w+\s+)?([^｜]*)｜/)?.[1]?.trim() ?? '';
      for (const p of wordProblems(wt[1].trim(), own, english.filter(e => e !== own))) fail(`${w} ink ${k}: ${p}`);
    }
  }
  // every chapter is a cutscene (GDD §10.2, from 2026-11-24): it opens a # stage and the child does something in it
  for (const c of r.chapters) {
    if (!knots[c.knot]) continue;
    const ts = tagsOf(c.knot);
    if (!ts.some(t => t.tag === 'stage')) fail(`${w} ink ${c.knot}: a chapter needs a cutscene: add a # stage (GDD §10.8)`);
    if (!ts.some(t => ['tap', 'drag', 'timing', 'speak'].includes(t.tag))) fail(`${w} ink ${c.knot}: a chapter needs at least one # tap / # drag / # timing or a hero # speak line`);
  }
  // speakers
  for (const k of Object.keys(knots)) for (const m of knots[k].matchAll(/^\s*[*+-]?\s*(?:\[[^\]]*\])?\s*@(\w+)/gm))
    if (m[1] !== 'hero' && !r.npcs[m[1]]) fail(`${w} ink ${k}: speaker @${m[1]} is not an npc`);
}

/* ================= 故事屋 picture books (GDD §10.17) ================= */
// assets/content-src/books/<id>.json → common.tales. Checks: the page graph walked with the items a choice gives (every
// page reached, no dead end or loop, every ending reached, every item taken and used), the quiz, the target words (all of
// the book's own band, all in the text), the word study (opposite pairs and related groups, at the band or below, in the
// text), and that every English word is at the book's band or below, a function word, or listed in extraWords.
common.tales = [];
{
  const dir = 'assets/content-src/books', TYPES = new Set(['perfect', 'warm', 'lesson', 'nearly']);
  const FUNC = new Set(`i me my you your he him his she her it its we us our they them their a an the and or but so to of in on at
for with by from up down out over under into is am are was were be been do does did can not no yes this that these there here
what where when who how very too all some any one two three then just as oh`.split(/\s+/));
  const titleIds = new Set();
  for (const f of existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).sort() : []) {
    const b = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')), w = `books/${f}`;
    if (b.id + '.json' !== f) fail(`${w}: id ${b.id} must match the file name`);
    if (!bandIdx.has(b.band)) fail(`${w}: unknown band ${b.band}`);
    if (!(b.level >= 1)) fail(`${w}: level must be 1 or more`);
    if (!b.titleReward?.id || !b.titleReward?.name) fail(`${w}: needs titleReward {id, name}`);
    else if (titleIds.has(b.titleReward.id)) fail(`${w}: title ${b.titleReward.id} is used twice`); else titleIds.add(b.titleReward.id);
    for (const t of b.targetWords ?? []) {
      const k = knowledge.words.find(x => x.id === t);
      if (!k) fail(`${w}: target word ${t} is not in the bank`);
      else if (k.band !== b.band) fail(`${w}: target word ${t} (${k.band}) is not of the book's band ${b.band}`);
    }
    const pages = new Map(), ends = new Map((b.endings ?? []).map(e => [e.id, e])), itemIds = new Set((b.items ?? []).map(x => x.id));
    for (const p of b.pages ?? []) { if (pages.has(p.id)) fail(`${w}: page ${p.id} twice`); pages.set(p.id, p); }
    for (const e of ends.values()) if (!TYPES.has(e.type)) fail(`${w} ending ${e.id}: type must be perfect/warm/lesson/nearly`);
    if (!b.images?.[b.cover]) fail(`${w}: cover ${b.cover} has no picture prompt`);
    for (const p of pages.values()) {
      const outs = [p.next, p.choices, p.ending, p.check].filter(x => x !== undefined).length;
      if (outs !== 1) fail(`${w} page ${p.id}: needs exactly one of next / choices / ending / check`);
      if (p.check) {
        if (!itemIds.has(p.check.item)) fail(`${w} page ${p.id}: checks unknown item ${p.check.item}`);
        for (const n of [p.check.yes, p.check.no]) if (!pages.has(n)) fail(`${w} page ${p.id}: check goes to unknown ${n}`);
      }
      for (const c of p.choices ?? []) if (c.gets && !itemIds.has(c.gets)) fail(`${w} page ${p.id}: choice gives unknown item ${c.gets}`);
      if (p.next && !pages.has(p.next)) fail(`${w} page ${p.id}: next ${p.next} unknown`);
      if (p.choices) { if (p.choices.length < 2) fail(`${w} page ${p.id}: a choice needs 2 options or more`); p.choices.forEach(c => pages.has(c.next) || fail(`${w} page ${p.id}: choice goes to unknown ${c.next}`)); }
      if (p.ending && !ends.has(p.ending)) fail(`${w} page ${p.id}: ending ${p.ending} unknown`);
      if (!b.images?.[p.image]) fail(`${w} page ${p.id}: image ${p.image} has no picture prompt`);
      if (!p.en || !p.zh) fail(`${w} page ${p.id}: needs en and zh`);
    }
    // walk every reading from the first page, carrying the items its choices gave: no loops, every page, ending, item
    // and both ways of every check reached
    const seen = new Set(), endSeen = new Set(), taken = new Set(), checked = new Set();
    let readings = 0;
    const walk = (id, path, items) => {
      if (path.includes(id)) { fail(`${w}: pages loop at ${id}`); return; }
      const p = pages.get(id); if (!p) return; seen.add(id);
      if (p.ending) { endSeen.add(p.ending); readings++; return; }
      if (p.check) { const has = items.has(p.check.item); checked.add(p.id + (has ? ':yes' : ':no')); walk(has ? p.check.yes : p.check.no, [...path, id], items); return; }
      if (p.next) { walk(p.next, [...path, id], items); return; }
      for (const c of p.choices ?? []) { if (c.gets) taken.add(c.gets); walk(c.next, [...path, id], c.gets ? new Set([...items, c.gets]) : items); }
    };
    if (b.pages?.length) walk(b.pages[0].id, [], new Set());
    if (readings > 200) fail(`${w}: ${readings} different readings, too many`);
    for (const it of itemIds) if (!taken.has(it)) fail(`${w}: item ${it} is never given by a choice`);
    for (const p of pages.values()) if (p.check) for (const k of ['yes', 'no']) if (!checked.has(`${p.id}:${k}`)) fail(`${w} page ${p.id}: the "${k}" way of its check is never taken`);
    for (const id of pages.keys()) if (!seen.has(id)) fail(`${w}: page ${id} can never be reached`);
    for (const id of ends.keys()) if (!endSeen.has(id)) fail(`${w}: ending ${id} can never be reached`);
    if (ends.size < 2) fail(`${w}: a book needs 2 endings or more`);
    for (const [i, q] of (b.quiz ?? []).entries()) {
      if (!(q.answer >= 0 && q.answer < q.options.length)) fail(`${w} quiz ${i + 1}: answer out of range`);
      if (q.when && !pages.has(q.when)) fail(`${w} quiz ${i + 1}: when ${q.when} is not a page`);
    }
    if ((b.quiz ?? []).filter(q => !q.when).length < 1) fail(`${w}: needs at least one quiz question asked on every path`);
    // vocabulary
    const extra = new Set((b.extraWords ?? []).map(x => x.toLowerCase())), above = new Set();
    const lines = [...pages.values()].flatMap(p => [p.en, ...(p.choices ?? []).map(c => c.en)]).concat([...ends.values()].map(e => e.en),
      (b.quiz ?? []).flatMap(q => [q.en, ...q.options]));
    for (const line of lines) for (const tok of String(line).replace(/\{hero\}/g, '').match(/[A-Za-z]+(?:'[a-z]+)?/g) ?? []) {
      const t = tok.toLowerCase();
      if (FUNC.has(t) || extra.has(t) || forms(t).some(x => extra.has(x) || FUNC.has(x))) continue;
      const { w: k } = lookup(t);
      if (!k || bandIdx.get(k.band) > bandIdx.get(b.band)) above.add(t);
    }
    if (above.size) fail(`${w}: words above ${b.band} (use easier words or list them in extraWords): ${[...above].join(', ')}`);
    // the target words and the word study must be in the text (a word counts in any of its forms)
    const said = new Set();
    for (const line of lines) for (const tok of String(line).match(/[A-Za-z]+/g) ?? []) { const t = tok.toLowerCase(); said.add(t); for (const x of forms(t)) said.add(x); }
    const inText = (id, what) => {
      const k = knowledge.words.find(x => x.id === id);
      if (!k) { fail(`${w}: ${what} ${id} is not in the bank`); return; }
      if (bandIdx.get(k.band) > bandIdx.get(b.band)) fail(`${w}: ${what} ${id} (${k.band}) is above the book's band ${b.band}`);
      if (!said.has(k.en.toLowerCase())) fail(`${w}: ${what} ${id} is never used in the book`);
    };
    for (const t of b.targetWords ?? []) inText(t, 'target word');
    if (!b.words?.pairs?.length || !b.words?.groups?.length) fail(`${w}: needs words {pairs, groups} for the word study`);
    for (const pr of b.words?.pairs ?? []) { if (pr.length !== 2) fail(`${w}: a word pair needs 2 words`); pr.forEach(id => inText(id, 'pair word')); }
    for (const g of b.words?.groups ?? []) { if (!g.zh || (g.words ?? []).length < 3) fail(`${w}: a word group needs zh and 3 words or more`); (g.words ?? []).forEach(id => inText(id, `${g.zh} word`)); }
    // tap-to-translate: every word of a page (split on spaces, as the reader does) gets its Chinese, from the book's own
    // gloss (names, sound words, a better sense for this book), a page's own gloss (a phrase like "turn on"), or the word
    // bank and its gloss list; a word with letters and no Chinese is an error
    const bookGloss = new Map(Object.entries(b.gloss ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    const noZh = new Set();
    for (const p of pages.values()) p.gl = p.en.split(' ').map(tok => {
      const pageGloss = new Map(Object.entries(p.gloss ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
      if (tok.includes('{hero}')) return '你的勇者';
      const t = bare(tok).replace(/'s$/, '');
      if (!/[a-z]/.test(t)) return '';
      const zh = pageGloss.get(t) ?? bookGloss.get(t) ?? lookup(t).zh;
      if (!zh) noZh.add(t);
      return zh;
    });
    for (const p of pages.values()) delete p.gloss;
    // the Chinese of the book's study words (preview, word panel): the book's own wordZh where the bank's sense is not
    // the one the book means (high = 高的, not 高度), else the bank's
    const studyIds = new Set([...(b.targetWords ?? []), ...(b.words?.pairs ?? []).flat(), ...(b.words?.groups ?? []).flatMap(g => g.words ?? [])]);
    for (const id of Object.keys(b.wordZh ?? {})) if (!studyIds.has(id)) fail(`${w}: wordZh ${id} is not one of the book's study words`);
    b.wordZh = Object.fromEntries([...studyIds].map(id => [id, b.wordZh?.[id] ?? knowledge.words.find(x => x.id === id)?.zh ?? '']));
    if (noZh.size) fail(`${w}: words with no Chinese for tap-to-translate (add them to the book's gloss): ${[...noZh].join(', ')}`);
    // the game gets only the pictures already drawn (public/assets/tales/<image id>.webp, tools/art-gen/gen_tales.py), not the prompts
    b.drawn = Object.keys(b.images ?? {}).filter(id => existsSync(`public/assets/tales/${id}.webp`));
    delete b.extraWords; delete b.images; delete b.characters; delete b.style; delete b.gloss;
    common.tales.push(b);
  }
  common.tales.sort((x, y) => x.order - y.order);
}

/* ================= 过场动画 films (GDD §10.7.1) ================= */
// assets/content-src/films/<id>.json → common.films. A film is a few painted keyframes (drawn with ChatGPT by the user,
// public/assets/cutscenes/<film id>/<shot id>.webp|png) that the Film scene pans, zooms and cross-fades. Checks: the
// trigger names a region, the whole film runs 3–5 seconds, every shot has a picture or a fallback hd background.
common.films = [];
{
  const dir = 'assets/content-src/films', MIN_MS = 3000, MAX_MS = 5000, ONS = new Set(['clear']);
  for (const f of existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).sort() : []) {
    const m = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')), w = `films/${f}`;
    if (m.id + '.json' !== f) fail(`${w}: id ${m.id} must match the file name`);
    if (!regions.some(r => r.region.id === m.trigger?.region)) fail(`${w}: trigger.region ${m.trigger?.region} is not a region`);
    if (!ONS.has(m.trigger?.on)) fail(`${w}: trigger.on must be one of ${[...ONS].join(', ')}`);
    if (!m.shots?.length) fail(`${w}: needs at least one shot`);
    const total = (m.shots ?? []).reduce((s, x) => s + (x.ms ?? 0), 0);
    if (total < MIN_MS || total > MAX_MS) fail(`${w}: the shots add up to ${total} ms, a film runs ${MIN_MS}–${MAX_MS} ms`);
    const ids = new Set();
    for (const s of m.shots ?? []) {
      if (ids.has(s.id)) fail(`${w}: shot ${s.id} twice`); ids.add(s.id);
      if (!(s.ms > 0)) fail(`${w} shot ${s.id}: ms must be more than 0`);
      if (!s.from || !s.to) fail(`${w} shot ${s.id}: needs from and to {zoom, x, y}`);
      for (const k of [s.from, s.to]) if (k && !(k.zoom >= 1)) fail(`${w} shot ${s.id}: zoom must be 1 or more (the picture always covers the screen)`);
      // the picture on disk, else the fallback hd background
      const ext = ['webp', 'png', 'jpg'].find(e => existsSync(`public/assets/cutscenes/${m.id}/${s.id}.${e}`));
      if (ext) s.src = `assets/cutscenes/${m.id}/${s.id}.${ext}`;
      else if (!s.fallback || !existsSync(`public/assets/hd/bg/${s.fallback}.png`)) fail(`${w} shot ${s.id}: no picture yet and no fallback hd background`);
      if (s.en && !s.zh) fail(`${w} shot ${s.id}: an English caption needs its Chinese`);
    }
    // the prompts stay in the source file
    delete m.note; delete m.style; delete m.references; delete m.images;
    common.films.push(m);
  }
}

// every skill has an effect
for (const s of Object.values(common.skills)) if (!s.fx) fail(`skill ${s.id}: no fx`);

if (errors.length) {
  console.error(`content has ${errors.length} problem(s):\n  ` + errors.join('\n  '));
  process.exit(1);
}

/* ================= write ================= */
const write = (f, o) => { const s = JSON.stringify(o); writeFileSync(`${OUT}/${f}`, s); return s.length; };
// region-local tables stay in their region file; the global file carries only common.xlsx rows
const commonOut = { ...common, equipment: Object.fromEntries(Object.entries(common.equipment).filter(([, e]) => !regions.some(r => r.region.equipment[e.id]))),
  items: Object.fromEntries(Object.entries(common.items).filter(([, i]) => !regions.some(r => r.region.items[i.id]))) };
write('common.json', commonOut);
write('knowledge.json', knowledge);
const manifest = { version: new Date().toISOString(), knowledgeVersion: String(kIds.size), regions: [] };
for (const { region } of regions) {
  const size = write(`regions/${region.id}.json`, region);
  manifest.regions.push({ id: region.id, version: '1', url: `regions/${region.id}.json`, size });
}
write('manifest.json', manifest);
// one clip per (voice, line): the same English said by two characters is recorded in each one's voice
const speech = new Map();
const add = (t, voice) => { t = String(t).trim(); const k = `${voice}\t${t}`; if (t && !speech.has(k)) speech.set(k, { text: t, voice }); };
const say = t => add(t, NARRATOR);
knowledge.words.forEach(w => { say(w.en); say(w.example.en); });
knowledge.sentences.forEach(s => say(s.en));
for (const [t, v] of storySpeech) add(t, v);
// picture-book lines ({hero} lines are read by the device voice, the hero's name differs)
for (const b of common.tales) {
  const book = t => { if (!t.includes('{hero}')) say(t); };
  b.pages.forEach(p => book(p.en));
  b.endings.forEach(e => book(e.en));
  b.quiz.forEach(q => { book(q.en); q.options.forEach(book); });
}
for (const m of common.films) m.shots.forEach(s => { if (s.en) say(s.en); }); // film captions, read by the narrator
knowledge.grammar.forEach(g => { g.examples.forEach(say); g.make.forEach(m => say(m.chunks.join(' '))); });
// voice: the Kokoro voice itself; tools/gen_audio.py keys a narrator clip by its text and any other by "voice:text"
write('speech.json', { id: 'knowledge', narrator: NARRATOR, voices: speechVoices, speech: [...speech.values()] });
console.log(`content ok: ${knowledge.words.length} words, ${knowledge.sentences.length} sentences, ${knowledge.grammar.length} grammar, ${regions.length} regions (${regions.map(r => r.region.id).join(', ')}), ${speech.size} spoken lines`);
