// Content pack 4 (story 002): 《杰克与魔豆》(英国民间故事，公有领域；文字为本项目自己改写) → assets/content-src/regions/jack_beanstalk/region.xlsx
// plus the pieces common.xlsx needs for it: the story pet 金蛋小母鸡 `gold_hen`, her skill 金蛋 `golden_egg`, the set 豆藤行者套.
// The story is in story.ink and the exploration scenes in explore.json next to the workbook; designers edit those and the
// workbook by hand from now on. Safe to run twice: the workbook is rewritten from this file, common.xlsx rows are upserted by id.
// Levels: run node tools/content/patch-relevel.mjs after this — it moves the book onto its 3-level band (GDD §10.9).
// usage: node tools/content/seed-jack-beanstalk.mjs
import ExcelJS from 'exceljs';
import { mkdirSync } from 'node:fs';

const ID = 'jack_beanstalk', DIR = `assets/content-src/regions/${ID}`, SRC = 'assets/content-src';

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
  id: ID, name: '杰克与魔豆', emoji: '🌱', order: 3,
  desc: '故事书《杰克与魔豆》褪色了：一夜长成的大豆藤一直通到云里，云上的城堡里住着爱发脾气的巨人。爬上去，把属于杰克家的东西拿回来！（中英双语）',
  recLevel: [14, 22], unlockAfter: 'three_pigs', themeTags: 'story|food|nature|animals',
  bg: ['0xcfe8ff', '0xd8efc0'], finalBattle: 'j_boss', storyPet: 'gold_hen',
  'voice.narrator': 'af_heart', 'voice.jack_mom': 'af_sarah', 'voice.jack': 'am_adam', 'voice.old_man': 'am_michael',
  'voice.cow': 'af_bella', 'voice.hen': 'af_nicole', 'voice.harp': 'bf_emma', 'voice.giant': 'am_michael',
  'voice.wife': 'af_sarah', 'voice.lady': 'af_bella', 'voice.baker': 'af_sarah', 'voice.peddler': 'am_adam',
};

const chapters = [
  { knot: 'j1', title: '饿肚子的早晨', recLevel: 14 },
  { knot: 'j2', title: '集市上的交易', recLevel: 15 },
  { knot: 'j3', title: '一夜之间的大豆藤', recLevel: 16 },
  { knot: 'j4', title: '爬呀，爬呀，爬', recLevel: 17 },
  { knot: 'j5', title: '云上的路', recLevel: 18 },
  { knot: 'j6', title: '巨人的厨房', recLevel: 19 },
  { knot: 'j7', title: '金币花光了', recLevel: 19 },
  { knot: 'j8', title: '会下金蛋的母鸡', recLevel: 20 },
  { knot: 'j9', title: '会唱歌的金竖琴', recLevel: 21 },
  { knot: 'j10', title: '故事讲完了', recLevel: 22 },
];

