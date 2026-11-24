// Content pack 7 (story 006): 《阿里巴巴与四十大盗》(《一千零一夜》，公有领域；文字为本项目自己改写，不用任何电影或动画的造型)
// → assets/content-src/regions/ali_baba/, plus its pieces in common.xlsx (story pet 聪明的玛尔佳娜 `marjana`, skill 陶罐陷阱
// `jar_trap`, set 芝麻开门套, every monster as a pet line with an egg). The forty thieves are 胡狼大盗 here (animals, so every
// monster can be a pet, GDD §8); nobody dies: the greedy brother is only shut in the cave, and the thieves are sealed in their
// jars, not hurt. Numbers come from book-kit.mjs (3 levels a book: 16–18, GDD §10.9). Safe to run twice.
// usage: node tools/content/seed-ali-baba.mjs   (then npm run content)
import { M, A, S, DR, SW, D, COMMON_DROPS as common, battle, bossBattle, field, questReward, commissionReward, gear, piece, writeBook } from './book-kit.mjs';

const ID = 'ali_baba', BOOK = '阿里巴巴与四十大盗';

const meta = {
  id: ID, name: BOOK, emoji: '🏺', order: 6,
  desc: '故事书《阿里巴巴与四十大盗》褪色了：砍柴的阿里巴巴撞见一伙胡狼大盗，听到了打开宝藏山洞的咒语。可是贪心的哥哥被关在了山洞里，大盗们也找上门来……帮聪明的玛尔佳娜数清四十个大罐子吧！（中英双语）',
  recLevel: [16, 18], unlockAfter: 'bremen_band', themeTags: 'story|numbers|treasure',
  bg: ['0xffe2b0', '0xf2d49c'], finalBattle: 'a_boss', storyPet: 'marjana',
  'voice.narrator': 'af_heart', 'voice.ali': 'am_adam', 'voice.marjana': 'af_nicole', 'voice.kasim': 'am_michael',
  'voice.jackal_boss': 'am_michael', 'voice.oil_merchant': 'am_michael', 'voice.spice_granny': 'af_sarah', 'voice.coppersmith': 'bm_george',
};

const chapters = [
  { knot: 'a1', title: '砍柴撞见大盗', recLevel: 16 },
  { knot: 'a2', title: '芝麻开门', recLevel: 16 },
  { knot: 'a3', title: '贪心的哥哥', recLevel: 16 },
  { knot: 'a4', title: '救出哥哥', recLevel: 17 },
  { knot: 'a5', title: '门上的记号', recLevel: 17 },
  { knot: 'a6', title: '卖油的商人', recLevel: 17 },
  { knot: 'a7', title: '数一数大罐子', recLevel: 17 },
  { knot: 'a8', title: '宴会上的舞', recLevel: 18 },
  { knot: 'a9', title: '大盗首领', recLevel: 18 },
  { knot: 'a10', title: '故事讲完了', recLevel: 18 },
];

