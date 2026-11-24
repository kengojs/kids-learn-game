// Content pack 5 (story 004): 《三只山羊过桥》(挪威民间故事《三只山羊嘎啦嘎啦》，公有领域；文字为本项目自己改写) → assets/content-src/regions/billy_goats/region.xlsx
// plus the pieces common.xlsx needs for it: the story pet 大角山羊 `big_goat`, its skill 顶角冲锋 `horn_charge`, the set 过桥勇士套,
// and — as patch-monster-eggs.mjs did for the first three books — every monster of this book as a pet line of 3 forms with its own mystery egg.
// The story is in story.ink and the exploration scenes in explore.json next to the workbook; designers edit those and the
// workbook by hand from now on. Safe to run twice: the workbook is rewritten from this file, common.xlsx rows are upserted by id.
// Levels: run node tools/content/patch-relevel.mjs after this — it moves the book onto its 3-level band (GDD §10.9).
// usage: node tools/content/seed-billy-goats.mjs   (then npm run content)
import ExcelJS from 'exceljs';
import { mkdirSync, readFileSync } from 'node:fs';

const ID = 'billy_goats', DIR = `assets/content-src/regions/${ID}`, SRC = 'assets/content-src', BOOK = '三只山羊过桥';

/* ---------------- workbook helpers (same conventions as seed-content.mjs: "x[]" = a|b list, "x{}" = JSON) ---------------- */
function sheetOf(wb, name, cols, rows) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map(c => ({ header: c, key: c, width: Math.max(12, c.length + 4) }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3C4' } };
  for (const r of rows) {
    const o = {};
    for (const c of cols) {
      const v = r[c.replace(/(\[\]|\{\})$/, '')];
      o[c] = v === undefined || v === null ? '' : c.endsWith('{}') ? (typeof v === 'string' ? v : JSON.stringify(v)) : Array.isArray(v) ? v.join('|') : v;
    }
    ws.addRow(o);
  }
}
const kv = o => Object.entries(o).map(([key, value]) => ({ key, value: typeof value === 'object' ? JSON.stringify(value) : value }));

/* ---------------- the region ---------------- */
const meta = {
  id: ID, name: BOOK, emoji: '🐐', order: 4,
  desc: '故事书《三只山羊过桥》褪色了：山坡上的草被吃光了，河对岸的青草地又绿又嫩，可是唯一的木桥下面住着一个脾气很坏的巨怪。帮三只山羊过桥，也弄明白巨怪为什么生气！（中英双语）',
  recLevel: [22, 28], unlockAfter: 'jack_beanstalk', themeTags: 'story|nature|animals',
  bg: ['0xcdeaff', '0xd6eec0'], finalBattle: 'g_boss', storyPet: 'big_goat',
  'voice.narrator': 'af_heart', 'voice.goat_s': 'af_nicole', 'voice.goat_m': 'am_adam', 'voice.goat_b': 'am_michael',
  'voice.troll': 'am_michael', 'voice.miller': 'af_sarah', 'voice.ferryman': 'am_adam', 'voice.bird': 'bf_emma',
};

const chapters = [
  { knot: 'g1', title: '山坡上的草吃光了', recLevel: 22 },
  { knot: 'g2', title: '去桥的路', recLevel: 23 },
  { knot: 'g3', title: '小山羊过桥', recLevel: 24 },
  { knot: 'g4', title: '中山羊过桥', recLevel: 25 },
  { knot: 'g5', title: '桥下的秘密', recLevel: 26 },
  { knot: 'g6', title: '大山羊上路', recLevel: 27 },
  { knot: 'g7', title: '桥下巨怪', recLevel: 28 },
  { knot: 'g8', title: '故事讲完了', recLevel: 28 },
];

// stats follow the curve of 杰克与魔豆 stretched to 22–28 级 (hp ≈ 160 + 12×L, atk ≈ 4×L + 5, def ≈ 1.1×L + 10, exp ≈ 6.04×L², gold ≈ 4×L);
// every move is an attack or a skill attack (GDD §5.2, patch-attack-only.mjs)
const D = (item, rate, min, max) => (min ? { item, rate, min, max } : { item, rate });
const common = [D('evo_stone', 0.02), D('forget_glass', 0.015)];
const A = (power, weight, phase) => ({ kind: 'attack', power, weight, ...(phase ? { phase } : {}) });
const S = (name, power, weight, extra = {}) => ({ kind: 'skill', name, power, weight, ...extra });
const DR = (power, weight, phase) => ({ kind: 'drain', power, value: 0.5, weight, ...(phase ? { phase } : {}) });
const curve = (L, k = {}) => ({ hp: Math.round((160 + 12 * L) * (k.hp ?? 1)), atk: Math.round((4 * L + 5) * (k.atk ?? 1)), def: Math.round((1.1 * L + 10) * (k.def ?? 1)), spd: k.spd ?? 15 });
const money = (L, boss) => ({ exp: Math.round(6.04 * L * L), gold: 4 * L, boss });
const M = (id, name, emoji, element, level, k, res, intents, drops, desc = '', extra = {}) =>
  ({ id, name, emoji, element, level, stats: curve(level, k), res, intents, drops, ...money(level, false), phase2At: 0, desc, ...extra });
const monsters = [
  M('grass_locust', '秃草蝗', '🦗', 'wind', 22, { spd: 19 }, {}, [A(1, 3), S('旋风削弱击', 0.6, 1, { weaken: 0.2 })], [D('ether', 0.3), D('equip:wool_vest', 0.04), ...common]),
  M('river_crab', '河边大螃蟹', '🦀', 'water', 23, { def: 1.2, spd: 11 }, { res_water: 0.3 }, [A(1, 2), S('水流冲撞', 1.2, 2, { pierce: 0.3 })], [D('forge_stone', 0.4), D('equip:hoof_boots', 0.04), ...common]),
  M('pebble_imp', '滚石精', '🪨', 'earth', 24, { def: 1.15, spd: 12 }, { res_earth: 0.3 }, [A(1, 3), S('蓄力猛击', 2, 1)], [D('forge_stone', 0.3), D('equip:horn_helm', 0.04), ...common]),
  M('ember_fly', '火萤虫', '🔥', 'fire', 24, { hp: 0.9, spd: 20 }, {}, [A(1, 3), DR(1, 1)], [D('ether', 0.3), D('equip:shepherd_staff', 0.04), ...common]),
  M('spark_hog', '电刺猬', '🦔', 'thunder', 25, { atk: 1.05, spd: 16 }, {}, [A(1, 2), S('蓄力猛击', 2.2, 2)], [D('reroll_stone', 0.2), D('equip:reed_longbow', 0.04), ...common]),
  M('mist_wisp', '河雾精', '🌫️', 'wind', 25, { hp: 0.95, spd: 18 }, { res_wind: 0.3 }, [A(1, 3), DR(1, 1)], [D('ether', 0.3), D('equip:troll_knife', 0.04), ...common]),
  M('bridge_bat', '桥洞蝙蝠', '🦇', 'dark', 26, { hp: 0.95, spd: 21 }, {}, [A(1, 3), S('暗影削弱击', 0.7, 1, { weaken: 0.25 })], [D('forge_stone', 0.4), D('equip:horn_sword', 0.04), ...common]),
  M('river_pike', '大嘴狗鱼', '🐟', 'water', 26, { hp: 2.9, atk: 1.05, def: 1.1, spd: 12 }, { res_water: 0.3 },
    [A(1, 2), S('水流冲撞', 1.2, 1, { pierce: 0.3 }), S('蓄力猛击', 2.2, 1), DR(1, 1)],
    [D('forge_stone', 1, 2, 2), D('equip:river_hammer', 0.08), ...common], '河里最凶的大鱼，一张嘴能吞下一只水桶。怕雷（雷克水）。它会吸血，别拖太久', { exp: 4600, gold: 170 }),
  M('stone_ram', '石头公羊', '🐏', 'earth', 27, { hp: 2.9, atk: 1.05, def: 1.15, spd: 14 }, { res_earth: 0.3 },
    [A(1, 3), S('蓄力猛击', 2.4, 2), S('岩石冲撞', 1.2, 1, { pierce: 0.3 })],
    [D('reroll_stone', 0.5), D('equip:horn_sword', 0.08), ...common], '一头用石头做角的大公羊，谁都不让过。怕风（风克土）', { exp: 5000, gold: 180 }),
  M('bridge_troll', '桥下巨怪', '🧌', 'earth', 28, { hp: 12.5, atk: 1.07, def: 1.3, spd: 11 }, { res_earth: 0.4, res_thunder: 0.2 },
    [A(1, 3), S('蓄力猛击', 2.2, 2), S('岩石冲撞', 1.2, 1, { pierce: 0.3 }), { kind: 'sweep', power: 0.75, weight: 1 }, { kind: 'sweep', power: 0.6, summon: 'pebble_imp', weight: 1 },
      A(1.1, 2, 2), { kind: 'sweep', power: 0.9, weight: 2, phase: 2 }, { ...DR(1.2, 2, 2) }, S('蓄力猛击', 2.6, 2, { phase: 2 }), { kind: 'sweep', power: 0.6, summon: 'pebble_imp', weight: 2, phase: 2 }],
    [D('forge_stone', 1, 3, 3), D('equip:river_hammer', 0.3), D('equip:bridge_bell', 0.06), D('evo_stone', 0.2, 1, 1), D('forget_glass', 0.2, 1, 1)],
    '怕风（风克土）。「是谁在我的桥上走？」的吼声就是蓄力：先举护盾；二阶段会叫来滚石精', { boss: true, phase2At: 0.5, exp: 5200, gold: 900 }),
];

const reward = (exp, gold, extra = {}) => ({ exp, gold, ...extra });
const battles = [
  { id: 'g_b1', name: '秃草蝗来了', waves: [['grass_locust', 'grass_locust']], recLevel: 22, recRank: 'r0', tutorial: '', firstReward: reward(1350, 520, { items: { potion_l: 2 } }), reward: reward(120, 44), repeatable: 1, field: 0 },
  { id: 'g_b2', name: '河边的大螃蟹', waves: [['river_crab', 'grass_locust']], recLevel: 23, recRank: 'r0', tutorial: '', firstReward: reward(1420, 550, { items: { reroll_stone: 2 } }), reward: reward(126, 46), repeatable: 1, field: 0 },
  { id: 'g_b3', name: '桥头的滚石', waves: [['pebble_imp', 'ember_fly']], recLevel: 24, recRank: 'r0', tutorial: '', firstReward: reward(1500, 580, { items: { potion_l: 2 } }), reward: reward(132, 48), repeatable: 1, field: 0 },
  { id: 'g_b4', name: '电刺猬挡路', waves: [['spark_hog', 'pebble_imp']], recLevel: 25, recRank: 'r0', tutorial: '', firstReward: reward(1580, 610, { items: { ether_l: 1 } }), reward: reward(138, 50), repeatable: 1, field: 0 },
  { id: 'g_b5', name: '大嘴狗鱼', waves: [['river_pike']], recLevel: 26, recRank: 'r0', tutorial: '', firstReward: reward(1900, 700, { items: { forge_stone: 3 }, equip: ['river_hammer'] }), reward: reward(150, 54), repeatable: 1, field: 0 },
  { id: 'g_b6', name: '石头公羊', waves: [['stone_ram', 'bridge_bat']], recLevel: 27, recRank: 'r0', tutorial: '', firstReward: reward(2000, 740, { items: { reroll_stone: 3 } }), reward: reward(156, 56), repeatable: 1, field: 0 },
  { id: 'g_boss', name: 'Boss：桥下巨怪', waves: [['bridge_troll']], recLevel: 28, recRank: 'r0', tutorial: '',
    firstReward: reward(5000, 1700, { equip: ['river_hammer'], items: { evo_stone: 1, forget_glass: 1 } }), reward: reward(460, 180), repeatable: 1, field: 0 },
  { id: 'gf_hill', name: '光秃秃的山坡', waves: [['grass_locust', 'ember_fly']], recLevel: 22, recRank: 'r0', tutorial: '', firstReward: {}, reward: reward(38, 14), repeatable: 1, field: 1 },
  { id: 'gf_river', name: '小河边', waves: [['river_crab', 'mist_wisp']], recLevel: 24, recRank: 'r0', tutorial: '', firstReward: {}, reward: reward(42, 16), repeatable: 1, field: 1 },
  { id: 'gf_bridge', name: '桥洞下', waves: [['bridge_bat', 'pebble_imp'], ['spark_hog']], recLevel: 26, recRank: 'r0', tutorial: '', firstReward: {}, reward: reward(48, 18), repeatable: 1, field: 1 },
  { id: 'gf_meadow', name: '对岸的青草地', waves: [['stone_ram', 'mist_wisp']], recLevel: 28, recRank: 'r0', tutorial: '', firstReward: {}, reward: reward(54, 20), repeatable: 1, field: 1 },
];

const npcs = [
  { id: 'goat_s', name: '小角', emoji: '🐐', role: '伙伴 · 最小的山羊，胆子小，脑子快', shop: [], knot: 'npc_goat_s', companion: 1 },
  { id: 'goat_m', name: '中角', emoji: '🐐', role: '伙伴 · 中间的山羊，最爱出谜语', shop: [], knot: 'npc_goat_m', companion: 1 },
  { id: 'miller', name: '磨坊奶奶', emoji: '👵', role: '磨坊主 · 卖药水', shop: ['potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'revive_bell', 'rainbow_potion', 'life_gourd'], knot: 'npc_miller', companion: 0 },
  { id: 'ferryman', name: '摆渡人老河', emoji: '🚣', role: '摆渡人 · 做装备', shop: ['equip:reed_longbow', 'equip:troll_knife', 'equip:river_hammer', 'equip:horn_sword'], knot: 'npc_ferryman', companion: 0 },
  { id: 'goat_b', name: '大角', emoji: '🐐', role: '最大的山羊（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'troll', name: '桥下巨怪', emoji: '🧌', role: '住在桥下的巨怪（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'bird', name: '小翠鸟', emoji: '🐦', role: '河边的小鸟（只在故事里）', shop: [], knot: '', companion: 0 },
];

const quests = [
  { id: 'q_goat_s_locust', type: 'side', giver: 'goat_s', title: '赶走秃草蝗', desc: '小角说：秃草蝗把山坡上的草啃光了！打退 5 只秃草蝗吧。', goal: { kind: 'kill', target: 'grass_locust', n: 5 }, reward: { exp: 1400, gold: 500 }, requires: 'chapter:1', bond: { goat_s: 30 } },
  { id: 'q_miller_field', type: 'side', giver: 'miller', title: '磨坊的麦子', desc: '磨坊奶奶说：路上的怪太多，没人敢送麦子来。在野外打赢 5 场战斗吧。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: 1600, points: 200 }, requires: 'chapter:2', bond: {} },
  { id: 'q_goat_m_level', type: 'side', giver: 'goat_m', title: '变得更大、更强', desc: '中角说：Big, bigger, biggest! 等你到 26 级，就比我们都强啦。', goal: { kind: 'level', target: '', n: 26 }, reward: { exp: 2000, items: { potion_l: 3 } }, requires: 'chapter:4', bond: { goat_m: 30 } },
  { id: 'q_ferry_pike', type: 'side', giver: 'ferryman', title: '河里的大嘴巴', desc: '摆渡人老河说：大嘴狗鱼老是撞我的船。去让它安分点，打退 2 只。', goal: { kind: 'kill', target: 'river_pike', n: 2 }, reward: { exp: 2400, gold: 800, items: { reroll_stone: 2 } }, requires: 'chapter:5', bond: {} },
  { id: 'q_goat_s_bats', type: 'side', giver: 'goat_s', title: '桥洞里的翅膀声', desc: '小角说：桥洞里的蝙蝠扑啦扑啦，吓得我不敢过桥。打退 4 只桥洞蝙蝠吧。', goal: { kind: 'kill', target: 'bridge_bat', n: 4 }, reward: { exp: 2200, gold: 700, items: { potion_l: 2 } }, requires: 'chapter:6', bond: { goat_s: 30 } },
];

const commissions = [
  { id: 'c_locust', target: 'grass_locust', min: 3, max: 5, reward: { exp: 1000, gold: 260 } },
  { id: 'c_crab', target: 'river_crab', min: 2, max: 4, reward: { exp: 1100, gold: 280 } },
  { id: 'c_pebble', target: 'pebble_imp', min: 3, max: 5, reward: { exp: 1200, gold: 300 } },
  { id: 'c_hog', target: 'spark_hog', min: 2, max: 4, reward: { exp: 1300, gold: 320, items: { ether: 1 } } },
  { id: 'c_bat', target: 'bridge_bat', min: 2, max: 3, reward: { exp: 1500, gold: 360, items: { forge_stone: 1 } } },
];

/* white gear keeps the §7.1 budget: share (config equipBudget) × the hero's base stat at its level (common levelStats), checked by
   tests/unit/evolve-sets-drops.test.ts; read from the built content so a retune of the curve carries over */
const built = JSON.parse(readFileSync('public/content/common.json', 'utf8'));
const hero = L => Object.fromEntries(Object.entries(built.levelStats).map(([k, v]) => [k, v.base + v.perLevel * (L - 1)]));
const budget = built.config.equipBudget;
const gear = (slot, L, keys) => Object.fromEntries(keys.map(k => [k, Math.round(budget[slot][k] * hero(L)[k])]));
const equipment = [
  { id: 'horn_helm', name: '山羊角盔', emoji: '⛑️', slot: 'head', quality: 'white', stats: gear('head', 22, ['def', 'hp']), price: 900, region: ID, level: 22 },
  { id: 'shepherd_staff', name: '牧羊杖', emoji: '🪄', slot: 'weapon', quality: 'white', stats: { ...gear('weapon:staff', 22, ['atk']), dmg_earth: 0.06 }, price: 1600, region: ID, level: 22, wtype: 'staff' },
  { id: 'wool_vest', name: '羊毛背心', emoji: '🧶', slot: 'body', quality: 'white', stats: { ...gear('body', 23, ['def', 'hp']), res_earth: 0.05 }, price: 1300, region: ID, level: 23 },
  { id: 'reed_longbow', name: '河苇长弓', emoji: '🏹', slot: 'weapon', quality: 'white', stats: { ...gear('weapon:bow', 23, ['atk']), splash_rate: 0.07 }, price: 1700, region: ID, level: 23, wtype: 'bow' },
  { id: 'hoof_boots', name: '蹄铁靴', emoji: '👢', slot: 'feet', quality: 'white', stats: gear('feet', 24, ['def', 'spd']), price: 1000, region: ID, level: 24 },
  { id: 'troll_knife', name: '巨怪的小石刀', emoji: '🔪', slot: 'weapon', quality: 'white', stats: { ...gear('weapon:blade', 24, ['atk', 'spd']), combo_rate: 0.07 }, price: 1900, region: ID, level: 24, spread: 0.1, wtype: 'blade' },
  { id: 'river_hammer', name: '河石大锤', emoji: '🔨', slot: 'weapon', quality: 'white', stats: { ...gear('weapon:hammer', 25, ['atk']), pierce_rate: 0.06 }, price: 2000, region: ID, level: 25, spread: 0.25, wtype: 'hammer' },
  { id: 'horn_sword', name: '山羊角剑', emoji: '🗡️', slot: 'weapon', quality: 'white', stats: { ...gear('weapon:sword', 26, ['atk']), crit_rate: 0.05 }, price: 2100, region: ID, level: 26, wtype: 'sword' },
  { id: 'bridge_bell', name: '守桥铃铛', emoji: '🔔', slot: 'acc', quality: 'orange', stats: { hp: 220, spd: 3 }, price: 10000, region: ID, level: 27, special: { lifesteal: 0.05, dmg_earth: 0.1 },
    lore: '巨怪挂在桥头的旧铃铛，有人过桥就叮当响：戴上它，出手的时候会把伤害的一小部分变成体力还给你' },
];

const wb = new ExcelJS.Workbook();
sheetOf(wb, 'region', ['key', 'value'], kv(meta));
sheetOf(wb, 'chapters', ['knot', 'title', 'recLevel'], chapters);
sheetOf(wb, 'monsters', ['id', 'name', 'emoji', 'element', 'level', 'stats{}', 'res{}', 'intents{}', 'drops{}', 'exp', 'gold', 'boss', 'phase2At', 'desc'], monsters);
sheetOf(wb, 'battles', ['id', 'name', 'waves{}', 'recLevel', 'recRank', 'tutorial', 'firstReward{}', 'reward{}', 'repeatable', 'field'], battles);
sheetOf(wb, 'npcs', ['id', 'name', 'emoji', 'role', 'shop[]', 'knot', 'companion'], npcs);
sheetOf(wb, 'quests', ['id', 'type', 'giver', 'title', 'desc', 'goal{}', 'reward{}', 'requires', 'bond{}'], quests);
sheetOf(wb, 'commissions', ['id', 'target', 'min', 'max', 'reward{}'], commissions);
sheetOf(wb, 'equipment', ['id', 'name', 'emoji', 'slot', 'quality', 'stats{}', 'price', 'region', 'level', 'spread', 'special{}', 'lore', 'wtype'], equipment);
sheetOf(wb, 'items', ['id', 'name', 'emoji', 'kind', 'price', 'points', 'value{}', 'desc', 'quality'], []);
mkdirSync(DIR, { recursive: true });
await wb.xlsx.writeFile(`${DIR}/region.xlsx`);
console.log('wrote', `${DIR}/region.xlsx`);

/* ---------------- common.xlsx ---------------- */
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function upsert(ws, obj) {
  const h = head(ws);
  let row = null;
  ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === obj.id) row = r; });
  if (!row) row = ws.addRow([]);
  for (const [k, v] of Object.entries(obj)) {
    const i = h.findIndex(x => x === k || x === k + '{}' || x === k + '[]');
    if (i < 0) throw new Error(`${ws.name} has no column ${k}`);
    const col = h[i];
    row.getCell(i).value = v === null ? '' : col.endsWith('{}') && typeof v === 'object' ? JSON.stringify(v) : Array.isArray(v) ? v.join('|') : typeof v === 'object' ? JSON.stringify(v) : v;
  }
}
const cpath = `${SRC}/common.xlsx`, cb = new ExcelJS.Workbook();
await cb.xlsx.readFile(cpath);
upsert(cb.getWorksheet('skills'), {
  id: 'horn_charge', name: '顶角冲锋', emoji: '🐐', element: 'earth', target: 'single', power: 1.8, mpCost: 14, cooldown: 0,
  effects: [{ kind: 'pierce', value: 0.4 }, { kind: 'stun', value: 1, turns: 1, chance: 0.3 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'heavy',
  desc: '童话伙伴技能：大角低下头，用大大的角冲过去，顶穿一个敌人 40% 的防御，还有 30% 的机会把它撞晕一回合',
});
const bigGoat = {
  id: 'big_goat', name: '大角山羊', emoji: '🐐', element: 'earth',
  stats: { hp: 120, atk: 13, def: 9, spd: 9 }, growth: { hp: 28, atk: 3.2, def: 2.6, spd: 0.5 },
  passive: { res_wind: 0.15, counter_rate: 0.1 }, skill: 'horn_charge', require: null, art: '',
  desc: '童话伙伴：讲完《三只山羊过桥》的故事后，最大的山羊大角要跟你去冒险。他的角又大又硬，可他从来只顶坏蛋',
};
upsert(cb.getWorksheet('pets'), bigGoat);
upsert(cb.getWorksheet('sets'), {
  id: 'bridge_set', name: '过桥勇士套', emoji: '🐐', pieces: ['horn_helm', 'wool_vest', 'hoof_boots', 'shepherd_staff'],
  bonus: { 2: { def: 4 }, 3: { hp: 220 }, 4: { atk: 9, crit_rate: 0.05 } }, desc: '穿上它，再旧的桥也敢走',
});

/* every monster of this book is a pet line of 3 forms with its own mystery egg — same rules as patch-monster-eggs.mjs (GDD §8) */
const NAMES = {
  grass_locust: ['青翅蝗', '风暴蝗王'], river_crab: ['钢钳蟹', '潮甲蟹王'], pebble_imp: ['岩块精', '山岳石精'], ember_fly: ['焰光萤', '火凤萤'],
  spark_hog: ['雷针猬', '雷霆刺猬'], mist_wisp: ['雾灵', '云雾仙灵'], bridge_bat: ['夜翼蝠', '月影蝠王'], river_pike: ['激流狗鱼', '深潭鱼王'],
  stone_ram: ['岩角公羊', '山岳羊王'], bridge_troll: ['苔石巨怪', '山桥巨人'], big_goat: ['铁角山羊', '山巅羊王'],
};
const SKILLS = {
  earth: ['seed_shot', 'bloom_burst', 'vine_bind'], fire: ['ember', 'flame_dash', 'fireball'],
  water: ['bubble', 'splash', 'tide_wave'], wind: ['leaf_blade', 'wind_gust', 'gale_storm'],
  thunder: ['spark', 'thunder_storm', 'thunder_storm'], dark: ['shadow_bite', 'night_howl', 'night_howl'],
};
const PASSIVE = { earth: { counter_rate: 0.15 }, fire: { crit_rate: 0.08 }, water: { lifesteal: 0.15 }, wind: { spd: 3 },
  thunder: { crit_rate: 0.05, combo_rate: 0.1 }, dark: { lifesteal: 0.1, crit_rate: 0.05 } };
const TIER = [{ s: 1, g: 1, p: 1 }, { s: 1.65, g: 1.27, p: 1.25 }, { s: 2.5, g: 1.65, p: 1.5 }];
const REF = { stats: { hp: 90, atk: 9, def: 5, spd: 9 }, growth: { hp: 22, atk: 2.6, def: 1.8, spd: 0.6 } }; // 芽芽兔
const KEYS = ['hp', 'atk', 'def', 'spd'], RI = 3; // 4th book: +5% per book, as patch-monster-eggs.mjs
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const scale = (o, k) => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, a === 'hp' ? Math.round(v * k) : r1(v * k)]));
const scaleP = (o, k) => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, a === 'spd' || a === 'def' || a === 'atk' ? Math.round(v * k) : r2(v * k)]));
const peers = monsters.filter(m => !m.boss);
const mean = Object.fromEntries(KEYS.map(k => [k, peers.reduce((a, x) => a + x.stats[k], 0) / peers.length]));
function shape(m) {
  const r = Object.fromEntries(KEYS.map(k => [k, m.stats[k] / mean[k]]));
  const norm = KEYS.reduce((a, k) => a + r[k], 0) / KEYS.length;
  return Object.fromEntries(KEYS.map(k => [k, Math.pow(Math.min(1.6, Math.max(0.6, r[k] / norm)), 0.6)]));
}
const pets = cb.getWorksheet('pets'), evos = cb.getWorksheet('pet_evolutions'), items = cb.getWorksheet('items');
const evoRows = id => {
  upsert(evos, { id: `${id}>${id}_2`, from: id, to: `${id}_2`, level: 10, rebirth: 0, items: { evo_stone: 1 }, gold: 600, points: 80, line: '', desc: '' });
  upsert(evos, { id: `${id}_2>${id}_3`, from: `${id}_2`, to: `${id}_3`, level: 30, rebirth: 0, items: { evo_stone: 3 }, gold: 4000, points: 300, line: '', desc: '' });
  return NAMES[id];
};
for (const m of monsters) {
  const sh = shape(m), boost = (1 + 0.05 * RI) * (m.boss ? 1.15 : 1);
  const stats = Object.fromEntries(KEYS.map(k => [k, REF.stats[k] * sh[k] * boost]));
  const growth = Object.fromEntries(KEYS.map(k => [k, REF.growth[k] * sh[k] * boost]));
  const passive = scaleP(PASSIVE[m.element], m.boss ? 1.5 : 1);
  const names = [m.name, ...evoRows(m.id)];
  for (let t = 0; t < 3; t++) upsert(pets, { id: t ? `${m.id}_${t + 1}` : m.id, name: names[t], emoji: m.emoji, element: m.element,
    stats: scale(stats, TIER[t].s), growth: scale(growth, TIER[t].g), passive: scaleP(passive, TIER[t].p),
    skill: SKILLS[m.element][t], require: null, art: t ? m.id : '',
    desc: t === 0 ? `${m.name}的蛋孵出来的小伙伴${m.boss ? '，首领的蛋很难得' : ''}` : `${names[t - 1]}进化后的样子` });
  upsert(items, { id: 'egg_' + m.id, name: m.boss ? '闪亮的神秘蛋' : '神秘的蛋', emoji: '🥚', kind: 'egg', price: 0, points: 0, value: { pet: m.id },
    desc: `${m.boss ? `打败《${BOOK}》的首领才可能捡到，很少见` : `在《${BOOK}》打怪捡到的蛋`}；不知道里面是谁，孵出来才知道。孵化要连续答对 5 道题，答错了蛋还在`, quality: m.boss ? 'purple' : 'blue' });
}
{ const names = [bigGoat.name, ...evoRows('big_goat')];
  for (let t = 1; t < 3; t++) upsert(pets, { id: `big_goat_${t + 1}`, name: names[t], emoji: bigGoat.emoji, element: bigGoat.element,
    stats: scale(bigGoat.stats, TIER[t].s), growth: scale(bigGoat.growth, TIER[t].g), passive: scaleP(bigGoat.passive, TIER[t].p),
    skill: 'horn_charge', require: null, art: 'big_goat', desc: `${names[t - 1]}进化后的样子` }); }
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);