// stats follow the 7–13 级 curve of 三只小猪 stretched to 14–22 级 (hp ≈ 160 + 12×L, atk ≈ 4×L + 5, def ≈ 1.1×L + 10, exp ≈ 6.04×L²)
const D = (item, rate, min, max) => (min ? { item, rate, min, max } : { item, rate });
const common = [D('evo_stone', 0.02), D('forget_glass', 0.015)];
const A = (power, weight) => ({ kind: 'attack', power, weight });
const monsters = [
  { id: 'field_rat', name: '偷菜鼠', emoji: '🐀', element: 'earth', level: 14, stats: { hp: 330, atk: 61, def: 26, spd: 16 }, res: {},
    intents: [A(1, 3), { kind: 'status', power: 0.6, weight: 1, value: 0.2 }], drops: [D('forge_stone', 0.3), D('equip:leaf_cap', 0.04), ...common], exp: 1184, gold: 56, boss: false, phase2At: 0, desc: '' },
  { id: 'road_goat', name: '撞角山羊', emoji: '🐐', element: 'thunder', level: 15, stats: { hp: 360, atk: 66, def: 27, spd: 14 }, res: {},
    intents: [A(1, 3), { kind: 'charge', power: 2, weight: 1 }], drops: [D('ether', 0.3), D('equip:cloud_boots', 0.04), ...common], exp: 1359, gold: 60, boss: false, phase2At: 0, desc: '' },
  { id: 'bean_sprout', name: '豆苗精', emoji: '🌱', element: 'earth', level: 16, stats: { hp: 390, atk: 70, def: 33, spd: 10 }, res: { res_earth: 0.3 },
    intents: [A(1, 2), { kind: 'defend', power: 0, weight: 2, value: 1 }], drops: [D('forge_stone', 0.5), D('equip:vine_vest', 0.04), ...common], exp: 1546, gold: 64, boss: false, phase2At: 0, desc: '' },
  { id: 'vine_snake', name: '缠藤蛇', emoji: '🐍', element: 'water', level: 17, stats: { hp: 365, atk: 76, def: 28, spd: 17 }, res: {},
    intents: [A(1, 3), { kind: 'status', power: 0.7, weight: 1, value: 0.25 }], drops: [D('ether', 0.3), D('equip:bean_staff', 0.04), ...common], exp: 1746, gold: 68, boss: false, phase2At: 0, desc: '' },
  { id: 'cloud_lamb', name: '云朵羊', emoji: '🐑', element: 'wind', level: 18, stats: { hp: 400, atk: 74, def: 30, spd: 16 }, res: { res_wind: 0.3 },
    intents: [A(1, 3), { kind: 'heal', power: 0.2, weight: 1 }], drops: [D('equip:cloud_dagger', 0.04), ...common], exp: 1957, gold: 72, boss: false, phase2At: 0, desc: '' },
  { id: 'storm_cloud', name: '小雷云', emoji: '⛈️', element: 'thunder', level: 19, stats: { hp: 395, atk: 84, def: 26, spd: 18 }, res: {},
    intents: [A(1, 2), { kind: 'charge', power: 2.2, weight: 2 }], drops: [D('reroll_stone', 0.2), D('equip:pod_bow', 0.04), ...common], exp: 2180, gold: 76, boss: false, phase2At: 0, desc: '' },
  { id: 'soup_pot', name: '汤锅怪', emoji: '🍲', element: 'fire', level: 20, stats: { hp: 1200, atk: 88, def: 38, spd: 9 }, res: { res_fire: 0.3 },
    intents: [A(1, 2), { kind: 'defend', power: 0, weight: 1, value: 1.2 }, { kind: 'charge', power: 2.2, weight: 1 }, { kind: 'heal', power: 0.1, weight: 1 }],
    drops: [D('forge_stone', 1, 2, 2), D('equip:jack_axe', 0.08), ...common], exp: 2900, gold: 120, boss: false, phase2At: 0, desc: '巨人家的大汤锅活了。怕水（水克火）。它会蓄力、会给自己回血，别拖太久' },
  { id: 'giant_hound', name: '巨人的大狗', emoji: '🐕', element: 'dark', level: 21, stats: { hp: 520, atk: 92, def: 34, spd: 17 }, res: {},
    intents: [A(1, 3), { kind: 'charge', power: 2.2, weight: 1 }, { kind: 'status', power: 0.7, weight: 1, value: 0.25 }], drops: [D('forge_stone', 0.4), D('equip:spoon_hammer', 0.04), ...common], exp: 2664, gold: 84, boss: false, phase2At: 0, desc: '' },
  { id: 'guard_goose', name: '看门大鹅', emoji: '🪿', element: 'wind', level: 21, stats: { hp: 1350, atk: 94, def: 36, spd: 20 }, res: { res_wind: 0.3 },
    intents: [A(1, 3), { kind: 'charge', power: 2.4, weight: 2 }, { kind: 'status', power: 0.7, weight: 1, value: 0.25 }],
    drops: [D('reroll_stone', 0.5), D('equip:cloud_dagger', 0.08), ...common], exp: 3200, gold: 130, boss: false, phase2At: 0, desc: '嘎嘎嘎！它把城堡的门看得死死的。怕火（火克风）' },
  { id: 'sky_giant', name: '云上的巨人', emoji: '👹', element: 'dark', level: 22, stats: { hp: 4800, atk: 100, def: 46, spd: 12 }, res: { res_dark: 0.4, res_earth: 0.2 },
    intents: [A(1, 3), { kind: 'charge', power: 2.2, weight: 2 }, { kind: 'defend', power: 0, weight: 1, value: 1.2 }, { kind: 'howl', power: 2.6, weight: 2, phase: 2 }, { kind: 'summon', power: 0, weight: 1, phase: 2, summon: 'giant_hound' }],
    drops: [D('forge_stone', 1, 3, 3), D('equip:spoon_hammer', 0.3), D('equip:harp_pendant', 0.06), D('evo_stone', 0.2, 1, 1), D('forget_glass', 0.2, 1, 1)],
    exp: 3400, gold: 700, boss: true, phase2At: 0.5, desc: '怕光（光克暗）。「Fee-fi-fo-fum!」的吼声就是蓄力：先举护盾；二阶段会叫来大狗' },
];

