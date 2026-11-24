// Content pack 6 (story 005): 《不来梅的城市乐队》(格林童话，公有领域；文字为本项目自己改写) → assets/content-src/regions/bremen_band/
// plus its pieces in common.xlsx (story pet 驴子乐手 `donkey_bard`, skill 大合奏 `grand_concert`, set 乐队演出服, every monster as a
// pet line with an egg). The robbers of the tale are 浣熊强盗 here (animals, so every monster can be a pet, GDD §8), and they
// are scared off, never hurt. Numbers come from book-kit.mjs (3 levels a book: 13–15, GDD §10.9).
// The story is in story.ink and the exploration scenes in explore.json next to the workbook. Safe to run twice.
// usage: node tools/content/seed-bremen-band.mjs   (then npm run content)
import { M, A, S, DR, SW, D, COMMON_DROPS as common, battle, bossBattle, field, questReward, commissionReward, gear, piece, writeBook } from './book-kit.mjs';

const ID = 'bremen_band', BOOK = '不来梅的城市乐队';

const meta = {
  id: ID, name: BOOK, emoji: '🎺', order: 5,
  desc: '故事书《不来梅的城市乐队》褪色了：老驴子干不动活，被主人赶出了家门。他要去不来梅当乐手！一路上遇到老狗、老猫和大公鸡，林子里还有一屋子浣熊强盗……陪他们组成一支乐队吧！（中英双语）',
  recLevel: [13, 15], unlockAfter: 'billy_goats', themeTags: 'story|animals|music',
  bg: ['0xffe6c4', '0xd8ecc0'], finalBattle: 'm_boss', storyPet: 'donkey_bard',
  'voice.narrator': 'af_heart', 'voice.donkey': 'am_michael', 'voice.dog': 'am_adam', 'voice.cat': 'af_nicole',
  'voice.rooster': 'bm_george', 'voice.old_farmer': 'am_adam', 'voice.raccoon_boss': 'am_michael', 'voice.bread_aunt': 'af_sarah', 'voice.pot_tinker': 'bm_george',
};

const chapters = [
  { knot: 'm1', title: '被赶出门的老驴子', recLevel: 13 },
  { knot: 'm2', title: '路边的老狗', recLevel: 13 },
  { knot: 'm3', title: '篱笆上的老猫', recLevel: 13 },
  { knot: 'm4', title: '大红冠公鸡', recLevel: 14 },
  { knot: 'm5', title: '天黑了', recLevel: 14 },
  { knot: 'm6', title: '林中小屋', recLevel: 14 },
  { knot: 'm7', title: '叠罗汉大合唱', recLevel: 15 },
  { knot: 'm8', title: '强盗头子回来了', recLevel: 15 },
  { knot: 'm9', title: '故事讲完了', recLevel: 15 },
];

