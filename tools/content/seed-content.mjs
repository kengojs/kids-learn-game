// One-time seed: writes the starting Excel workbooks that designers edit from now on.
//   assets/content-src/common.xlsx, assets/content-src/knowledge.xlsx, assets/content-src/regions/<id>/region.xlsx
// Column conventions (read by build-content.mjs): "name[]" = list separated by |, "name{}" = JSON, others = text/number.
// Usage: node tools/seed-content.mjs [--force]   (refuses to overwrite existing workbooks without --force)
import ExcelJS from 'exceljs';
import { existsSync, mkdirSync } from 'node:fs';
import { words, sentences, grammar } from './seed-knowledge.mjs';

const force = process.argv.includes('--force');
async function book(path, sheets) {
  if (existsSync(path) && !force) { console.log('skip (exists)', path); return; }
  mkdirSync(path.replace(/\/[^/]+$/, ''), { recursive: true });
  const wb = new ExcelJS.Workbook();
  for (const [name, cols, rows, note] of sheets) {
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
    if (note) ws.getCell('A1').note = note;
  }
  await wb.xlsx.writeFile(path);
  console.log('wrote', path);
}
const kv = o => Object.entries(o).map(([key, value]) => ({ key, value: typeof value === 'object' ? JSON.stringify(value) : value }));
const EL = ['fire', 'water', 'thunder', 'wind', 'earth', 'light', 'dark'];
const ELZH = { fire: '火', water: '水', thunder: '雷', wind: '风', earth: '土', light: '光', dark: '暗' };

/* ================= common.xlsx ================= */
const attributes = [
  { id: 'hp', name: '体力', kind: 'flat', min: 1, max: 999999, cap: 999999, group: 'base' },
  { id: 'mp', name: '魔力', kind: 'flat', min: 0, max: 99999, cap: 99999, group: 'base' },
  { id: 'atk', name: '攻击', kind: 'flat', min: 1, max: 99999, cap: 99999, group: 'base' },
  { id: 'def', name: '防御', kind: 'flat', min: 0, max: 99999, cap: 99999, group: 'base' },
  { id: 'spd', name: '速度', kind: 'flat', min: 1, max: 9999, cap: 9999, group: 'base' },
  { id: 'crit_rate', name: '暴击率', kind: 'percent', min: 0, max: 1, cap: 0.8, group: 'combat' },
  { id: 'crit_dmg', name: '暴击伤害', kind: 'percent', min: 1, max: 10, cap: 5, group: 'combat' },
  { id: 'combo_rate', name: '连击率', kind: 'percent', min: 0, max: 1, cap: 0.6, group: 'combat' },
  { id: 'combo_count', name: '连击次数', kind: 'flat', min: 1, max: 10, cap: 5, group: 'combat' },
  { id: 'pierce_rate', name: '破防率', kind: 'percent', min: 0, max: 1, cap: 0.8, group: 'combat' },
  { id: 'pierce_depth', name: '破防程度', kind: 'percent', min: 0, max: 1, cap: 0.8, group: 'combat' },
  { id: 'counter_rate', name: '反击率', kind: 'percent', min: 0, max: 1, cap: 0.5, group: 'combat' },
  { id: 'lifesteal', name: '吸血', kind: 'percent', min: 0, max: 1, cap: 0.5, group: 'combat' },
  ...EL.map(e => ({ id: 'dmg_' + e, name: ELZH[e] + '属性伤害', kind: 'percent', min: 0, max: 10, cap: 3, group: 'element' })),
  ...EL.map(e => ({ id: 'res_' + e, name: ELZH[e] + '属性抗性', kind: 'percent', min: -1, max: 1, cap: 0.75, group: 'element' })),
  { id: 'heal_bonus', name: '治疗加成', kind: 'percent', min: 0, max: 5, cap: 2, group: 'reserved' },
  { id: 'mp_regen', name: '魔力回复', kind: 'flat', min: 0, max: 999, cap: 999, group: 'reserved' },
];
const elements = [
  { id: 'fire', name: '火', emoji: '🔥', beats: 'wind' }, { id: 'wind', name: '风', emoji: '🌪️', beats: 'earth' },
  { id: 'earth', name: '土', emoji: '🪨', beats: 'thunder' }, { id: 'thunder', name: '雷', emoji: '⚡', beats: 'water' },
  { id: 'water', name: '水', emoji: '💧', beats: 'fire' }, { id: 'light', name: '光', emoji: '✨', beats: 'dark' },
  { id: 'dark', name: '暗', emoji: '🌑', beats: 'light' }, { id: 'none', name: '无', emoji: '⚪', beats: '' },
];
const config = {
  counterMul: 1.5, resistedMul: 0.75, comboHitMul: 0.6, resCap: 0.75,
  stageUp: 2, dailyCap: 3, decay: [1, 0.5, 0.25], fallback: 2, masteryDays: 30, requireStage: 3,
  'points.new': 10, 'points.learning': 6, 'points.review': 4, 'points.nodeBase': 5, 'points.mastered': 30, 'points.rankUp': 200,
  loadoutMax: 6, forgeUnlockLevel: 10, trialDays: 7,
  expBase: 100, expPow: 2, rebirthExpMul: 1.5, baseCap: 100, rebirthCapAdd: 20, rebirthsBeforeAwaken: 3, awakenCapAdd: 10,
  rebirthBonus: { hp: 80, atk: 8, def: 5, spd: 1 }, rebirthRes: 0.05,
  forgeFloor: 0.05, forgeStep: 0.02, rerollGold: 200, enhanceGold: 60, synthLoss: 0.334,
  mpRegen: 4, potionHeal: 0.4,
  expDecay: 0.75, expFloor: 0.05, petExpRate: 1.2,
  spdWobble: 0.1, petAimChance: 0.35, summonMax: 3, counterPower: 0.8, petAttackPower: 1,
};
const ranks = [
  { id: 'r0', name: '学徒', words: 0, sentences: 0, grammar: 0, reward: '初始技能、初始宠物（剧情给）、白色装备' },
  { id: 'r1', name: '见习法师', words: 30, sentences: 5, grammar: 1, reward: '第 2 只宠物、绿色装备' },
  { id: 'r2', name: '初级法师', words: 80, sentences: 15, grammar: 3, reward: '元素技能、蓝色装备' },
  { id: 'r3', name: '中级法师', words: 160, sentences: 30, grammar: 6, reward: '紫色装备' },
  { id: 'r4', name: '高级法师', words: 300, sentences: 55, grammar: 12, reward: '群体技能' },
  { id: 'r5', name: '大魔导师', words: 500, sentences: 90, grammar: 20, reward: '橙色装备、传说宠物' },
  { id: 'r6', name: '贤者', words: 700, sentences: 130, grammar: 30, reward: '红色装备、觉醒技能' },
];
const schedule = ['word', 'sentence', 'grammar'].flatMap(kind => [1, 2, 4, 7, 16].map((gap, i) => ({ kind, node: i + 1, gapDays: gap })));
const levelStats = [
  { stat: 'hp', base: 120, perLevel: 28 }, { stat: 'mp', base: 30, perLevel: 3 }, { stat: 'atk', base: 14, perLevel: 4.4 },
  { stat: 'def', base: 6, perLevel: 2.2 }, { stat: 'spd', base: 10, perLevel: 0.5 },
  { stat: 'crit_rate', base: 0.05, perLevel: 0 }, { stat: 'crit_dmg', base: 1.5, perLevel: 0 },
  { stat: 'combo_rate', base: 0.05, perLevel: 0 }, { stat: 'combo_count', base: 1, perLevel: 0 },
  { stat: 'pierce_rate', base: 0.05, perLevel: 0 }, { stat: 'pierce_depth', base: 0.3, perLevel: 0 },
];
const levelRewards = [
  { level: 3, skill: 'spark', slots: 4 }, { level: 6, skill: 'break_spell', slots: 5 }, { level: 8, skill: 'splash', slots: 6 },
  { level: 11, skill: 'wind_gust', slots: 6 }, { level: 13, skill: 'vine_bind', slots: 6 }, { level: 16, skill: 'heal_song', slots: 6 },
];
const S = (id, name, emoji, element, target, power, mpCost, cooldown, effects, desc, unlockRank = 'r0', unlockLevel = 1) =>
  ({ id, name, emoji, element, target, power, mpCost, cooldown, effects, unlockRank, unlockLevel, desc, pointsPerLevel: 80 });