// every move is an attack or a skill attack (GDD §5.8): no defending, healing or waiting
const monsters = [
  M('sand_scorpion', '沙地蝎', '🦂', 'earth', 16, { def: 1.1, spd: 14 }, { res_earth: 0.3 }, [A(1, 2), S('岩石冲撞', 1.2, 2, { pierce: 0.3 })], [D('forge_stone', 0.3), D('equip:desert_hood', 0.04), ...common]),
  M('dust_devil', '沙尘旋风精', '🌪️', 'wind', 16, { hp: 0.9, spd: 20 }, { res_wind: 0.3 }, [A(1, 3), S('旋风削弱击', 0.6, 1, { weaken: 0.2 })], [D('ether', 0.3), D('equip:merchant_robe', 0.04), ...common]),
  M('date_monkey', '椰枣猴', '🐒', 'wind', 16, { atk: 1.05, spd: 21 }, {}, [A(1, 3), DR(0.9, 1)], [D('ether', 0.3), D('equip:chalk_staff', 0.04), ...common]),
  M('sun_lizard', '烈日蜥蜴', '🦎', 'fire', 17, { spd: 17 }, { res_fire: 0.3 }, [A(1, 2), S('蓄力猛击', 2.1, 1), DR(1, 1)], [D('forge_stone', 0.3), D('equip:sand_sandals', 0.04), ...common]),
  M('gem_beetle', '宝石甲虫', '🪲', 'light', 17, { def: 1.2, spd: 12 }, { res_light: 0.3 }, [A(1, 2), S('圣光冲撞', 1.2, 2, { pierce: 0.3 })], [D('reroll_stone', 0.2), D('equip:palm_bow', 0.04), ...common]),
  M('angry_camel', '暴躁骆驼', '🐫', 'earth', 17, { hp: 1.1, atk: 1.05, spd: 11 }, { res_earth: 0.3 }, [A(1, 2), S('蓄力猛击', 2.2, 2)], [D('forge_stone', 0.4), D('equip:jar_hammer', 0.04), ...common]),
  M('jackal_thief', '胡狼大盗', '🐺', 'dark', 18, { spd: 20 }, {}, [A(1, 3), S('暗影削弱击', 0.7, 1, { weaken: 0.25 }), DR(0.9, 1)], [D('reroll_stone', 0.2), D('equip:curved_dagger', 0.04), ...common]),
  M('cave_golem', '山洞石门怪', '🗿', 'earth', 18, { atk: 1.05, def: 1.15, spd: 10 }, { res_earth: 0.3 },
    [A(1, 3), S('蓄力猛击', 2.4, 2), S('岩石冲撞', 1.2, 1, { pierce: 0.3 })],
    [D('forge_stone', 1, 2, 2), D('equip:scimitar', 0.08), ...common], '守着宝藏山洞的石头大门，只听「芝麻开门」。怕风（风克土）', 'elite'),
  M('oil_jar', '大油罐怪', '🏺', 'fire', 18, { atk: 1.05, def: 1.1, spd: 12 }, { res_fire: 0.3 },
    [A(1, 2), S('蓄力猛击', 2.2, 1), S('火焰冲撞', 1.2, 1, { pierce: 0.3 }), SW(0.7, 1)],
    [D('reroll_stone', 0.5), D('equip:jar_hammer', 0.08), ...common], '四十个大罐子里最大的一个，会自己蹦着走，罐口喷热油。怕水（水克火）。它会横扫一排', 'elite'),
  M('jackal_chief', '胡狼大盗首领', '🐺', 'dark', 18, { hp: 1.05, atk: 1.02, def: 1.1, spd: 17 }, { res_dark: 0.4, res_earth: 0.2 },
    [A(1, 3), S('暗影冲撞', 1.2, 2, { pierce: 0.3 }), S('蓄力猛击', 2.2, 1), SW(0.75, 1), SW(0.6, 1, { summon: 'jackal_thief' }),
      A(1.1, 2, 2), SW(0.9, 2, { phase: 2 }), DR(1.2, 2, 2), S('蓄力猛击', 2.6, 2, { phase: 2 }), SW(0.6, 2, { summon: 'jackal_thief', phase: 2 })],
    [D('forge_stone', 1, 3, 3), D('equip:scimitar', 0.3), D('equip:sesame_ring', 0.06), D('evo_stone', 0.2, 1, 1), D('forget_glass', 0.2, 1, 1)],
    '怕光（光克暗）。他一拔弯刀就是蓄力：先举护盾；二阶段会叫来胡狼大盗', 'boss'),
];

const battles = [
  battle('a_b1', '山路上的沙地蝎', [['sand_scorpion', 'dust_devil']], 16, { items: { potion_l: 2 } }),
  battle('a_b2', '山洞口的椰枣猴', [['date_monkey', 'date_monkey']], 16, { items: { reroll_stone: 2 } }),
  battle('a_b3', '集市上的旋风', [['dust_devil', 'sun_lizard']], 16, { items: { potion_l: 2 } }),
  battle('a_b4', '山洞石门怪', [['cave_golem']], 17, { items: { forge_stone: 3 }, equip: ['scimitar'] }),
  battle('a_b5', '夜里画记号的大盗', [['jackal_thief', 'gem_beetle']], 17, { items: { ether_l: 1 } }),
  battle('a_b6', '商队的暴躁骆驼', [['angry_camel', 'sun_lizard']], 17, { items: { reroll_stone: 3 } }),
  battle('a_b7', '会蹦的大油罐', [['oil_jar', 'jackal_thief']], 17, { items: { potion_l: 3 } }),
  battle('a_b8', '宴会上的胡狼', [['jackal_thief', 'jackal_thief', 'gem_beetle']], 18, { items: { forge_stone: 3 } }),
  bossBattle('a_boss', 'Boss：胡狼大盗首领', [['jackal_chief']], 18, { equip: ['scimitar'], items: { evo_stone: 1, forget_glass: 1 } }),
  field('af_hill', '砍柴的石头山', [['sand_scorpion', 'date_monkey']], 16, 'a1'),
  field('af_desert', '城外的沙漠', [['dust_devil', 'sun_lizard']], 17, 'a3'),
  field('af_caravan', '商队走的路', [['angry_camel', 'gem_beetle'], ['jackal_thief']], 17, 'a6'),
  field('af_cave', '宝藏山洞里面', [['cave_golem', 'jackal_thief']], 18, 'a9'),
];