const reward = (exp, gold, extra = {}) => ({ exp, gold, ...extra });
const battles = [
  { id: 'j_b1', name: '偷菜鼠来了', waves: [['field_rat', 'field_rat']], recLevel: 14, recRank: 'r0', tutorial: '', firstReward: reward(770, 300, { items: { potion_m: 2 } }), reward: reward(73, 28), repeatable: 1, field: 0 },
  { id: 'j_b2', name: '集市路上的山羊', waves: [['road_goat', 'field_rat']], recLevel: 15, recRank: 'r0', tutorial: '', firstReward: reward(830, 330, { items: { potion_m: 2 } }), reward: reward(80, 30), repeatable: 1, field: 0 },
  { id: 'j_b3', name: '大豆藤脚下', waves: [['bean_sprout', 'bean_sprout']], recLevel: 16, recRank: 'r0', tutorial: '', firstReward: reward(880, 350, { items: { reroll_stone: 2 } }), reward: reward(86, 32), repeatable: 1, field: 0 },
  { id: 'j_b4', name: '缠人的藤蔓', waves: [['vine_snake', 'bean_sprout']], recLevel: 17, recRank: 'r0', tutorial: '', firstReward: reward(940, 375, { items: { potion_l: 1 } }), reward: reward(92, 34), repeatable: 1, field: 0 },
  { id: 'j_b5', name: '云朵草地', waves: [['cloud_lamb', 'cloud_lamb'], ['storm_cloud']], recLevel: 18, recRank: 'r0', tutorial: '', firstReward: reward(1000, 400, { items: { reroll_stone: 2 } }), reward: reward(98, 36), repeatable: 1, field: 0 },
  { id: 'j_b6', name: '汤锅怪', waves: [['soup_pot']], recLevel: 19, recRank: 'r0', tutorial: '', firstReward: reward(1250, 480, { items: { forge_stone: 3 }, equip: ['jack_axe'] }), reward: reward(110, 40), repeatable: 1, field: 0 },
  { id: 'j_b7', name: '巨人的大狗', waves: [['giant_hound', 'giant_hound']], recLevel: 20, recRank: 'r0', tutorial: '', firstReward: reward(1150, 460, { items: { potion_l: 2 } }), reward: reward(104, 38), repeatable: 1, field: 0 },
  { id: 'j_b8', name: '看门大鹅', waves: [['guard_goose', 'giant_hound']], recLevel: 21, recRank: 'r0', tutorial: '', firstReward: reward(1300, 520, { items: { reroll_stone: 3 } }), reward: reward(116, 42), repeatable: 1, field: 0 },
  { id: 'j_boss', name: 'Boss：云上的巨人', waves: [['sky_giant']], recLevel: 22, recRank: 'r0', tutorial: '',
    firstReward: reward(3400, 1200, { equip: ['spoon_hammer'], items: { evo_stone: 1, forget_glass: 1 } }), reward: reward(330, 130), repeatable: 1, field: 0 },
  { id: 'jf_road', name: '田间小路', waves: [['field_rat', 'road_goat']], recLevel: 14, recRank: 'r0', tutorial: '', firstReward: {}, reward: reward(24, 9), repeatable: 1, field: 1 },
  { id: 'jf_stalk', name: '豆藤林', waves: [['bean_sprout', 'vine_snake']], recLevel: 16, recRank: 'r0', tutorial: '', firstReward: {}, reward: reward(30, 12), repeatable: 1, field: 1 },
  { id: 'jf_cloud', name: '云朵草地边', waves: [['cloud_lamb', 'storm_cloud']], recLevel: 18, recRank: 'r0', tutorial: '', firstReward: {}, reward: reward(36, 14), repeatable: 1, field: 1 },
  { id: 'jf_castle', name: '城堡台阶', waves: [['giant_hound', 'giant_hound'], ['guard_goose']], recLevel: 21, recRank: 'r0', tutorial: '', firstReward: {}, reward: reward(44, 17), repeatable: 1, field: 1 },
];