const skills = [
  S('strike', '魔杖敲击', '🪄', 'none', 'single', 1.0, 0, 0, [], '普通攻击，不耗魔力'),
  S('fireball', '火球术', '🔥', 'fire', 'single', 1.6, 7, 0, [{ kind: 'burn', value: 0.06, turns: 2, chance: 0.5 }], '火属性单体。可能点燃（每回合掉血）'),
  S('stone_wall', '岩石护盾', '🛡️', 'earth', 'self', 0, 8, 3, [{ kind: 'shield', value: 0.45, turns: 2 }], '获得护盾，挡住大约半管血的伤害。敌人蓄力时用'),
  S('spark', '雷光击', '⚡', 'thunder', 'single', 1.5, 7, 1, [{ kind: 'stun', value: 1, turns: 1, chance: 0.3 }], '雷属性单体，30% 让敌人眩晕一回合'),
  S('break_spell', '破甲咒', '💥', 'none', 'single', 1.3, 6, 2, [{ kind: 'pierce', value: 0.7 }], '必定破防，无视 70% 防御。敌人防御时用'),
  S('splash', '水花术', '🌊', 'water', 'all', 1.0, 10, 2, [], '水属性群体攻击'),
  S('wind_gust', '疾风', '🌪️', 'wind', 'all', 1.05, 10, 2, [], '风属性群体攻击'),
  S('vine_bind', '藤蔓缠绕', '🌿', 'earth', 'single', 0.8, 8, 3, [{ kind: 'stun', value: 1, turns: 1, chance: 1 }], '必定让敌人一回合不能行动'),
  S('heal_song', '治愈之歌', '🎵', 'light', 'ally', 0, 10, 3, [{ kind: 'heal', value: 0.35 }], '给自己或宠物回复 35% 体力'),
  S('light_beam', '圣光', '✨', 'light', 'single', 1.9, 12, 1, [], '光属性单体强力攻击，克制暗属性'),
  S('leaf_blade', '风叶刃', '🍃', 'wind', 'single', 1.5, 7, 0, [], '风属性单体'),
  // pet skills
  S('seed_shot', '种子弹', '🌰', 'earth', 'single', 1.2, 0, 2, [], '宠物技能：土属性单体'),
  S('bloom_burst', '花开爆裂', '🌸', 'earth', 'all', 1.1, 0, 2, [], '宠物技能：土属性群体'),
  S('ember', '火苗', '🔥', 'fire', 'single', 1.3, 0, 2, [], '宠物技能：火属性单体'),
  S('bubble', '泡泡', '🫧', 'water', 'all', 0.8, 0, 3, [], '宠物技能：水属性群体'),
  S('mist_veil', '雾纱', '🌫️', 'wind', 'ally', 0, 0, 4, [{ kind: 'shield', value: 0.3, turns: 2 }], '宠物技能：给一个队友披上护盾'),
  // story pets: one per fairy tale, given when the tale is finished
  S('grandma_cake', '外婆的蛋糕', '🧁', 'light', 'ally', 0, 0, 3, [{ kind: 'heal', value: 0.3 }, { kind: 'shield', value: 0.15, turns: 2 }], '童话伙伴技能：从篮子里拿出蛋糕，给一个队友回复 30% 体力，再加一层小护盾'),
];
// skill effect shown in battle (src/ui/skillfx.ts): slash fireball lightning crack wave gust vines heal beam leaf shield seeds petals ember bubbles mist
const SKILL_FX = { strike: 'slash', fireball: 'fireball', stone_wall: 'shield', spark: 'lightning', break_spell: 'crack', splash: 'wave', wind_gust: 'gust',
  vine_bind: 'vines', heal_song: 'heal', light_beam: 'beam', leaf_blade: 'leaf', seed_shot: 'seeds', bloom_burst: 'petals', ember: 'ember', bubble: 'bubbles', mist_veil: 'mist', grandma_cake: 'heal' };
skills.forEach(s => { s.fx = SKILL_FX[s.id] ?? 'slash'; });
/* Spine characters in public/assets/spine/<id>/. use = the monster / pet / avatar ids drawn with it.
   anims maps our moves to the skeleton's animation names (idle / attack / cast / hit / die); missing ones fall back to code motion. */
/* Placeholders from the monsterspine819 pack (no licence: test only, replace before release). Converted from Spine 3.x
   with: node tools/content/spine3to4.mjs D:/workspace/monsterspine819 public/assets/spine <folder> ...
   The pack's animations: std = idle, atk = attack, skill = cast (not in every skeleton), jifei = knocked away. */
