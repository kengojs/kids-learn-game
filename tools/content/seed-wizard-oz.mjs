// Content pack 11 (story 010): 《绿野仙踪》(L. Frank Baum 1900《The Wonderful Wizard of Oz》，公有领域；文字为本项目自己改写，
// 照原书写：银鞋子（不是电影里的红鞋）、卡利达兽、飞猴、金帽子、一桶水让西方女巫缩小；不用 1939 年电影或任何动画的台词和造型)
// → assets/content-src/regions/wizard_oz/, plus its pieces in common.xlsx (story pet 胆小狮 `cowardly_lion`, skill 勇气之吼
// `courage_roar` — raises the whole team's attack, GDD §10.16 — set 翡翠城套, every monster as a pet line with an egg).
// Numbers come from book-kit.mjs (3 levels a book: 28–30). Safe to run twice.
// usage: node tools/content/seed-wizard-oz.mjs   (then npm run content)
import { M, A, S, DR, SW, D, COMMON_DROPS as common, battle, bossBattle, field, questReward, commissionReward, gear, piece, writeBook } from './book-kit.mjs';

const ID = 'wizard_oz', BOOK = '绿野仙踪';

const meta = {
  id: ID, name: BOOK, emoji: '🌪️', order: 10,
  desc: '故事书《绿野仙踪》褪色了：一阵龙卷风把小女孩多萝西和她的小狗托托吹到了奇怪的国度。穿上银鞋子，和稻草人、铁皮人、胆小狮一起走黄砖路，去翡翠城找奥兹吧！（中英双语）',
  recLevel: [28, 30], unlockAfter: 'pinocchio', themeTags: 'story|colors|body|courage|home',
  bg: ['0xdff0d0', '0xc8e2b4'], finalBattle: 'oz_boss', storyPet: 'cowardly_lion',
  'voice.narrator': 'af_heart', 'voice.dorothy': 'af_bella', 'voice.straw_man': 'am_adam', 'voice.tin_man': 'bm_george',
  'voice.lion_friend': 'am_michael', 'voice.north_witch': 'af_nicole', 'voice.oz_wizard': 'bm_george', 'voice.munchkin_cook': 'af_sarah',
  'voice.gate_guard': 'am_adam', 'voice.witch_boss': 'bf_emma', 'voice.toto': 'af_sky', 'voice.south_witch': 'af_nicole',
};

const chapters = [
  { knot: 'z1', title: '龙卷风', recLevel: 28 },
  { knot: 'z2', title: '银鞋子', recLevel: 28 },
  { knot: 'z3', title: '稻草人', recLevel: 28 },
  { knot: 'z4', title: '铁皮人', recLevel: 28 },
  { knot: 'z5', title: '胆小的狮子', recLevel: 29 },
  { knot: 'z6', title: '罂粟花田', recLevel: 29 },
  { knot: 'z7', title: '翡翠城', recLevel: 29 },
  { knot: 'z8', title: '奥兹的要求', recLevel: 29 },
  { knot: 'z9', title: '飞猴', recLevel: 30 },
  { knot: 'z10', title: '西方的女巫', recLevel: 30 },
  { knot: 'z11', title: '奥兹的秘密', recLevel: 30 },
  { knot: 'z12', title: '回家', recLevel: 30 },
];

