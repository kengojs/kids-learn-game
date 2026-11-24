// Content pack 10 (story 009): 《木偶奇遇记》(科洛迪 1883，公有领域；文字为本项目自己改写，照原书写：大鲨鱼、蓝头发的仙女、
// 会说话的蟋蟀；不用任何电影或动画的名字和造型) → assets/content-src/regions/pinocchio/, plus its pieces in common.xlsx (story
// pet 会说话的蟋蟀 `talking_cricket`, skill 良心提醒 `conscience_chirp` — clears bad states and raises attack for the whole team,
// GDD §10.15 — set 小学生套, every monster as a pet line with an egg). Numbers come from book-kit.mjs (3 levels a book: 25–27).
// Safe to run twice.  usage: node tools/content/seed-pinocchio.mjs   (then npm run content)
import { M, A, S, DR, SW, D, COMMON_DROPS as common, battle, bossBattle, field, questReward, commissionReward, gear, piece, writeBook } from './book-kit.mjs';

const ID = 'pinocchio', BOOK = '木偶奇遇记';

const meta = {
  id: ID, name: BOOK, emoji: '🪵', order: 9,
  desc: '故事书《木偶奇遇记》褪色了：老木匠刻出了一个会说话、会跑的木偶，可他一说谎鼻子就变长。陪他上学、躲开狐狸和猫的骗局，再去大鲨鱼的肚子里找爸爸吧！（中英双语）',
  recLevel: [25, 27], unlockAfter: 'houyi_suns', themeTags: 'story|honesty|school|sea',
  bg: ['0xf2e0c2', '0xe4cfa8'], finalBattle: 'n_boss', storyPet: 'talking_cricket',
  'voice.narrator': 'af_heart', 'voice.pinocchio': 'af_bella', 'voice.real_boy': 'af_bella', 'voice.geppetto': 'bm_george',
  'voice.cricket_friend': 'af_sky', 'voice.blue_fairy': 'af_nicole', 'voice.liar_fox': 'am_michael', 'voice.liar_cat': 'bf_emma',
  'voice.fairy_snail': 'af_sarah', 'voice.toy_maker': 'am_adam', 'voice.shark_boss': 'am_michael',
};

const chapters = [
  { knot: 'p1', title: '会说话的木头', recLevel: 25 },
  { knot: 'p2', title: '会说话的蟋蟀', recLevel: 25 },
  { knot: 'p3', title: '课本和木偶戏', recLevel: 25 },
  { knot: 'p4', title: '狐狸和猫', recLevel: 26 },
  { knot: 'p5', title: '变长的鼻子', recLevel: 26 },
  { knot: 'p6', title: '蓝头发的仙女', recLevel: 26 },
  { knot: 'p7', title: '玩具国', recLevel: 26 },
  { knot: 'p8', title: '出海找爸爸', recLevel: 27 },
  { knot: 'p9', title: '大鲨鱼的肚子里', recLevel: 27 },
  { knot: 'p10', title: '真正的孩子', recLevel: 27 },
];