const GUAI = { idle: 'std', attack: 'atk', cast: 'skill', die: 'jifei' };
const guai = (id, use, scale = 1) => ({ id, skeleton: id + '.json', atlas: id + '.atlas', scale, skin: '', anims: GUAI, use, note: '占位素材（无授权，仅测试，上架前替换）' });
const spines = [
  // pets
  guai('guaiA3a', ['sprout_bunny']), guai('guaiD4a', ['bloom_bunny']), guai('guaiD2a', ['ember_kit']),
  guai('guaiB1a', ['puddle_pal']), guai('guaiD1a', ['mist_moth'], 0.8),
  // 欣欣草原
  guai('guaiB8a', ['angry_bunny']), guai('guaiS9a', ['dizzy_sheep']), guai('guaiS8a', ['firetail_fox']),
  guai('guaiSS2a', ['puddle_frog']), guai('guaiC6a', ['mud_pig']), guai('guaiA9a', ['thunder_bull']),
  guai('guaiA5a', ['little_wolf']), guai('guaiD7a', ['faded_wolf'], 1.1),
  // 迷雾森林
  guai('guaiC7a', ['mist_shroom']), guai('guaiA14a', ['ember_bat']), guai('guaiSS1a', ['river_otter']),
  guai('guaiA1a', ['stone_turtle']), guai('guaiC8a', ['storm_owl']), guai('guaiB5a', ['shadow_cub']),
  guai('guaiA11a', ['echo_treant'], 1.1),
];
const I = (id, name, emoji, kind, price, points, value, desc) => ({ id, name, emoji, kind, price, points, value, desc });
const items = [
  I('potion_s', '小回复药', '🧪', 'potion', 20, 0, { heal: 0.4 }, '战斗中回复 40% 体力（不用答题）'),
  I('potion_m', '回复药', '🍶', 'potion', 60, 0, { heal: 0.75 }, '战斗中回复 75% 体力'),
  I('ether', '魔力水', '🔷', 'potion', 30, 0, { mp: 25 }, '战斗中回复 25 魔力'),
  I('forge_stone', '强化石', '🪨', 'material', 40, 0, {}, '强化装备用'),
  I('reroll_stone', '洗练石', '💠', 'material', 80, 0, {}, '洗练装备词条用'),
  ...['white', 'green', 'blue', 'purple', 'orange', 'red'].map((q, i) => I('shard_' + q, ['白', '绿', '蓝', '紫', '橙', '红'][i] + '色碎片', '🔹', 'material', 0, 0, { quality: q }, '装备破碎得到，可用于合成')),
  I('gem_1', '初级保护宝石', '💚', 'gem', 300, 150, { protectTo: 6 }, '强化到 +6 以内失败时不破碎'),
  I('gem_2', '中级保护宝石', '💙', 'gem', 1200, 500, { protectTo: 9 }, '强化到 +9 以内失败时不破碎'),
  I('gem_3', '高级保护宝石', '💜', 'gem', 4000, 1500, { protectTo: 12 }, '强化到 +12 以内失败时不破碎'),
  I('gem_4', '传说保护宝石', '🧡', 'gem', 12000, 5000, { protectTo: 9999 }, '任意等级失败时都不破碎'),
  I('book_leaf_blade', '技能书·风叶刃', '📗', 'book', 0, 120, { skill: 'leaf_blade' }, '学会风叶刃'),
  I('book_heal_song', '技能书·治愈之歌', '📘', 'book', 0, 260, { skill: 'heal_song' }, '学会治愈之歌'),
  I('magic_seed', '魔力种子', '🌱', 'seed', 0, 0, {}, '用学识积分浇灌，会慢慢长大（外观）'),
  I('soft_feather', '柔软的羽毛', '🪶', 'key', 0, 0, {}, '迷糊羊身上掉下来的羽毛'),
  I('wolf_fang', '大灰狼的牙', '🦷', 'material', 0, 0, {}, '大灰狼掉下的一颗牙'),
  I('memento_feather', '纪念物·皮皮的羽毛', '🪶', 'memento', 0, 0, {}, '皮皮送给你的第一根飞羽（收藏）'),
  I('memento_ribbon', '纪念物·小红帽的丝带', '🎀', 'memento', 0, 0, {}, '小红帽帽子上的红丝带（收藏）'),
  I('egg_ember', '火花狐的蛋', '🥚', 'egg', 0, 0, { pet: 'ember_kit' }, '孵化需要掌握 5 个动物单词'),
];
const E = (id, name, emoji, slot, stats, price, region = 'xinxin_meadow') => ({ id, name, emoji, slot, quality: 'white', stats, price, region });
const equipment = [
  E('wood_wand', '木魔杖', '🪄', 'weapon', { atk: 6 }, 60), E('grass_wand', '青草法杖', '🌿', 'weapon', { atk: 9, dmg_wind: 0.05 }, 150),
  E('straw_hat', '草帽', '👒', 'head', { def: 2, hp: 20 }, 50), E('cloth_robe', '布法袍', '🥋', 'body', { def: 4, hp: 30 }, 80),
  E('leaf_gloves', '叶子手套', '🧤', 'hands', { atk: 2, def: 1 }, 50), E('grass_boots', '草编靴', '👢', 'feet', { spd: 1, def: 1 }, 50),
  E('bunny_charm', '兔子护符', '🐰', 'acc', { hp: 25 }, 70), E('fox_ring', '狐火戒指', '💍', 'acc', { crit_rate: 0.03, atk: 2 }, 120),
];
const qualities = [
  { id: 'white', name: '白', color: '0x9aa5ad', affixes: 0, statMul: 1, rank: 'r0', shards: 1 },
  { id: 'green', name: '绿', color: '0x2fa35e', affixes: 1, statMul: 1.25, rank: 'r1', shards: 2 },
  { id: 'blue', name: '蓝', color: '0x2f7fc6', affixes: 2, statMul: 1.6, rank: 'r2', shards: 3 },
  { id: 'purple', name: '紫', color: '0x8a5cf6', affixes: 3, statMul: 2.0, rank: 'r3', shards: 4 },
  { id: 'orange', name: '橙', color: '0xe8891c', affixes: 4, statMul: 2.6, rank: 'r5', shards: 6 },
  { id: 'red', name: '红', color: '0xd9363d', affixes: 5, statMul: 3.4, rank: 'r6', shards: 8 },
];
const A = (id, attr, slots, min, max, weight) => ({ id, attr, slots, min, max, weight });
const affixes = [
  A('atk', 'atk', ['weapon', 'hands', 'acc'], 2, 6, 10), A('def', 'def', ['head', 'body', 'feet'], 2, 5, 10), A('hp', 'hp', ['*'], 15, 40, 10),
  A('spd', 'spd', ['feet', 'acc'], 1, 2, 5), A('crit_rate', 'crit_rate', ['weapon', 'hands', 'acc'], 0.02, 0.05, 5),
  A('crit_dmg', 'crit_dmg', ['weapon', 'acc'], 0.1, 0.25, 4), A('combo_rate', 'combo_rate', ['hands', 'acc'], 0.02, 0.05, 4),
  A('counter_rate', 'counter_rate', ['body', 'acc'], 0.02, 0.05, 3), A('lifesteal', 'lifesteal', ['weapon'], 0.02, 0.04, 3),
  A('pierce_rate', 'pierce_rate', ['weapon', 'hands'], 0.03, 0.06, 4), A('pierce_depth', 'pierce_depth', ['weapon'], 0.03, 0.06, 3),
  ...EL.map(e => A('dmg_' + e, 'dmg_' + e, ['weapon', 'acc'], 0.04, 0.1, 2)),
  ...EL.map(e => A('res_' + e, 'res_' + e, ['head', 'body', 'feet', 'acc'], 0.04, 0.1, 2)),
];
const forgeRates = [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25, 0.2].map((rate, i) => ({ level: i + 1, rate }));
const synth = [{ quality: 'white', rate: 0.9 }, { quality: 'green', rate: 0.8 }, { quality: 'blue', rate: 0.65 }, { quality: 'purple', rate: 0.5 }, { quality: 'orange', rate: 0.35 }];
const P = (id, name, emoji, element, stats, growth, passive, skill, evolvesTo, evolveLevel, require, desc) => ({ id, name, emoji, element, stats, growth, passive, skill, evolvesTo, evolveLevel, require, desc });
const pets = [
  P('sprout_bunny', '芽芽兔', '🐇', 'earth', { hp: 90, atk: 9, def: 5, spd: 9 }, { hp: 22, atk: 2.6, def: 1.8, spd: 0.6 }, { counter_rate: 0.2 }, 'seed_shot', 'bloom_bunny', 8, { tag: 'colors', mastered: 5 }, '新手村送的小兔子，头上长着嫩芽'),
  P('bloom_bunny', '花冠兔', '🌸', 'earth', { hp: 150, atk: 14, def: 9, spd: 10 }, { hp: 28, atk: 3.6, def: 2.4, spd: 0.6 }, { counter_rate: 0.25, def: 6 }, 'bloom_burst', '', 0, null, '芽芽兔进化后的样子，头上开满花'),
  P('ember_kit', '火花狐', '🦊', 'fire', { hp: 80, atk: 12, def: 4, spd: 13 }, { hp: 20, atk: 3.2, def: 1.4, spd: 0.8 }, { combo_rate: 0.2, crit_rate: 0.05 }, 'ember', '', 0, { tag: 'animals', mastered: 5 }, '尾巴尖上有一团小火苗'),
  P('puddle_pal', '泡泡蛙', '🐸', 'water', { hp: 100, atk: 10, def: 6, spd: 8 }, { hp: 24, atk: 2.8, def: 2, spd: 0.5 }, { lifesteal: 0.2, res_fire: 0.1 }, 'bubble', '', 0, { kind: 'word', mastered: 10 }, '喜欢吐泡泡'),
  P('mist_moth', '雾翅蛾', '🦋', 'wind', { hp: 85, atk: 11, def: 5, spd: 14 }, { hp: 20, atk: 3, def: 1.6, spd: 1 }, { spd: 4 }, 'mist_veil', '', 0, { kind: 'sentence', mastered: 3 }, '迷雾森林的小精灵，会给主人披上雾纱'),
  // story pet: never on the "how to get" list's knowledge gates; the region's storyPet gives it when the tale is finished
  P('red_hood', '小红帽', '👧', 'light', { hp: 100, atk: 11, def: 6, spd: 12 }, { hp: 24, atk: 3, def: 2, spd: 0.8 }, { crit_rate: 0.1, res_dark: 0.15 }, 'grandma_cake', '', 0, null, '童话伙伴：讲完《小红帽》的故事后，她决定跟着你去冒险。篮子里永远有外婆的蛋糕'),
];
const avatars = [
  { id: 'avatar_01', emoji: '🧒', name: '短发' }, { id: 'avatar_02', emoji: '👧', name: '马尾' }, { id: 'avatar_03', emoji: '👦', name: '小刺头' },
  { id: 'avatar_04', emoji: '🧑‍🦱', name: '卷发' }, { id: 'avatar_05', emoji: '👩‍🦰', name: '红发' }, { id: 'avatar_06', emoji: '🧑‍🦳', name: '银发' },
];
const plans = [{ id: 'month', name: '月卡', days: 30, price: '待定' }, { id: 'quarter', name: '季卡', days: 90, price: '待定' }, { id: 'year', name: '年卡', days: 365, price: '待定' }];