// every move is an attack or a skill attack (GDD §5.8): no defending, healing or waiting
const monsters = [
  M('sack_mouse', '粮袋鼠', '🐭', 'earth', 13, { hp: 0.9, spd: 18 }, {}, [A(1, 3), S('岩石削弱击', 0.6, 1, { weaken: 0.2 })], [D('ether', 0.3), D('equip:drum_hat', 0.04), ...common]),
  M('straw_scare', '稻草人精', '🌾', 'wind', 13, { def: 0.9, spd: 15 }, { res_wind: 0.3 }, [A(1, 2), S('旋风冲撞', 1.2, 2, { pierce: 0.3 })], [D('forge_stone', 0.3), D('equip:band_coat', 0.04), ...common]),
  M('lantern_moth', '灯笼蛾', '🏮', 'fire', 13, { hp: 0.9, spd: 20 }, {}, [A(1, 3), DR(1, 1)], [D('ether', 0.3), D('equip:conductor_baton', 0.04), ...common]),
  M('night_owl', '夜猫子鸮', '🦉', 'dark', 14, { spd: 19 }, {}, [A(1, 3), S('暗影削弱击', 0.7, 1, { weaken: 0.25 })], [D('forge_stone', 0.3), D('equip:march_boots', 0.04), ...common]),
  M('wild_boar', '林中野猪', '🐗', 'earth', 14, { hp: 1.1, atk: 1.05, spd: 12 }, { res_earth: 0.3 }, [A(1, 2), S('蓄力猛击', 2.1, 2)], [D('forge_stone', 0.4), D('equip:bell_hammer', 0.04), ...common]),
  M('thunder_drum', '雷鼓精', '🥁', 'thunder', 14, { atk: 1.05, spd: 16 }, { res_thunder: 0.3 }, [A(1, 2), S('蓄力猛击', 2.2, 1), S('雷电削弱击', 0.7, 1, { weaken: 0.2 })], [D('reroll_stone', 0.2), D('equip:horn_bow', 0.04), ...common]),
  M('raccoon_thief', '浣熊小贼', '🦝', 'dark', 15, { spd: 21 }, {}, [A(1, 3), S('暗影冲撞', 1.2, 1, { pierce: 0.3 }), DR(0.9, 1)], [D('reroll_stone', 0.2), D('equip:cat_claw', 0.04), ...common]),
  M('brass_horn', '铜号怪', '📯', 'thunder', 15, { atk: 1.05, def: 1.1, spd: 13 }, { res_thunder: 0.3 },
    [A(1, 2), S('蓄力猛击', 2.2, 1), S('雷电冲撞', 1.2, 1, { pierce: 0.3 }), SW(0.7, 1)],
    [D('forge_stone', 1, 2, 2), D('equip:rooster_sword', 0.08), ...common], '一把被丢在林子里的旧铜号，一吹就是震耳朵的大噪音。怕土（土克雷）。它会横扫一排', 'elite'),
  M('guard_bear', '守门黑熊', '🐻', 'earth', 15, { atk: 1.05, def: 1.15, spd: 11 }, { res_earth: 0.3 },
    [A(1, 3), S('蓄力猛击', 2.4, 2), S('岩石冲撞', 1.2, 1, { pierce: 0.3 })],
    [D('reroll_stone', 0.5), D('equip:bell_hammer', 0.08), ...common], '浣熊强盗雇来看门的大黑熊，力气大得吓人。怕风（风克土）', 'elite'),
  M('raccoon_chief', '浣熊强盗头子', '🦝', 'dark', 15, { hp: 1.05, atk: 1.02, def: 1.1, spd: 17 }, { res_dark: 0.4, res_earth: 0.2 },
    [A(1, 3), S('暗影冲撞', 1.2, 2, { pierce: 0.3 }), S('蓄力猛击', 2.2, 1), SW(0.75, 1), SW(0.6, 1, { summon: 'raccoon_thief' }),
      A(1.1, 2, 2), SW(0.9, 2, { phase: 2 }), DR(1.2, 2, 2), S('蓄力猛击', 2.6, 2, { phase: 2 }), SW(0.6, 2, { summon: 'raccoon_thief', phase: 2 })],
    [D('forge_stone', 1, 3, 3), D('equip:rooster_sword', 0.3), D('equip:golden_whistle', 0.06), D('evo_stone', 0.2, 1, 1), D('forget_glass', 0.2, 1, 1)],
    '怕光（光克暗）。他一吹口哨就是蓄力：先举护盾；二阶段会叫来浣熊小贼', 'boss'),
];

const battles = [
  battle('m_b1', '偷粮的粮袋鼠', [['sack_mouse', 'sack_mouse']], 13, { items: { potion_l: 2 } }),
  battle('m_b2', '会走路的稻草人', [['straw_scare', 'sack_mouse']], 13, { items: { reroll_stone: 2 } }),
  battle('m_b3', '篱笆边的灯笼蛾', [['lantern_moth', 'straw_scare']], 13, { items: { potion_l: 2 } }),
  battle('m_b4', '谁在半夜叫', [['night_owl', 'lantern_moth']], 14, { items: { ether_l: 1 } }),
  battle('m_b5', '冲出来的野猪', [['wild_boar', 'night_owl']], 14, { items: { forge_stone: 3 } }),
  battle('m_b6', '小屋外的铜号怪', [['brass_horn']], 14, { items: { reroll_stone: 3 }, equip: ['rooster_sword'] }),
  battle('m_b7', '守门黑熊', [['guard_bear', 'raccoon_thief']], 15, { items: { potion_l: 3 } }),
  bossBattle('m_boss', 'Boss：浣熊强盗头子', [['raccoon_chief']], 15, { equip: ['rooster_sword'], items: { evo_stone: 1, forget_glass: 1 } }),
  field('mf_farm', '农场外的田埂', [['sack_mouse', 'straw_scare']], 13, 'm1'),
  field('mf_road', '去不来梅的大路', [['lantern_moth', 'thunder_drum']], 14, 'm3'),
  field('mf_forest', '黑黑的树林', [['night_owl', 'wild_boar'], ['thunder_drum']], 14, 'm5'),
  field('mf_cottage', '强盗小屋后院', [['raccoon_thief', 'guard_bear']], 15, 'm7'),
];