const npcs = [
  { id: 'jack', name: '杰克', emoji: '👦', role: '伙伴 · 勇敢又爱动脑筋的男孩', shop: [], knot: 'npc_jack', companion: 1 },
  { id: 'harp', name: '金竖琴', emoji: '🎶', role: '伙伴 · 会唱歌的竖琴', shop: [], knot: 'npc_harp', companion: 1 },
  { id: 'baker', name: '面包婶婶', emoji: '👩‍🍳', role: '面包师 · 卖药水', shop: ['potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'revive_bell', 'rainbow_potion', 'life_gourd'], knot: 'npc_baker', companion: 0 },
  { id: 'peddler', name: '货郎老乔', emoji: '🧔', role: '货郎 · 做装备', shop: ['equip:leaf_cap', 'equip:vine_vest', 'equip:cloud_boots', 'equip:bean_staff', 'equip:pod_bow', 'equip:jack_axe', 'equip:cloud_dagger', 'equip:spoon_hammer'], knot: 'npc_peddler', companion: 0 },
  { id: 'jack_mom', name: '杰克妈妈', emoji: '👩', role: '杰克的妈妈（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'old_man', name: '魔豆老爷爷', emoji: '🧙', role: '卖魔豆的神秘老人（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'cow', name: '小白牛', emoji: '🐄', role: '杰克家的奶牛（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'hen', name: '金蛋母鸡', emoji: '🐔', role: '会下金蛋的母鸡（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'lady', name: '集市上的太太', emoji: '👒', role: '想便宜买牛的太太（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'wife', name: '巨人太太', emoji: '👵', role: '住在城堡里的好心人（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'giant', name: '云上的巨人', emoji: '👹', role: '爱发脾气的巨人（只在故事里）', shop: [], knot: '', companion: 0 },
];

const quests = [
  { id: 'q_jack_rats', type: 'side', giver: 'jack', title: '追赶偷菜鼠', desc: '杰克说：偷菜鼠把我家的菜园啃光了！打退 5 只偷菜鼠吧。', goal: { kind: 'kill', target: 'field_rat', n: 5 }, reward: { exp: 700, gold: 300 }, requires: 'chapter:1', bond: { jack: 30 } },
  { id: 'q_baker_bread', type: 'side', giver: 'baker', title: '新鲜的面包', desc: '面包婶婶说：路上不太平，面包送不出去。在野外打赢 5 场战斗，把坏蛋赶走。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: 900, points: 150 }, requires: 'chapter:2', bond: {} },
  { id: 'q_jack_level', type: 'side', giver: 'jack', title: '爬上云端要多大本事', desc: '杰克说：爬那么高的豆藤，要很强才行。等你到 20 级，我们一起上去！', goal: { kind: 'level', target: '', n: 20 }, reward: { exp: 1200, items: { potion_l: 3 } }, requires: 'chapter:4', bond: { jack: 30 } },
  { id: 'q_harp_songs', type: 'side', giver: 'harp', title: '找回歌声', desc: '金竖琴说：小雷云的轰隆声盖住了我的歌。打退 4 只小雷云吧。', goal: { kind: 'kill', target: 'storm_cloud', n: 4 }, reward: { exp: 1300, gold: 500, items: { potion_l: 2 } }, requires: 'chapter:9', bond: { harp: 30 } },
  { id: 'q_peddler_goose', type: 'side', giver: 'peddler', title: '大鹅别叫了', desc: '货郎老乔说：看门大鹅嘎嘎叫，吵得我睡不着。去让它安静下来，打退 2 只。', goal: { kind: 'kill', target: 'guard_goose', n: 2 }, reward: { exp: 1500, gold: 600, items: { reroll_stone: 2 } }, requires: 'chapter:8', bond: {} },
];

const commissions = [
  { id: 'c_rat', target: 'field_rat', min: 3, max: 5, reward: { exp: 550, gold: 160 } },
  { id: 'c_goat', target: 'road_goat', min: 2, max: 4, reward: { exp: 640, gold: 180 } },
  { id: 'c_sprout', target: 'bean_sprout', min: 3, max: 5, reward: { exp: 740, gold: 200 } },
  { id: 'c_cloud', target: 'storm_cloud', min: 2, max: 4, reward: { exp: 1050, gold: 260, items: { ether: 1 } } },
  { id: 'c_hound', target: 'giant_hound', min: 2, max: 3, reward: { exp: 1300, gold: 320, items: { forge_stone: 1 } } },
];

// level = the adventure level needed to wear it; white pieces keep the §7.1 budget (config equipBudget × the hero's base stat at that level, ±10%), checked by tests/unit/evolve-sets-drops.test.ts
const equipment = [
  { id: 'leaf_cap', name: '豆叶帽', emoji: '🍃', slot: 'head', quality: 'white', stats: { def: 13, hp: 121 }, price: 600, region: ID, level: 14 },
  { id: 'bean_staff', name: '豆藤法杖', emoji: '🪄', slot: 'weapon', quality: 'white', stats: { atk: 28, dmg_earth: 0.06 }, price: 1100, region: ID, level: 14, wtype: 'staff' },
  { id: 'vine_vest', name: '藤叶背心', emoji: '🦺', slot: 'body', quality: 'white', stats: { def: 18, hp: 179, res_earth: 0.05 }, price: 900, region: ID, level: 15 },
  { id: 'pod_bow', name: '豆荚弓', emoji: '🏹', slot: 'weapon', quality: 'white', stats: { atk: 29, splash_rate: 0.07 }, price: 1200, region: ID, level: 15, wtype: 'bow' },
  { id: 'cloud_boots', name: '云朵靴', emoji: '👟', slot: 'feet', quality: 'white', stats: { def: 10, spd: 2 }, price: 700, region: ID, level: 16 },
  { id: 'jack_axe', name: '杰克的小斧', emoji: '🪓', slot: 'weapon', quality: 'white', stats: { atk: 35, crit_rate: 0.05 }, price: 1350, region: ID, level: 16, wtype: 'sword' },
  { id: 'cloud_dagger', name: '云刃', emoji: '🔪', slot: 'weapon', quality: 'white', stats: { atk: 29, spd: 4, combo_rate: 0.07 }, price: 1450, region: ID, level: 17, spread: 0.1, wtype: 'blade' },
  { id: 'spoon_hammer', name: '巨人的大木勺', emoji: '🥄', slot: 'weapon', quality: 'white', stats: { atk: 44, pierce_rate: 0.06 }, price: 1500, region: ID, level: 18, spread: 0.25, wtype: 'hammer' },
  { id: 'harp_pendant', name: '金竖琴挂坠', emoji: '🎼', slot: 'acc', quality: 'orange', stats: { hp: 130, spd: 2 }, price: 7000, region: ID, level: 20, special: { lifesteal: 0.05, dmg_light: 0.1 },
    lore: '金竖琴唱过的歌，被谱成了小小的挂坠：出手的时候，会把伤害的一小部分变成体力还给你' },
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

/* ---------------- common.xlsx: the story pet, her skill, the set ---------------- */
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function upsert(ws, obj) {
  const h = head(ws);
  let row = null;
  ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === obj.id) row = r; });
  if (!row) row = ws.addRow([]);
  for (const [k, v] of Object.entries(obj)) {
    const i = h.indexOf(k);
    if (i < 0) throw new Error(`${ws.name} has no column ${k}`);
    row.getCell(i).value = k.endsWith('{}') && typeof v === 'object' ? JSON.stringify(v) : Array.isArray(v) ? v.join('|') : v;
  }
}
const cpath = `${SRC}/common.xlsx`, cb = new ExcelJS.Workbook();
await cb.xlsx.readFile(cpath);
upsert(cb.getWorksheet('skills'), {
  id: 'golden_egg', name: '金蛋', emoji: '🥚', element: 'light', target: 'ally', power: 0, mpCost: 13, cooldown: 0,
  'effects{}': [{ kind: 'heal', value: 0.35 }, { kind: 'shield', value: 0.1, turns: 2 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'seeds',
  desc: '童话伙伴技能：金蛋母鸡下一枚暖暖的金蛋，给一个队友回复 35% 体力，再加一层小护盾',
});
upsert(cb.getWorksheet('pets'), {
  id: 'gold_hen', name: '金蛋母鸡', emoji: '🐔', element: 'light',
  'stats{}': { hp: 105, atk: 10, def: 6, spd: 11 }, 'growth{}': { hp: 26, atk: 2.8, def: 2, spd: 0.7 },
  'passive{}': { dmg_light: 0.08, res_dark: 0.1 }, skill: 'golden_egg', 'require{}': '',
  desc: '童话伙伴：讲完《杰克与魔豆》的故事后，会下金蛋的母鸡要跟你去冒险。她的蛋暖暖的，连巨人的坏脾气都能焐化',
});
upsert(cb.getWorksheet('sets'), {
  id: 'beanstalk_set', name: '豆藤行者套', emoji: '🌱', 'pieces[]': ['leaf_cap', 'vine_vest', 'cloud_boots', 'bean_staff'],
  'bonus{}': { 2: { spd: 2 }, 3: { hp: 140 }, 4: { atk: 6, crit_rate: 0.05 } }, desc: '穿上它，爬豆藤又快又稳',
});
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);