await book('assets/content-src/common.xlsx', [
  ['config', ['key', 'value'], kv(config), '全局参数。points.* = 学识积分；decay = 当日第 1/2/3 次答对的收益系数'],
  ['attributes', ['id', 'name', 'kind', 'min', 'max', 'cap', 'group'], attributes, '属性注册表：加一行就是一个新属性。kind = flat / percent；cap = 上限'],
  ['elements', ['id', 'name', 'emoji', 'beats[]'], elements, 'beats = 克制谁（|分隔）'],
  ['ranks', ['id', 'name', 'words', 'sentences', 'grammar', 'reward'], ranks, '魔法阶位：三项「已掌握」数量同时达到才升阶'],
  ['review_schedule', ['kind', 'node', 'gapDays'], schedule, '艾宾浩斯节点：gapDays = 距上一次通过的天数'],
  ['level_stats', ['stat', 'base', 'perLevel'], levelStats, '冒险等级的基础属性'],
  ['level_rewards', ['level', 'skill', 'slots'], levelRewards, '每到某级给一个技能，并把技能栏扩到 slots 格'],
  ['skills', ['id', 'name', 'emoji', 'element', 'target', 'power', 'mpCost', 'cooldown', 'effects{}', 'unlockRank', 'unlockLevel', 'pointsPerLevel', 'fx', 'desc'], skills,
    'effects: [{kind: shield|stun|pierce|heal|defUp|atkDown|burn|mp, value, turns, chance}]'],
  ['items', ['id', 'name', 'emoji', 'kind', 'price', 'points', 'value{}', 'desc'], items, 'price = 金币价格；points = 学识积分价格（0 = 不能用积分买）'],
  ['equipment', ['id', 'name', 'emoji', 'slot', 'quality', 'stats{}', 'price', 'region'], equipment, '装备底子。实际品质掉落时随机。区域专属装备也可以放在区域表里'],
  ['qualities', ['id', 'name', 'color', 'affixes', 'statMul', 'rank', 'shards'], qualities, 'affixes = 随机词条数；rank = 装备需要的阶位；shards = 破碎时给多少碎片'],
  ['affixes', ['id', 'attr', 'slots[]', 'min', 'max', 'weight'], affixes, '词条池。slots 填 * = 任何部位'],
  ['forge_rates', ['level', 'rate'], forgeRates, '强化到该等级的成功率；之后每级 −forgeStep，最低 forgeFloor'],
  ['synth', ['quality', 'rate'], synth, '3 件该品质 → 1 件高一品质的成功率'],
  ['pets', ['id', 'name', 'emoji', 'element', 'stats{}', 'growth{}', 'passive{}', 'skill', 'evolvesTo', 'evolveLevel', 'require{}', 'desc'], pets,
    'stats = 1 级战斗属性，growth = 每级成长；passive = 宠物自己的被动（反击/连击/吸血等）；skill = 宠物主动技能；require = 学识门槛，如 {"tag":"animals","mastered":5}'],
  ['avatars', ['id', 'emoji', 'name'], avatars, '主角形象（之后换成 AI 生图）'],
  ['plans', ['id', 'name', 'days', 'price'], plans, '订阅档位，价格待定'],
  ['spines', ['id', 'skeleton', 'atlas', 'scale', 'skin', 'anims{}', 'use[]', 'note'], spines, 'Spine 角色：文件放 public/assets/spine/<id>/；use = 用它显示的怪物 / 宠物 / 形象 id；anims = idle/attack/cast/hit/die 对应的动画名'],
]);