// every move is an attack or a skill attack (GDD §5.8): no defending, healing or waiting
const monsters = [
  M('wood_termite', '木蛀虫', '🐛', 'earth', 25, { spd: 15 }, { res_earth: 0.3 }, [A(1, 2), S('岩石冲撞', 1.2, 2, { pierce: 0.3 })], [D('forge_stone', 0.3), D('equip:school_cap', 0.04), ...common]),
  M('ink_blot', '墨水精', '🖋️', 'dark', 25, { hp: 0.9, spd: 19 }, { res_dark: 0.3 }, [A(1, 3), S('墨汁削弱击', 0.6, 1, { weaken: 0.2 })], [D('ether', 0.3), D('equip:pencil_wand', 0.04), ...common]),
  M('coin_magpie', '金币喜鹊', '🐦', 'wind', 25, { atk: 1.05, spd: 21 }, { res_wind: 0.3 }, [A(1, 3), DR(0.9, 1)], [D('ether', 0.3), D('equip:paper_coat', 0.04), ...common]),
  M('wind_mouse', '发条老鼠', '🐭', 'thunder', 26, { spd: 20 }, { res_thunder: 0.3 }, [A(1, 2), S('雷电冲撞', 1.2, 2, { pierce: 0.3 })], [D('reroll_stone', 0.2), D('equip:wooden_shoes', 0.04), ...common]),
  M('candy_imp', '糖果捣蛋鬼', '🍬', 'light', 26, { hp: 0.9, spd: 18 }, { res_light: 0.3 }, [A(1, 3), S('甜甜削弱击', 0.6, 1, { weaken: 0.2 }), DR(1, 1)], [D('reroll_stone', 0.2), D('equip:chestnut_bow', 0.04), ...common]),
  M('sea_crab', '大钳子螃蟹', '🦀', 'water', 26, { def: 1.2, spd: 12 }, { res_water: 0.3 }, [A(1, 2), S('蓄力猛击', 2.2, 2)], [D('forge_stone', 0.4), D('equip:mallet_hammer', 0.04), ...common]),
  M('jelly_glow', '电光水母', '🪼', 'thunder', 27, { spd: 17 }, { res_thunder: 0.3, res_water: 0.2 }, [A(1, 3), S('电光削弱击', 0.7, 1, { weaken: 0.25 }), DR(0.9, 1)], [D('ether', 0.3), D('equip:carving_knife', 0.04), ...common]),
  M('show_marionette', '木偶戏大偶', '🎭', 'dark', 25, { atk: 1.05, def: 1.1, spd: 16 }, { res_dark: 0.3 },
    [A(1, 3), S('蓄力猛击', 2.3, 2), S('暗影冲撞', 1.2, 1, { pierce: 0.3 })],
    [D('forge_stone', 1, 2, 2), D('equip:cricket_sword', 0.08), ...common], '木偶戏台上最大的提线木偶，线一拉就会扑过来。怕光（光克暗）', 'elite'),
  M('candy_coach', '糖果马车', '🛒', 'fire', 26, { atk: 1.05, def: 1.1, spd: 14 }, { res_fire: 0.3 },
    [A(1, 2), S('蓄力猛击', 2.2, 1), S('火焰冲撞', 1.2, 1, { pierce: 0.3 }), SW(0.7, 1)],
    [D('reroll_stone', 0.5), D('equip:mallet_hammer', 0.08), ...common], '把孩子们拉到玩具国的糖果马车，车轮一转就冒热糖浆。怕水（水克火）。它会横扫一排', 'elite'),
  M('great_shark', '大鲨鱼', '🦈', 'water', 27, { hp: 1.05, atk: 1.02, def: 1.1, spd: 15 }, { res_water: 0.4, res_fire: 0.2 },
    [A(1, 3), S('巨浪冲撞', 1.2, 2, { pierce: 0.3 }), S('蓄力猛击', 2.2, 1), SW(0.75, 1), SW(0.6, 1, { summon: 'jelly_glow' }),
      A(1.1, 2, 2), SW(0.9, 2, { phase: 2 }), DR(1.2, 2, 2), S('蓄力猛击', 2.6, 2, { phase: 2 }), SW(0.6, 2, { summon: 'jelly_glow', phase: 2 })],
    [D('forge_stone', 1, 3, 3), D('equip:cricket_sword', 0.3), D('equip:truth_badge', 0.06), D('evo_stone', 0.2, 1, 1), D('forget_glass', 0.2, 1, 1)],
    '怕雷（雷克水）。它一张开大嘴就是蓄力：先举护盾；二阶段会叫来电光水母', 'boss'),
];

const battles = [
  battle('n_b1', '木匠铺的木蛀虫', [['wood_termite', 'wood_termite']], 25, { items: { potion_l: 2 } }),
  battle('n_b2', '上学路上的墨水精', [['ink_blot', 'wood_termite']], 25, { items: { reroll_stone: 2 } }),
  battle('n_b3', '木偶戏大偶', [['show_marionette']], 25, { items: { forge_stone: 3 }, equip: ['cricket_sword'] }),
  battle('n_b4', '奇迹田的喜鹊', [['coin_magpie', 'ink_blot']], 26, { items: { ether_l: 1 } }),
  battle('n_b5', '林子里的发条老鼠', [['wind_mouse', 'coin_magpie']], 26, { items: { reroll_stone: 3 } }),
  battle('n_b6', '仙女家门口的糖果', [['candy_imp', 'wind_mouse']], 26, { items: { potion_l: 3 } }),
  battle('n_b7', '糖果马车', [['candy_coach', 'candy_imp']], 26, { items: { forge_stone: 3 } }),
  battle('n_b8', '海边的螃蟹和水母', [['sea_crab', 'jelly_glow']], 27, { items: { potion_l: 3 } }),
  bossBattle('n_boss', 'Boss：大鲨鱼', [['great_shark']], 27, { equip: ['cricket_sword'], items: { evo_stone: 1, forget_glass: 1 } }),
  field('pf_town', '小镇的街上', [['wood_termite', 'ink_blot']], 25, 'p1'),
  field('pf_field', '奇迹田', [['coin_magpie', 'ink_blot']], 26, 'p4'),
  field('pf_toyland', '玩具国的路', [['candy_imp', 'wind_mouse'], ['coin_magpie']], 26, 'p7'),
  field('pf_beach', '海边', [['sea_crab', 'jelly_glow']], 27, 'p9'),
];