const npcs = [
  { id: 'dog', name: '老黄狗', emoji: '🐕', role: '伙伴 · 跑不动了的猎狗，鼻子还是很灵', shop: [], knot: 'npc_dog', companion: 1 },
  { id: 'cat', name: '老花猫', emoji: '🐈', role: '伙伴 · 抓不动老鼠的老猫，最会唱夜曲', shop: [], knot: 'npc_cat', companion: 1 },
  { id: 'bread_aunt', name: '面包大婶', emoji: '👩‍🍳', role: '面包房 · 卖药水', shop: ['potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'revive_bell', 'rainbow_potion', 'life_gourd'], knot: 'npc_bread_aunt', companion: 0 },
  { id: 'pot_tinker', name: '补锅匠老铜', emoji: '🧑‍🔧', role: '补锅匠 · 做装备', shop: ['equip:horn_bow', 'equip:cat_claw', 'equip:bell_hammer', 'equip:rooster_sword'], knot: 'npc_pot_tinker', companion: 0 },
  { id: 'donkey', name: '老驴子', emoji: '🫏', role: '想当乐手的老驴子（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'rooster', name: '大红冠', emoji: '🐓', role: '嗓门最大的公鸡（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'old_farmer', name: '农夫', emoji: '👨‍🌾', role: '老驴子的主人（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'raccoon_boss', name: '浣熊强盗头子', emoji: '🦝', role: '林中小屋的强盗头子（只在故事里）', shop: [], knot: '', companion: 0 },
];

const quests = [
  { id: 'q_dog_mice', type: 'side', giver: 'dog', title: '粮袋里的小偷', desc: '老黄狗说：粮袋鼠把面包大婶的面粉都偷光了！打退 5 只粮袋鼠吧。', goal: { kind: 'kill', target: 'sack_mouse', n: 5 }, reward: questReward(13), requires: 'chapter:2', bond: { dog: 30 } },
  { id: 'q_baker_field', type: 'side', giver: 'bread_aunt', title: '送面包的路', desc: '面包大婶说：路上怪太多，面包送不出去。在野外打赢 5 场战斗吧。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: Math.round(2.6 * 13 * 13 * 1.1), points: 200 }, requires: 'chapter:3', bond: {} },
  { id: 'q_cat_level', type: 'side', giver: 'cat', title: '一起唱夜曲', desc: '老花猫说：Meow~ 等你到 14 级，嗓子就够亮，能跟我一起唱夜曲啦。', goal: { kind: 'level', target: '', n: 14 }, reward: questReward(14, 1.1, { items: { potion_l: 3 } }), requires: 'chapter:4', bond: { cat: 30 } },
  { id: 'q_tinker_horn', type: 'side', giver: 'pot_tinker', title: '吵死人的铜号', desc: '补锅匠老铜说：林子里那把铜号怪吵得我补不好锅。去让它安静点，打退 2 只。', goal: { kind: 'kill', target: 'brass_horn', n: 2 }, reward: questReward(14, 1.3, { items: { reroll_stone: 2 } }), requires: 'chapter:6', bond: {} },
  { id: 'q_dog_owls', type: 'side', giver: 'dog', title: '半夜的怪叫', desc: '老黄狗说：夜猫子鸮整夜叫，吵得大家睡不着。打退 4 只夜猫子鸮吧。', goal: { kind: 'kill', target: 'night_owl', n: 4 }, reward: questReward(15, 1.1, { items: { potion_l: 2 } }), requires: 'chapter:7', bond: { dog: 30 } },
];

const commissions = [
  { id: 'c_mouse', target: 'sack_mouse', min: 3, max: 5, reward: commissionReward(13) },
  { id: 'c_straw', target: 'straw_scare', min: 2, max: 4, reward: commissionReward(13, 1.1) },
  { id: 'c_moth', target: 'lantern_moth', min: 3, max: 5, reward: commissionReward(14) },
  { id: 'c_boar', target: 'wild_boar', min: 2, max: 4, reward: commissionReward(14, 1.1, { items: { ether: 1 } }) },
  { id: 'c_raccoon', target: 'raccoon_thief', min: 2, max: 3, reward: commissionReward(15, 1.1, { items: { forge_stone: 1 } }) },
];

const P = (...a) => piece(ID, ...a);
const equipment = [
  P('drum_hat', '小鼓手帽', '🎩', 'head', 13, gear('head', 13, ['def', 'hp'])),
  P('conductor_baton', '指挥棒', '🪄', 'weapon:staff', 13, { ...gear('weapon:staff', 13, ['atk']), dmg_thunder: 0.06 }),
  P('band_coat', '乐队演出服', '🧥', 'body', 13, { ...gear('body', 13, ['def', 'hp']), res_dark: 0.05 }),
  P('horn_bow', '牛角号弓', '🏹', 'weapon:bow', 13, { ...gear('weapon:bow', 13, ['atk']), splash_rate: 0.07 }),
  P('march_boots', '进行曲长靴', '👢', 'feet', 14, gear('feet', 14, ['def', 'spd'])),
  P('cat_claw', '老猫的爪刀', '🔪', 'weapon:blade', 14, { ...gear('weapon:blade', 14, ['atk', 'spd']), combo_rate: 0.07 }, { spread: 0.1 }),
  P('bell_hammer', '铜铃大锤', '🔨', 'weapon:hammer', 14, { ...gear('weapon:hammer', 14, ['atk']), pierce_rate: 0.06 }, { spread: 0.25 }),
  P('rooster_sword', '鸡冠红剑', '🗡️', 'weapon:sword', 14, { ...gear('weapon:sword', 14, ['atk']), crit_rate: 0.05 }),
  P('golden_whistle', '强盗的金哨子', '📯', 'acc', 15, { hp: 130, spd: 2 }, { quality: 'orange', special: { combo_rate: 0.05, dmg_thunder: 0.1 },
    lore: '浣熊强盗头子召集手下用的金哨子。戴上它，出手时偶尔会连着再打一下，雷属性的伤害也更响' }),
];

await writeBook({
  id: ID, title: BOOK, order: 5, meta, chapters, monsters, battles, npcs, quests, commissions, equipment,
  skill: {
    id: 'grand_concert', name: '大合奏', emoji: '🎺', element: 'thunder', target: 'all', power: 0.9, mpCost: 18, cooldown: 0,
    effects: [{ kind: 'stun', value: 1, turns: 1, chance: 0.25 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'lightning',
    desc: '童话伙伴技能：驴子带头，狗汪汪、猫喵喵、公鸡喔喔，一起吼一首超大声的歌！打到全部敌人，每个都有 25% 的机会被震晕一回合',
  },
  pet: {
    id: 'donkey_bard', name: '驴子乐手', emoji: '🫏', element: 'thunder',
    stats: { hp: 125, atk: 12, def: 8, spd: 10 }, growth: { hp: 29, atk: 3.1, def: 2.4, spd: 0.6 },
    passive: { res_dark: 0.15, combo_rate: 0.1 }, skill: 'grand_concert', require: null, art: '',
    desc: '童话伙伴：讲完《不来梅的城市乐队》的故事后，老驴子要跟你去冒险。他老了，背不动大口袋，可他的歌声能把强盗吓跑',
  },
  set: {
    id: 'band_set', name: '城市乐队套', emoji: '🎺', pieces: ['drum_hat', 'band_coat', 'march_boots', 'conductor_baton'],
    bonus: { 2: { def: 3 }, 3: { hp: 120 }, 4: { atk: 5, crit_rate: 0.05 } }, desc: '穿上它，走到哪儿都像在开音乐会',
  },
  evoNames: {
    sack_mouse: ['麦仓鼠', '金穗鼠王'], straw_scare: ['草帽巫', '麦田风灵'], lantern_moth: ['焰灯蛾', '星灯蛾后'],
    night_owl: ['月影鸮', '夜空鸮王'], wild_boar: ['獠牙野猪', '山林猪王'], thunder_drum: ['雷霆鼓', '天雷战鼓'],
    raccoon_thief: ['浣熊快手', '月夜浣熊'], brass_horn: ['金号怪', '雷鸣号角'], guard_bear: ['铁掌熊', '山岳熊王'],
    raccoon_chief: ['浣熊大侠', '月下浣熊王'], donkey_bard: ['驴子歌王', '不来梅乐长'],
  },
});