/* ================= knowledge.xlsx ================= */
await book('assets/content-src/knowledge.xlsx', [
  ['words', ['id', 'en', 'zh', 'emoji', 'tags[]', 'order', 'exEn', 'exZh'], words.map((w, i) => ({ id: 'w:' + w.en, ...w, order: i + 1 })),
    '单词。order = 学习顺序；exEn/exZh = 例句'],
  ['sentences', ['id', 'en', 'zh', 'blank', 'requires[]', 'order'], sentences.map((s, i) => ({ ...s, order: i + 1 })),
    '句型。blank = 填空题挖掉第几个词（从 0 数）；requires = 依赖的单词，学到 requireStage 阶后才出'],
  ['grammar', ['id', 'title', 'explain', 'examples[]', 'wrongs[]', 'choices{}', 'make{}', 'requires[]', 'order'], grammar.map((g, i) => ({ ...g, order: i + 1 })),
    '语法。examples = 正确例句；wrongs = 错误句子（例句辨别题的干扰项）；make = 造句：[{zh, chunks, extra}]'],
]);

/* ================= regions ================= */
const M = (id, name, emoji, element, level, stats, res, intents, drops, exp, gold, extra = {}) => ({ id, name, emoji, element, level, stats, res, intents, drops, exp: Math.round(6 * level ** 2) + 4, gold: gold + level, boss: false, phase2At: 0, desc: '', ...extra }); // exp scales with level: ~3–4 battles per level at the recommended level
const atk = (power = 1, weight = 3) => ({ kind: 'attack', power, weight });
const regionSheets = (r) => [
  ['region', ['key', 'value'], kv(r.meta), '区域基本信息'],
  ['chapters', ['knot', 'title', 'recLevel'], r.chapters, '主线章节，按顺序。章节里用 Ink 标签 # battle: 战斗id 设置门槛'],
  ['monsters', ['id', 'name', 'emoji', 'element', 'level', 'stats{}', 'res{}', 'intents{}', 'drops{}', 'exp', 'gold', 'boss', 'phase2At', 'desc'], r.monsters,
    'intents: [{kind: attack|charge|defend|status|heal|summon|howl, power, weight, phase}]；drops: [{item, rate, min, max}]，item 写 equip:<id> = 掉装备'],
  ['battles', ['id', 'name', 'waves{}', 'recLevel', 'recRank', 'tutorial', 'firstReward{}', 'reward{}', 'repeatable', 'field'], r.battles,
    'waves = [[怪物id,...], ...] 一波一波打；field = 1 表示是野外可重复刷的战斗'],
  ['npcs', ['id', 'name', 'emoji', 'role', 'shop[]', 'knot', 'companion'], r.npcs, 'shop = 卖的东西（物品 id 或 equip:<id>）；knot = 闲聊用的 Ink 节点'],
  ['quests', ['id', 'type', 'giver', 'title', 'desc', 'goal{}', 'reward{}', 'requires', 'bond{}'], r.quests,
    'goal: {kind: kill|win|collect|talk|level, target, n}；requires = 前置任务 id 或 chapter:N'],
  ['commissions', ['id', 'target', 'min', 'max', 'reward{}'], r.commissions, '每日委托模板：讨伐 target N 只（min–max）'],
  ['equipment', ['id', 'name', 'emoji', 'slot', 'quality', 'stats{}', 'price', 'region'], r.equipment ?? [], '本区域专属装备（会并入总表）'],
  ['items', ['id', 'name', 'emoji', 'kind', 'price', 'points', 'value{}', 'desc'], r.items ?? [], '本区域专属物品（会并入总表）'],
];