const npcs = [
  { id: 'pinocchio', name: '木偶皮诺乔', emoji: '🪵', role: '伙伴 · 会说话、会跑的木偶', shop: [], knot: 'npc_pinocchio', companion: 1 },
  { id: 'geppetto', name: '老木匠', emoji: '👴', role: '伙伴 · 刻出木偶的老木匠爸爸', shop: [], knot: 'npc_geppetto', companion: 1 },
  { id: 'fairy_snail', name: '仙女家的蜗牛', emoji: '🐌', role: '仙女家 · 卖药水（走得很慢）', shop: ['potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'revive_bell', 'rainbow_potion', 'life_gourd'], knot: 'npc_fairy_snail', companion: 0 },
  { id: 'toy_maker', name: '玩具匠', emoji: '🧑‍🔧', role: '玩具铺 · 做装备', shop: ['equip:chestnut_bow', 'equip:carving_knife', 'equip:mallet_hammer', 'equip:cricket_sword'], knot: 'npc_toy_maker', companion: 0 },
  { id: 'blue_fairy', name: '蓝头发的仙女', emoji: '🧚', role: '会魔法的仙女（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'liar_fox', name: '狐狸', emoji: '🦊', role: '爱骗人的狐狸（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'liar_cat', name: '猫', emoji: '🐈', role: '装瞎骗人的猫（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'cricket_friend', name: '会说话的蟋蟀', emoji: '🦗', role: '住在木匠铺里的蟋蟀（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'real_boy', name: '皮诺乔', emoji: '👦', role: '变成真正孩子的皮诺乔（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'shark_boss', name: '大鲨鱼', emoji: '🦈', role: '吞下一整条船的大鲨鱼（只在故事里）', shop: [], knot: '', companion: 0 },
];

const quests = [
  { id: 'q_pino_termites', type: 'side', giver: 'pinocchio', title: '咬我的木蛀虫', desc: '皮诺乔说：哎哟！木蛀虫想咬我的木头腿！打退 5 只木蛀虫吧。', goal: { kind: 'kill', target: 'wood_termite', n: 5 }, reward: questReward(25), requires: 'chapter:2', bond: { pinocchio: 30 } },
  { id: 'q_snail_field', type: 'side', giver: 'fairy_snail', title: '慢慢的蜗牛', desc: '仙女家的蜗牛说：我……走……得……太……慢……了。帮我在野外打赢 5 场战斗吧。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: Math.round(2.6 * 25 * 25 * 1.1), points: 200 }, requires: 'chapter:3', bond: {} },
  { id: 'q_geppetto_level', type: 'side', giver: 'geppetto', title: '去海上的勇气', desc: '老木匠说：等你到 26 级，就能跟皮诺乔一起出海了。', goal: { kind: 'level', target: '', n: 26 }, reward: questReward(26, 1.1, { items: { potion_l: 3 } }), requires: 'chapter:5', bond: { geppetto: 30 } },
  { id: 'q_toy_imps', type: 'side', giver: 'toy_maker', title: '偷糖的捣蛋鬼', desc: '玩具匠说：糖果捣蛋鬼把我的玩具都弄得黏糊糊的。打退 4 只吧。', goal: { kind: 'kill', target: 'candy_imp', n: 4 }, reward: questReward(26, 1.3, { items: { reroll_stone: 2 } }), requires: 'chapter:7', bond: {} },
  { id: 'q_pino_crabs', type: 'side', giver: 'pinocchio', title: '海边的大钳子', desc: '皮诺乔说：螃蟹夹住了渔夫的网！打退 4 只大钳子螃蟹吧。', goal: { kind: 'kill', target: 'sea_crab', n: 4 }, reward: questReward(27, 1.1, { items: { potion_l: 2 } }), requires: 'chapter:9', bond: { pinocchio: 30 } },
];

const commissions = [
  { id: 'c_termite', target: 'wood_termite', min: 3, max: 5, reward: commissionReward(25) },
  { id: 'c_ink', target: 'ink_blot', min: 2, max: 4, reward: commissionReward(25, 1.1) },
  { id: 'c_magpie', target: 'coin_magpie', min: 3, max: 5, reward: commissionReward(26) },
  { id: 'c_wind_mouse', target: 'wind_mouse', min: 2, max: 4, reward: commissionReward(26, 1.1, { items: { ether: 1 } }) },
  { id: 'c_jelly', target: 'jelly_glow', min: 2, max: 3, reward: commissionReward(27, 1.1, { items: { forge_stone: 1 } }) },
];

const P = (...a) => piece(ID, ...a);
const equipment = [
  P('school_cap', '小学生帽', '🧢', 'head', 25, gear('head', 25, ['def', 'hp'])),
  P('pencil_wand', '铅笔魔杖', '✏️', 'weapon:staff', 25, { ...gear('weapon:staff', 25, ['atk']), dmg_light: 0.06 }),
  P('paper_coat', '花纸外衣', '🧥', 'body', 25, { ...gear('body', 25, ['def', 'hp']), res_dark: 0.05 }),
  P('chestnut_bow', '栗木小弓', '🏹', 'weapon:bow', 25, { ...gear('weapon:bow', 25, ['atk']), splash_rate: 0.07 }),
  P('wooden_shoes', '木头鞋', '👞', 'feet', 26, gear('feet', 26, ['def', 'spd'])),
  P('carving_knife', '木匠刻刀', '🔪', 'weapon:blade', 26, { ...gear('weapon:blade', 26, ['atk', 'spd']), combo_rate: 0.07 }, { spread: 0.1 }),
  P('mallet_hammer', '木工大锤', '🔨', 'weapon:hammer', 26, { ...gear('weapon:hammer', 26, ['atk']), pierce_rate: 0.06 }, { spread: 0.25 }),
  P('cricket_sword', '蟋蟀之剑', '🗡️', 'weapon:sword', 26, { ...gear('weapon:sword', 26, ['atk']), crit_rate: 0.05 }),
  P('truth_badge', '说真话的徽章', '🎖️', 'acc', 27, { hp: 210, spd: 2 }, { quality: 'orange', special: { res_all: 0.06, dmg_thunder: 0.1 },
    lore: '仙女别在诚实孩子胸前的小徽章。戴上它，什么属性的攻击都会挡掉一点' }),
];

await writeBook({
  id: ID, title: BOOK, order: 9, meta, chapters, monsters, battles, npcs, quests, commissions, equipment,
  skill: {
    id: 'conscience_chirp', name: '良心提醒', emoji: '🦗', element: 'wind', target: 'all', power: 0, mpCost: 20, cooldown: 0,
    effects: [{ kind: 'cleanse', value: 1 }, { kind: 'atkUp', value: 0.2, turns: 2 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'heal',
    desc: '童话伙伴技能：蟋蟀「唧唧」一叫，全队清醒过来：解除眩晕、点燃和攻击降低，再让每个人攻击提高 20%，两回合',
  },
  pet: {
    id: 'talking_cricket', name: '会说话的蟋蟀', emoji: '🦗', element: 'wind',
    stats: { hp: 110, atk: 12, def: 8, spd: 14 }, growth: { hp: 26, atk: 3.1, def: 2.2, spd: 0.8 },
    passive: { res_dark: 0.15, spd: 2 }, skill: 'conscience_chirp', require: null, art: '',
    desc: '童话伙伴：讲完《木偶奇遇记》的故事后，会说话的蟋蟀要跟你去冒险。你一犯糊涂，他就唧唧地提醒你',
  },
  set: {
    id: 'school_set', name: '小学生套', emoji: '🎒', pieces: ['school_cap', 'paper_coat', 'wooden_shoes', 'pencil_wand'],
    bonus: { 2: { def: 4 }, 3: { hp: 200 }, 4: { atk: 7, res_dark: 0.1 } }, desc: '穿上它，好好上学，一句谎话也不说',
  },
  evoNames: {
    wood_termite: ['橡木甲虫', '古树守卫虫'], ink_blot: ['彩墨精', '书香墨灵'], coin_magpie: ['银羽喜鹊', '报喜金鹊'],
    wind_mouse: ['齿轮鼠', '雷电机械鼠'], candy_imp: ['棒棒糖精', '彩虹糖仙'], sea_crab: ['铁钳蟹', '珊瑚蟹王'],
    jelly_glow: ['星光水母', '深海灯母'], show_marionette: ['戏台英雄偶', '舞台之王'], candy_coach: ['巧克力马车', '甜梦大篷车'],
    great_shark: ['蓝鳍鲨', '深海鲨王'], talking_cricket: ['智慧蟋蟀', '星夜歌唱家'],
  },
});