// every move is an attack or a skill attack (GDD §5.8): no defending, healing or waiting
const monsters = [
  M('tornado_imp', '旋风小妖', '🌪️', 'wind', 28, { spd: 21 }, { res_wind: 0.3 }, [A(1, 3), S('旋风冲撞', 1.2, 2, { pierce: 0.3 })], [D('ether', 0.3), D('equip:munchkin_hat', 0.04), ...common]),
  M('field_crow', '麦田乌鸦', '🐦', 'dark', 28, { atk: 1.05, spd: 20 }, { res_dark: 0.3 }, [A(1, 3), DR(0.9, 1)], [D('forge_stone', 0.3), D('equip:straw_staff', 0.04), ...common]),
  M('poppy_sprite', '罂粟花精', '🌺', 'light', 28, { hp: 0.9, spd: 18 }, { res_light: 0.3 }, [A(1, 3), S('花香眩晕击', 0.6, 1, { stun: 0.5 })], [D('reroll_stone', 0.2), D('equip:gingham_dress', 0.04), ...common]),
  M('grey_wolf', '灰狼', '🐺', 'earth', 29, { atk: 1.05, spd: 19 }, { res_earth: 0.3 }, [A(1, 3), S('蓄力猛击', 2.2, 2)], [D('forge_stone', 0.4), D('equip:tin_axe', 0.04), ...common]),
  M('black_bee', '黑蜂', '🐝', 'thunder', 29, { hp: 0.85, spd: 22 }, { res_thunder: 0.3 }, [A(1, 3), S('毒针削弱击', 0.6, 1, { weaken: 0.2 })], [D('ether', 0.3), D('equip:silver_shoes', 0.04), ...common]),
  M('river_sprite', '急流水精', '🌊', 'water', 29, { def: 1.1, spd: 15 }, { res_water: 0.3 }, [A(1, 2), S('巨浪冲撞', 1.2, 2, { pierce: 0.3 })], [D('reroll_stone', 0.2), D('equip:oil_hammer', 0.04), ...common]),
  M('fighting_tree', '打人的树', '🌳', 'earth', 30, { def: 1.2, spd: 12 }, { res_earth: 0.3, res_water: 0.2 }, [A(1, 2), S('树枝削弱击', 0.7, 1, { weaken: 0.25 }), SW(0.7, 1)], [D('forge_stone', 0.4), D('equip:emerald_wand', 0.04), ...common]),
  M('kalidah', '卡利达兽', '🐻', 'earth', 28, { atk: 1.05, def: 1.1, spd: 16 }, { res_earth: 0.3 },
    [A(1, 3), S('蓄力猛击', 2.3, 2), S('岩石冲撞', 1.2, 1, { pierce: 0.3 })],
    [D('forge_stone', 1, 2, 2), D('equip:lion_sword', 0.08), ...common], '熊的身子、老虎的头，守在深沟边上的怪兽。怕风（风克土）', 'elite'),
  M('winged_monkey', '飞猴', '🐒', 'wind', 29, { atk: 1.05, def: 1.05, spd: 20 }, { res_wind: 0.3 },
    [A(1, 2), S('俯冲猛击', 2.2, 1), S('旋风冲撞', 1.2, 1, { pierce: 0.3 }), SW(0.7, 1)],
    [D('reroll_stone', 0.5), D('equip:oil_hammer', 0.08), ...common], '戴金帽子的人一声令下就会飞来的猴群首领。怕火（火克风）。它会横扫一排', 'elite'),
  M('west_witch', '西方的女巫', '🧙', 'fire', 30, { hp: 1.05, atk: 1.02, def: 1.1, spd: 15 }, { res_fire: 0.4, res_dark: 0.2 },
    [A(1, 3), S('火焰冲撞', 1.2, 2, { pierce: 0.3 }), S('蓄力猛击', 2.2, 1), SW(0.75, 1), SW(0.6, 1, { summon: 'black_bee' }),
      A(1.1, 2, 2), SW(0.9, 2, { phase: 2 }), DR(1.2, 2, 2), S('蓄力猛击', 2.6, 2, { phase: 2 }), SW(0.6, 2, { summon: 'black_bee', phase: 2 })],
    [D('forge_stone', 1, 3, 3), D('equip:lion_sword', 0.3), D('equip:golden_cap', 0.06), D('evo_stone', 0.2, 1, 1), D('forget_glass', 0.2, 1, 1)],
    '怕水（水克火）。她举起手杖就是蓄力：先举护盾；二阶段会叫来黑蜂', 'boss'),
];

const battles = [
  battle('oz_b1', '龙卷风里的小妖', [['tornado_imp', 'tornado_imp']], 28, { items: { potion_l: 2 } }),
  battle('oz_b2', '芒奇金的旋风', [['tornado_imp', 'field_crow']], 28, { items: { reroll_stone: 2 } }),
  battle('oz_b3', '麦田里的乌鸦', [['field_crow', 'field_crow']], 28, { items: { ether_l: 1 } }),
  battle('oz_b4', '林子里的急流水精', [['river_sprite', 'tornado_imp']], 28, { items: { potion_l: 2 } }),
  battle('oz_b5', '深沟边的卡利达兽', [['kalidah']], 28, { items: { forge_stone: 3 }, equip: ['lion_sword'] }),
  battle('oz_b6', '罂粟花田', [['poppy_sprite', 'poppy_sprite']], 29, { items: { potion_l: 3 } }),
  battle('oz_b7', '翡翠城外的灰狼', [['grey_wolf', 'poppy_sprite']], 29, { items: { reroll_stone: 3 } }),
  battle('oz_b8', '西边路上的狼和蜂', [['grey_wolf', 'black_bee']], 29, { items: { potion_l: 3 } }),
  battle('oz_b9', '飞猴', [['winged_monkey', 'black_bee']], 29, { items: { forge_stone: 3 } }),
  battle('oz_b10', '南方路上的打人树', [['fighting_tree', 'river_sprite']], 30, { items: { potion_l: 3 } }),
  bossBattle('oz_boss', 'Boss：西方的女巫', [['west_witch']], 30, { equip: ['lion_sword'], items: { evo_stone: 1, forget_glass: 1 } }),
  field('ozf_munchkin', '芒奇金的田野', [['tornado_imp', 'field_crow']], 28, 'z1'), // z1, not z2: chapter 1's battle needs a field to train on (GDD §3.5)
  field('ozf_road', '黄砖路', [['field_crow', 'poppy_sprite'], ['tornado_imp']], 29, 'z5'),
  field('ozf_west', '西方的荒原', [['grey_wolf', 'black_bee']], 29, 'z8'),
  field('ozf_south', '去南方的路', [['fighting_tree', 'river_sprite']], 30, 'z11'),
];