const meadow = {
  meta: { id: 'xinxin_meadow', name: '小红帽', emoji: '🧺', order: 1, desc: '故事书《小红帽》褪色了：大灰狼偷走了故事里的古语。陪小红帽走到外婆家，把故事讲完吧！（中英双语）',
    recLevel: [1, 7], unlockAfter: '', themeTags: 'story|animals|colors|numbers|greetings', bg: ['0xbfe6ff', '0xcdeccf'], finalBattle: 'b_boss', storyPet: 'red_hood',
    'voice.narrator': 'af_heart', 'voice.lulu': 'af_bella', 'voice.chief': 'am_michael', 'voice.mom': 'af_sarah', 'voice.grandma': 'bf_emma', 'voice.wolf': 'am_adam', 'voice.smith': 'am_michael' },
  chapters: [
    { knot: 'ch1', title: '红帽子女孩', recLevel: 1 }, { knot: 'ch2', title: '出发去外婆家', recLevel: 2 },
    { knot: 'ch3', title: '森林里的狼', recLevel: 3 }, { knot: 'ch4', title: '外婆家的门', recLevel: 6 }, { knot: 'ch5', title: '故事讲完了', recLevel: 6 },
  ],
  monsters: [
    M('angry_bunny', '暴躁兔', '🐰', 'earth', 1, { hp: 70, atk: 12, def: 5, spd: 9 }, {}, [atk(1, 3), { kind: 'charge', power: 1.8, weight: 1 }], [{ item: 'gold', rate: 1, min: 3, max: 6 }, { item: 'equip:straw_hat', rate: 0.06 }], 14, 6),
    M('dizzy_sheep', '迷糊羊', '🐑', 'wind', 2, { hp: 85, atk: 11, def: 7, spd: 7 }, { res_earth: 0.2 }, [atk(1, 3), { kind: 'defend', power: 0, weight: 1, value: 1 }, { kind: 'status', power: 0.6, weight: 1, value: 0.2 }],
      [{ item: 'soft_feather', rate: 0.4 }, { item: 'equip:cloth_robe', rate: 0.05 }], 18, 7),
    M('firetail_fox', '火尾狐', '🦊', 'fire', 3, { hp: 95, atk: 16, def: 6, spd: 12 }, { res_fire: 0.3 }, [atk(1, 3), { kind: 'charge', power: 2, weight: 2 }],
      [{ item: 'equip:fox_ring', rate: 0.04 }, { item: 'egg_ember', rate: 0.03 }], 26, 9),
    M('puddle_frog', '水洼蛙', '🐸', 'water', 2, { hp: 80, atk: 12, def: 6, spd: 10 }, {}, [atk(1, 3), { kind: 'heal', power: 0.25, weight: 1 }], [{ item: 'ether', rate: 0.15 }, { item: 'equip:grass_boots', rate: 0.05 }], 20, 7),
    M('mud_pig', '泥巴猪', '🐷', 'earth', 4, { hp: 140, atk: 14, def: 14, spd: 5 }, { res_earth: 0.3 }, [atk(1, 2), { kind: 'defend', power: 0, weight: 2, value: 1 }],
      [{ item: 'forge_stone', rate: 0.3 }, { item: 'equip:leaf_gloves', rate: 0.05 }], 32, 11),
    M('thunder_bull', '雷角牛', '🐮', 'thunder', 4, { hp: 170, atk: 19, def: 10, spd: 8 }, { res_thunder: 0.3 }, [atk(1, 2), { kind: 'charge', power: 2.2, weight: 2 }],
      [{ item: 'forge_stone', rate: 0.4 }, { item: 'equip:grass_wand', rate: 0.05 }], 42, 14),
    M('little_wolf', '小灰狼', '🐺', 'dark', 5, { hp: 75, atk: 16, def: 6, spd: 13 }, {}, [atk(1, 3)], [{ item: 'equip:bunny_charm', rate: 0.05 }], 30, 10),
    M('faded_wolf', '大灰狼', '🐺', 'dark', 6, { hp: 880, atk: 51, def: 16, spd: 11 }, { res_dark: 0.4 }, [
      atk(1, 3), { kind: 'charge', power: 3.2, weight: 1 }, { kind: 'defend', power: 0, weight: 1, value: 2 },
      { kind: 'attack', power: 1.1, weight: 2, phase: 2 }, { kind: 'howl', power: 3.6, weight: 2, phase: 2 }, { kind: 'summon', power: 0, weight: 1, phase: 2, summon: 'little_wolf' },
    ], [{ item: 'wolf_fang', rate: 1, min: 1, max: 1 }, { item: 'equip:grass_wand', rate: 0.3 }], 300, 120,
    { boss: true, phase2At: 0.5, desc: '二阶段会嚎叫（下回合重击）并召唤小狼。怕光' }),
  ],
  battles: [
    { id: 'b_tut1', name: '第一战：暴躁兔', waves: [['angry_bunny']], recLevel: 1, recRank: 'r0', tutorial: 'answer', firstReward: { exp: 40, gold: 20, items: { potion_s: 2 } }, reward: { exp: 10, gold: 5 }, repeatable: 1, field: 0 },
    { id: 'b_tut2', name: '第二战：迷糊羊', waves: [['dizzy_sheep']], recLevel: 2, recRank: 'r0', tutorial: 'element', firstReward: { exp: 60, gold: 30, equip: ['wood_wand'] }, reward: { exp: 12, gold: 6 }, repeatable: 1, field: 0 },
    { id: 'b_tut3', name: '第三战：发怒的雷角牛', waves: [['thunder_bull']], recLevel: 3, recRank: 'r0', tutorial: 'intent', firstReward: { exp: 120, gold: 60, items: { potion_s: 3 } }, reward: { exp: 30, gold: 10 }, repeatable: 1, field: 0 },
    { id: 'b_boss', name: 'Boss：大灰狼', waves: [['faded_wolf']], recLevel: 6, recRank: 'r0', tutorial: '', firstReward: { exp: 400, gold: 300, equip: ['fox_ring'], items: { gem_1: 1 } }, reward: { exp: 120, gold: 60 }, repeatable: 1, field: 0 },
    { id: 'f_grass', name: '青草地', waves: [['angry_bunny', 'puddle_frog']], recLevel: 2, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 6, gold: 3 }, repeatable: 1, field: 1 },
    { id: 'f_hill', name: '羊儿坡', waves: [['dizzy_sheep', 'firetail_fox']], recLevel: 3, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 8, gold: 4 }, repeatable: 1, field: 1 },
    { id: 'f_mud', name: '泥巴塘', waves: [['mud_pig', 'puddle_frog']], recLevel: 4, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 10, gold: 5 }, repeatable: 1, field: 1 },
    { id: 'f_ridge', name: '雷鸣岗', waves: [['thunder_bull'], ['firetail_fox', 'angry_bunny']], recLevel: 5, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 14, gold: 7 }, repeatable: 1, field: 1 },
    { id: 'f_den', name: '狼穴外', waves: [['little_wolf', 'little_wolf']], recLevel: 5, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 12, gold: 6 }, repeatable: 1, field: 1 },
  ],
  npcs: [
    { id: 'lulu', name: '小红帽', emoji: '👧', role: '伙伴 · 戴红帽子的女孩', shop: '', knot: 'npc_lulu', companion: 1 },
    { id: 'chief', name: '书爷爷', emoji: '📖', role: '向导 · 住在书里', shop: ['book_leaf_blade', 'book_heal_song', 'gem_1', 'gem_2'], knot: 'npc_chief', companion: 0 },
    { id: 'pipi', name: '皮皮', emoji: '🐤', role: '伙伴 · 不会飞的小鸟', shop: '', knot: 'npc_pipi', companion: 1 },
    { id: 'smith', name: '猎人大叔', emoji: '🧔', role: '猎人 · 也会打铁', shop: ['equip:wood_wand', 'equip:straw_hat', 'equip:cloth_robe', 'equip:leaf_gloves', 'equip:grass_boots', 'forge_stone', 'reroll_stone'], knot: 'npc_smith', companion: 0 },
    { id: 'grocer', name: '杂货婶婶', emoji: '👩‍🌾', role: '杂货商', shop: ['potion_s', 'potion_m', 'ether', 'gem_1', 'gem_2', 'gem_3', 'gem_4'], knot: 'npc_grocer', companion: 0 },
    { id: 'grandma', name: '外婆', emoji: '👵', role: '小红帽的外婆', shop: '', knot: 'npc_grandma', companion: 0 },
    { id: 'mom', name: '妈妈', emoji: '👩', role: '小红帽的妈妈（只在故事里）', shop: '', knot: '', companion: 0 },
    { id: 'wolf', name: '大灰狼', emoji: '🐺', role: '故事里的坏蛋（只在故事里）', shop: '', knot: '', companion: 0 },
  ],
  quests: [
    { id: 'q_pipi_feather', type: 'side', giver: 'pipi', title: '皮皮的羽毛', desc: '皮皮想要 3 根柔软的羽毛，试着做一对新翅膀。迷糊羊身上有。', goal: { kind: 'collect', target: 'soft_feather', n: 3 },
      reward: { exp: 60, gold: 40, items: { memento_feather: 1 } }, requires: 'chapter:2', bond: { pipi: 25 } },
    { id: 'q_pipi_fly', type: 'side', giver: 'pipi', title: '学飞', desc: '皮皮说：等你到 4 级，就陪我去山坡上试飞！', goal: { kind: 'level', target: '', n: 4 },
      reward: { exp: 120, points: 60 }, requires: 'q_pipi_feather', bond: { pipi: 30 } },
    { id: 'q_lulu_walk', type: 'side', giver: 'lulu', title: '陪小红帽散步', desc: '在野外打赢 3 场战斗，陪小红帽看看草原（记得别离开大路）。', goal: { kind: 'win', target: 'field', n: 3 },
      reward: { exp: 80, points: 50, items: { memento_ribbon: 1 } }, requires: 'chapter:2', bond: { lulu: 30 } },
    { id: 'q_chief_pigs', type: 'side', giver: 'grandma', title: '外婆的菜园', desc: '泥巴猪把外婆的菜园拱坏了，打退 4 只泥巴猪。', goal: { kind: 'kill', target: 'mud_pig', n: 4 },
      reward: { exp: 150, gold: 120, items: { forge_stone: 3 } }, requires: 'chapter:5', bond: {} },
    { id: 'q_smith_fang', type: 'side', giver: 'smith', title: '狼牙法杖', desc: '把大灰狼的牙交给猎人大叔，他能打一件好东西。', goal: { kind: 'collect', target: 'wolf_fang', n: 1 },
      reward: { exp: 100, equip: ['grass_wand'] }, requires: 'chapter:5', bond: {} },
  ],
  commissions: [
    { id: 'c_bunny', target: 'angry_bunny', min: 3, max: 5, reward: { exp: 40, gold: 30 } },
    { id: 'c_sheep', target: 'dizzy_sheep', min: 3, max: 5, reward: { exp: 50, gold: 35, items: { soft_feather: 1 } } },
    { id: 'c_frog', target: 'puddle_frog', min: 3, max: 4, reward: { exp: 50, gold: 35, items: { ether: 1 } } },
    { id: 'c_pig', target: 'mud_pig', min: 2, max: 4, reward: { exp: 70, gold: 45, items: { forge_stone: 1 } } },
    { id: 'c_bull', target: 'thunder_bull', min: 2, max: 3, reward: { exp: 90, gold: 60, items: { forge_stone: 2 } } },
  ],
};