const npcs = [
  { id: 'ali', name: '阿里巴巴', emoji: '🪓', role: '伙伴 · 砍柴的阿里巴巴，老实又胆小', shop: [], knot: 'npc_ali', companion: 1 },
  { id: 'marjana', name: '玛尔佳娜', emoji: '🏺', role: '伙伴 · 阿里巴巴家最聪明的姑娘', shop: [], knot: 'npc_marjana', companion: 1 },
  { id: 'spice_granny', name: '香料奶奶', emoji: '👵', role: '香料铺 · 卖药水', shop: ['potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'revive_bell', 'rainbow_potion', 'life_gourd'], knot: 'npc_spice_granny', companion: 0 },
  { id: 'coppersmith', name: '铜匠大叔', emoji: '🧑‍🏭', role: '铜匠铺 · 做装备', shop: ['equip:palm_bow', 'equip:curved_dagger', 'equip:jar_hammer', 'equip:scimitar'], knot: 'npc_coppersmith', companion: 0 },
  { id: 'kasim', name: '卡西姆', emoji: '💰', role: '阿里巴巴的哥哥，有钱又贪心', shop: [], knot: 'npc_kasim', companion: 0 },
  { id: 'jackal_boss', name: '胡狼大盗首领', emoji: '🐺', role: '四十大盗的首领（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'oil_merchant', name: '卖油的商人', emoji: '🧔', role: '赶着四十个大罐子的「商人」（只在故事里）', shop: [], knot: '', companion: 0 },
];

const quests = [
  { id: 'q_ali_scorpions', type: 'side', giver: 'ali', title: '砍柴路上的蝎子', desc: '阿里巴巴说：上山砍柴的路上全是沙地蝎！打退 5 只沙地蝎吧。', goal: { kind: 'kill', target: 'sand_scorpion', n: 5 }, reward: questReward(16), requires: 'chapter:2', bond: { ali: 30 } },
  { id: 'q_granny_field', type: 'side', giver: 'spice_granny', title: '香料商队', desc: '香料奶奶说：商队不敢出城，香料快卖完了。在野外打赢 5 场战斗吧。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: Math.round(2.6 * 16 * 16 * 1.1), points: 200 }, requires: 'chapter:3', bond: {} },
  { id: 'q_marjana_level', type: 'side', giver: 'marjana', title: '数到四十', desc: '玛尔佳娜说：Ten, twenty, thirty, forty! 等你到 17 级，就能跟我一起数清所有的罐子。', goal: { kind: 'level', target: '', n: 17 }, reward: questReward(17, 1.1, { items: { potion_l: 3 } }), requires: 'chapter:5', bond: { marjana: 30 } },
  { id: 'q_smith_jars', type: 'side', giver: 'coppersmith', title: '乱蹦的大油罐', desc: '铜匠大叔说：大油罐怪把我的铺子撞得乱七八糟。去让它安分点，打退 2 只。', goal: { kind: 'kill', target: 'oil_jar', n: 2 }, reward: questReward(17, 1.3, { items: { reroll_stone: 2 } }), requires: 'chapter:7', bond: {} },
  { id: 'q_ali_jackals', type: 'side', giver: 'ali', title: '城外的胡狼', desc: '阿里巴巴说：胡狼大盗还在城外转悠。打退 4 只胡狼大盗吧。', goal: { kind: 'kill', target: 'jackal_thief', n: 4 }, reward: questReward(18, 1.1, { items: { potion_l: 2 } }), requires: 'chapter:8', bond: { ali: 30 } },
];

const commissions = [
  { id: 'c_scorpion', target: 'sand_scorpion', min: 3, max: 5, reward: commissionReward(16) },
  { id: 'c_dust', target: 'dust_devil', min: 2, max: 4, reward: commissionReward(16, 1.1) },
  { id: 'c_lizard', target: 'sun_lizard', min: 3, max: 5, reward: commissionReward(17) },
  { id: 'c_camel', target: 'angry_camel', min: 2, max: 4, reward: commissionReward(17, 1.1, { items: { ether: 1 } }) },
  { id: 'c_jackal', target: 'jackal_thief', min: 2, max: 3, reward: commissionReward(18, 1.1, { items: { forge_stone: 1 } }) },
];

const P = (...a) => piece(ID, ...a);
const equipment = [
  P('desert_hood', '沙漠头巾', '🧣', 'head', 16, gear('head', 16, ['def', 'hp'])),
  P('chalk_staff', '白粉笔杖', '🪄', 'weapon:staff', 16, { ...gear('weapon:staff', 16, ['atk']), dmg_light: 0.06 }),
  P('merchant_robe', '商人长袍', '🥻', 'body', 16, { ...gear('body', 16, ['def', 'hp']), res_fire: 0.05 }),
  P('palm_bow', '棕榈木弓', '🏹', 'weapon:bow', 16, { ...gear('weapon:bow', 16, ['atk']), splash_rate: 0.07 }),
  P('sand_sandals', '沙地凉鞋', '🩴', 'feet', 17, gear('feet', 17, ['def', 'spd'])),
  P('curved_dagger', '弯弯小匕首', '🔪', 'weapon:blade', 17, { ...gear('weapon:blade', 17, ['atk', 'spd']), combo_rate: 0.07 }, { spread: 0.1 }),
  P('jar_hammer', '陶罐大锤', '🔨', 'weapon:hammer', 17, { ...gear('weapon:hammer', 17, ['atk']), pierce_rate: 0.06 }, { spread: 0.25 }),
  P('scimitar', '月牙弯刀', '🗡️', 'weapon:sword', 17, { ...gear('weapon:sword', 17, ['atk']), crit_rate: 0.05 }),
  P('sesame_ring', '芝麻开门戒指', '💍', 'acc', 18, { hp: 150, spd: 2 }, { quality: 'orange', special: { gold_bonus: 0.1, dmg_light: 0.1 },
    lore: '大盗首领藏在山洞最里面的戒指，上面刻着一粒小小的芝麻。戴上它，打怪捡到的金币会多一点' }),
];

await writeBook({
  id: ID, title: BOOK, order: 6, meta, chapters, monsters, battles, npcs, quests, commissions, equipment,
  skill: {
    id: 'jar_trap', name: '陶罐陷阱', emoji: '🏺', element: 'earth', target: 'single', power: 1.3, mpCost: 16, cooldown: 0,
    effects: [{ kind: 'stun', value: 1, turns: 1, chance: 0.6 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'crack',
    desc: '童话伙伴技能：玛尔佳娜把一个大陶罐扣下去，打一个敌人，60% 的机会把它罩住、定住一回合',
  },
  pet: {
    id: 'marjana', name: '聪明的玛尔佳娜', emoji: '🏺', element: 'light',
    stats: { hp: 115, atk: 12, def: 8, spd: 12 }, growth: { hp: 27, atk: 3.1, def: 2.3, spd: 0.7 },
    passive: { res_dark: 0.15, crit_rate: 0.08 }, skill: 'jar_trap', require: null, art: '',
    desc: '童话伙伴：讲完《阿里巴巴与四十大盗》的故事后，聪明的玛尔佳娜要跟你去冒险。她会数数、会画记号，什么诡计都瞒不过她',
  },
  set: {
    id: 'sesame_set', name: '芝麻开门套', emoji: '🏺', pieces: ['desert_hood', 'merchant_robe', 'sand_sandals', 'chalk_staff'],
    bonus: { 2: { def: 3 }, 3: { hp: 140 }, 4: { atk: 6, crit_rate: 0.05 } }, desc: '穿上它，再重的石门也会为你打开',
  },
  evoNames: {
    sand_scorpion: ['铁尾蝎', '沙丘蝎王'], dust_devil: ['沙暴精', '沙漠风暴灵'], date_monkey: ['棕榈猴', '金枣猴王'],
    sun_lizard: ['炎鳞蜥', '烈阳火龙蜥'], gem_beetle: ['水晶甲虫', '七彩宝甲王'], angry_camel: ['驼峰勇士', '沙漠驼王'],
    jackal_thief: ['夜行胡狼', '月影胡狼'], cave_golem: ['宝库石卫', '山岳石门王'], oil_jar: ['铜纹油罐', '烈焰宝罐'],
    jackal_chief: ['胡狼侠客', '沙漠胡狼王'], marjana: ['机智的玛尔佳娜', '智慧之星玛尔佳娜'],
  },
});