const npcs = [
  { id: 'dorothy', name: '多萝西', emoji: '👧', role: '伙伴 · 被龙卷风吹来的堪萨斯小女孩', shop: [], knot: 'npc_dorothy', companion: 1 },
  { id: 'straw_man', name: '稻草人', emoji: '🌾', role: '伙伴 · 想要一个脑子的稻草人', shop: [], knot: 'npc_straw_man', companion: 1 },
  { id: 'tin_man', name: '铁皮人', emoji: '🤖', role: '伙伴 · 想要一颗心的铁皮樵夫', shop: [], knot: 'npc_tin_man', companion: 1 },
  { id: 'munchkin_cook', name: '芒奇金大婶', emoji: '👒', role: '芒奇金村 · 卖药水', shop: ['potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'revive_bell', 'rainbow_potion', 'life_gourd'], knot: 'npc_munchkin_cook', companion: 0 },
  { id: 'gate_guard', name: '翡翠城守门人', emoji: '💂', role: '翡翠城 · 做装备（发绿眼镜）', shop: ['equip:straw_staff', 'equip:tin_axe', 'equip:oil_hammer', 'equip:lion_sword'], knot: 'npc_gate_guard', companion: 0 },
  { id: 'toto', name: '小狗托托', emoji: '🐶', role: '多萝西的小黑狗（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'north_witch', name: '北方的好女巫', emoji: '👵', role: '亲切的北方女巫（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'oz_wizard', name: '奥兹', emoji: '🎩', role: '翡翠城的大魔法师（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'lion_friend', name: '胆小狮', emoji: '🦁', role: '想要勇气的狮子（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'south_witch', name: '南方的好女巫', emoji: '👸', role: '最美丽的南方女巫（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'witch_boss', name: '西方的女巫', emoji: '🧙', role: '只有一只眼睛的坏女巫（只在故事里）', shop: [], knot: '', companion: 0 },
];

const quests = [
  { id: 'q_dorothy_imps', type: 'side', giver: 'dorothy', title: '还在转的小旋风', desc: '多萝西说：龙卷风留下的小妖还在转来转去！打退 5 只旋风小妖吧。', goal: { kind: 'kill', target: 'tornado_imp', n: 5 }, reward: questReward(28), requires: 'chapter:2', bond: { dorothy: 30 } },
  { id: 'q_straw_crows', type: 'side', giver: 'straw_man', title: '不怕乌鸦', desc: '稻草人说：乌鸦一点也不怕我！帮我打退 5 只麦田乌鸦吧。', goal: { kind: 'kill', target: 'field_crow', n: 5 }, reward: questReward(28, 1.1, { items: { ether: 2 } }), requires: 'chapter:3', bond: { straw_man: 30 } },
  { id: 'q_cook_field', type: 'side', giver: 'munchkin_cook', title: '黄砖路上的护送', desc: '芒奇金大婶说：去翡翠城的路可不太平。帮我在野外打赢 5 场战斗吧。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: Math.round(2.6 * 28 * 28 * 1.1), points: 220 }, requires: 'chapter:4', bond: {} },
  { id: 'q_tin_level', type: 'side', giver: 'tin_man', title: '向西走的力气', desc: '铁皮人说：等你到 29 级，我们就一起向西走。', goal: { kind: 'level', target: '', n: 29 }, reward: questReward(29, 1.1, { items: { potion_l: 3 } }), requires: 'chapter:6', bond: { tin_man: 30 } },
  { id: 'q_dorothy_trees', type: 'side', giver: 'dorothy', title: '让路的大树', desc: '多萝西说：打人的树挡着去南方的路！打退 4 棵吧。', goal: { kind: 'kill', target: 'fighting_tree', n: 4 }, reward: questReward(30, 1.2, { items: { reroll_stone: 2 } }), requires: 'chapter:11', bond: { dorothy: 30 } },
];

const commissions = [
  { id: 'c_tornado_imp', target: 'tornado_imp', min: 3, max: 5, reward: commissionReward(28) },
  { id: 'c_field_crow', target: 'field_crow', min: 3, max: 5, reward: commissionReward(28, 1.1) },
  { id: 'c_poppy', target: 'poppy_sprite', min: 2, max: 4, reward: commissionReward(29) },
  { id: 'c_grey_wolf', target: 'grey_wolf', min: 2, max: 4, reward: commissionReward(29, 1.1, { items: { ether: 1 } }) },
  { id: 'c_black_bee', target: 'black_bee', min: 2, max: 3, reward: commissionReward(30, 1.1, { items: { forge_stone: 1 } }) },
];

const P = (...a) => piece(ID, ...a);
const equipment = [
  P('munchkin_hat', '芒奇金尖帽', '🎩', 'head', 28, gear('head', 28, ['def', 'hp'])),
  P('emerald_wand', '翡翠魔杖', '🪄', 'weapon:staff', 28, { ...gear('weapon:staff', 28, ['atk']), dmg_light: 0.06 }),
  P('gingham_dress', '蓝格子裙', '👗', 'body', 28, { ...gear('body', 28, ['def', 'hp']), res_dark: 0.05 }),
  P('straw_staff', '稻草人的木杖', '🌾', 'weapon:staff', 28, { ...gear('weapon:staff', 28, ['atk']), splash_rate: 0.07 }),
  P('silver_shoes', '银鞋子', '👠', 'feet', 29, gear('feet', 29, ['def', 'spd'])),
  P('tin_axe', '铁皮人的斧头', '🪓', 'weapon:blade', 29, { ...gear('weapon:blade', 29, ['atk', 'spd']), combo_rate: 0.07 }, { spread: 0.1 }),
  P('oil_hammer', '油罐大锤', '🔨', 'weapon:hammer', 29, { ...gear('weapon:hammer', 29, ['atk']), pierce_rate: 0.06 }, { spread: 0.25 }),
  P('lion_sword', '勇气之剑', '🗡️', 'weapon:sword', 29, { ...gear('weapon:sword', 29, ['atk']), crit_rate: 0.05 }),
  P('golden_cap', '金帽子', '👑', 'acc', 30, { hp: 230, spd: 2 }, { quality: 'orange', special: { res_all: 0.06, dmg_water: 0.1 },
    lore: '能叫来飞猴的金帽子。现在飞猴自由了，它只剩下一点保护戴帽人的魔法' }),
];

await writeBook({
  id: ID, title: BOOK, order: 10, meta, chapters, monsters, battles, npcs, quests, commissions, equipment,
  skill: {
    id: 'courage_roar', name: '勇气之吼', emoji: '🦁', element: 'earth', target: 'all', power: 0, mpCost: 20, cooldown: 0,
    effects: [{ kind: 'atkUp', value: 0.25, turns: 3 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'heal',
    desc: '童话伙伴技能：胆小狮鼓起勇气「嗷呜」一吼，全队胆子都大了：每个人攻击提高 25%，三回合',
  },
  pet: {
    id: 'cowardly_lion', name: '胆小狮', emoji: '🦁', element: 'earth',
    stats: { hp: 130, atk: 14, def: 9, spd: 11 }, growth: { hp: 30, atk: 3.4, def: 2.4, spd: 0.6 },
    passive: { res_earth: 0.15, atk: 2 }, skill: 'courage_roar', require: null, art: '',
    desc: '童话伙伴：讲完《绿野仙踪》的故事后，胆小狮要跟你去冒险。他其实一直很勇敢，只是自己不知道',
  },
  set: {
    id: 'emerald_set', name: '翡翠城套', emoji: '💚', pieces: ['munchkin_hat', 'gingham_dress', 'silver_shoes', 'emerald_wand'],
    bonus: { 2: { def: 4 }, 3: { hp: 220 }, 4: { atk: 8, res_dark: 0.1 } }, desc: '穿上它，沿着黄砖路一直走，就能走到家',
  },
  evoNames: {
    tornado_imp: ['龙卷风精', '风暴之王'], field_crow: ['黑羽鸦', '夜空鸦王'], poppy_sprite: ['红花仙', '梦境花后'],
    grey_wolf: ['银鬃狼', '荒原狼王'], black_bee: ['铁甲蜂', '雷霆蜂后'], river_sprite: ['大河精', '激流之灵'],
    fighting_tree: ['老橡树', '森林守护者'], kalidah: ['虎头熊', '深谷霸王'], winged_monkey: ['金冠飞猴', '天空猴王'],
    west_witch: ['烈焰女巫', '荒原魔后'], cowardly_lion: ['勇敢的狮子', '森林之王'],
  },
});