const forest = {
  meta: { id: 'misty_forest', name: '迷雾森林', emoji: '🌲', order: 2, desc: '森林被浓雾吞没，树精们把说过的话都忘了，森林里只剩回声。',
    recLevel: [7, 14], unlockAfter: 'xinxin_meadow', themeTags: 'nature|food|actions|feelings', bg: ['0xc7d8e6', '0xb9d6b8'], finalBattle: 'm_boss',
    'voice.narrator': 'af_heart', 'voice.momo': 'af_nicole' },
  chapters: [
    { knot: 'f1', title: '起雾了', recLevel: 8 }, { knot: 'f2', title: '会说话的蘑菇', recLevel: 9 },
    { knot: 'f3', title: '回声之树', recLevel: 11 }, { knot: 'f4', title: '雾散', recLevel: 13 },
  ],
  monsters: [
    M('mist_shroom', '雾蘑菇', '🍄', 'wind', 8, { hp: 260, atk: 36, def: 22, spd: 11 }, { res_wind: 0.3 }, [atk(1, 3), { kind: 'status', power: 0.7, weight: 1, value: 0.25 }], [{ item: 'forge_stone', rate: 0.4 }, { item: 'equip:moss_hood', rate: 0.05 }], 70, 20),
    M('ember_bat', '火蝙蝠', '🦇', 'fire', 9, { hp: 220, atk: 42, def: 16, spd: 18 }, {}, [atk(1, 3), { kind: 'charge', power: 2, weight: 1 }], [{ item: 'equip:bat_cloak', rate: 0.05 }], 72, 22),
    M('river_otter', '溪水獭', '🦦', 'water', 9, { hp: 280, atk: 38, def: 20, spd: 14 }, {}, [atk(1, 3), { kind: 'heal', power: 0.2, weight: 1 }], [{ item: 'ether', rate: 0.3 }], 76, 22),
    M('stone_turtle', '石壳龟', '🐢', 'earth', 10, { hp: 420, atk: 34, def: 40, spd: 6 }, { res_earth: 0.3 }, [atk(1, 2), { kind: 'defend', power: 0, weight: 2, value: 1.2 }], [{ item: 'forge_stone', rate: 0.6 }, { item: 'equip:shell_boots', rate: 0.05 }], 95, 30),
    M('storm_owl', '雷羽枭', '🦉', 'thunder', 11, { hp: 320, atk: 48, def: 22, spd: 16 }, {}, [atk(1, 2), { kind: 'charge', power: 2.2, weight: 2 }], [{ item: 'reroll_stone', rate: 0.2 }, { item: 'equip:owl_staff', rate: 0.04 }], 110, 34),
    M('shadow_cub', '影子熊', '🐻', 'dark', 12, { hp: 360, atk: 46, def: 26, spd: 12 }, {}, [atk(1, 3), { kind: 'charge', power: 2, weight: 1 }], [{ item: 'equip:moss_hood', rate: 0.05 }], 115, 36),
    M('echo_treant', '回声树精', '🌳', 'earth', 14, { hp: 3200, atk: 64, def: 36, spd: 9 }, { res_earth: 0.4, res_water: 0.2 }, [
      atk(1, 3), { kind: 'defend', power: 0, weight: 1, value: 1.5 }, { kind: 'charge', power: 2.2, weight: 1 },
      { kind: 'howl', power: 2.6, weight: 2, phase: 2 }, { kind: 'summon', power: 0, weight: 1, phase: 2, summon: 'mist_shroom' }, { kind: 'heal', power: 0.08, weight: 1, phase: 2 },
    ], [{ item: 'gem_2', rate: 1, min: 1, max: 1 }, { item: 'equip:owl_staff', rate: 0.3 }], 900, 400, { boss: true, phase2At: 0.5, desc: '怕风（风克土）。二阶段会召唤雾蘑菇、回血、蓄力重击' }),
  ],
  battles: [
    { id: 'm_b1', name: '雾里的蘑菇', waves: [['mist_shroom', 'mist_shroom']], recLevel: 8, recRank: 'r0', tutorial: '', firstReward: { exp: 300, gold: 150 }, reward: { exp: 40, gold: 15 }, repeatable: 1, field: 0 },
    { id: 'm_b2', name: '石壳龟挡路', waves: [['stone_turtle']], recLevel: 10, recRank: 'r0', tutorial: '', firstReward: { exp: 450, gold: 200, items: { reroll_stone: 2 } }, reward: { exp: 50, gold: 20 }, repeatable: 1, field: 0 },
    { id: 'm_b3', name: '影子熊', waves: [['shadow_cub', 'ember_bat']], recLevel: 11, recRank: 'r0', tutorial: '', firstReward: { exp: 600, gold: 260 }, reward: { exp: 60, gold: 24 }, repeatable: 1, field: 0 },
    { id: 'm_boss', name: 'Boss：回声树精', waves: [['echo_treant']], recLevel: 13, recRank: 'r0', tutorial: '', firstReward: { exp: 1500, gold: 800, equip: ['owl_staff'] }, reward: { exp: 300, gold: 120 }, repeatable: 1, field: 0 },
    { id: 'mf_path', name: '雾中小径', waves: [['mist_shroom', 'river_otter']], recLevel: 8, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 20, gold: 8 }, repeatable: 1, field: 1 },
    { id: 'mf_cave', name: '蝙蝠洞', waves: [['ember_bat', 'ember_bat']], recLevel: 9, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 24, gold: 9 }, repeatable: 1, field: 1 },
    { id: 'mf_creek', name: '石头溪', waves: [['stone_turtle', 'river_otter']], recLevel: 10, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 30, gold: 12 }, repeatable: 1, field: 1 },
    { id: 'mf_peak', name: '雷羽崖', waves: [['storm_owl'], ['shadow_cub']], recLevel: 12, recRank: 'r0', tutorial: '', firstReward: {}, reward: { exp: 36, gold: 14 }, repeatable: 1, field: 1 },
  ],
  npcs: [
    { id: 'momo', name: '蘑蘑', emoji: '🍄', role: '伙伴 · 会说话的蘑菇', shop: '', knot: 'npc_momo', companion: 1 },
    { id: 'ranger', name: '护林员阿杉', emoji: '🧑‍🌾', role: '护林员', shop: ['potion_m', 'ether', 'reroll_stone', 'gem_2', 'gem_3'], knot: 'npc_ranger', companion: 0 },
    { id: 'tinker', name: '木匠爷爷', emoji: '👴', role: '木匠', shop: ['equip:moss_hood', 'equip:shell_boots', 'forge_stone'], knot: 'npc_tinker', companion: 0 },
  ],
  quests: [
    { id: 'q_momo_words', type: 'side', giver: 'momo', title: '找回声音', desc: '蘑蘑想听你打赢 5 场森林里的战斗。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: 400, points: 120 }, requires: 'chapter:1', bond: { momo: 30 } },
    { id: 'q_ranger_turtle', type: 'side', giver: 'ranger', title: '搬开石壳龟', desc: '打退 3 只石壳龟，让小路通畅。', goal: { kind: 'kill', target: 'stone_turtle', n: 3 }, reward: { exp: 500, gold: 300, items: { forge_stone: 5 } }, requires: 'chapter:2', bond: {} },
  ],
  commissions: [
    { id: 'c_shroom', target: 'mist_shroom', min: 3, max: 5, reward: { exp: 150, gold: 80 } },
    { id: 'c_bat', target: 'ember_bat', min: 3, max: 5, reward: { exp: 160, gold: 90 } },
    { id: 'c_turtle', target: 'stone_turtle', min: 2, max: 3, reward: { exp: 200, gold: 110, items: { forge_stone: 2 } } },
  ],
  equipment: [
    E('owl_staff', '雷羽法杖', '🪶', 'weapon', { atk: 22, dmg_thunder: 0.08 }, 900, 'misty_forest'), E('moss_hood', '苔藓兜帽', '🧢', 'head', { def: 8, hp: 80 }, 400, 'misty_forest'),
    E('bat_cloak', '蝙蝠斗篷', '🧥', 'body', { def: 12, hp: 120, res_fire: 0.05 }, 600, 'misty_forest'), E('shell_boots', '龟壳靴', '🥾', 'feet', { def: 6, spd: 2 }, 400, 'misty_forest'),
  ],
  items: [],
};

await book('assets/content-src/regions/xinxin_meadow/region.xlsx', regionSheets(meadow));
await book('assets/content-src/regions/misty_forest/region.xlsx', regionSheets(forest));
