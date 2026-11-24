// Content pack 8 (story 007): 《丑小鸭》(安徒生，公有领域；文字为本项目自己改写；猎人改成追赶的大狗，没有人或动物受伤)
// → assets/content-src/regions/ugly_duckling/, plus its pieces in common.xlsx (story pet 小天鹅 `little_swan`, skill 白羽守护
// `white_feather` — a shield on the whole team, GDD §10.13 — set 白羽套, every monster as a pet line with an egg).
// Numbers come from book-kit.mjs (3 levels a book: 19–21, GDD §10.9). Safe to run twice.
// usage: node tools/content/seed-ugly-duckling.mjs   (then npm run content)
import { M, A, S, DR, SW, D, COMMON_DROPS as common, battle, bossBattle, field, questReward, commissionReward, gear, piece, writeBook } from './book-kit.mjs';

const ID = 'ugly_duckling', BOOK = '丑小鸭';

const meta = {
  id: ID, name: BOOK, emoji: '🦢', order: 7,
  desc: '故事书《丑小鸭》褪色了：一只灰灰的小鸭子从最大的蛋里钻出来，大家都笑他丑。他走过沼泽、秋天和冰冷的冬天……陪他一起等到春天吧！（中英双语）',
  recLevel: [19, 21], unlockAfter: 'ali_baba', themeTags: 'story|seasons|feelings',
  bg: ['0xd8eefc', '0xc6e2f2'], finalBattle: 'd_boss', storyPet: 'little_swan',
  'voice.narrator': 'af_heart', 'voice.grey_duckling': 'af_sky', 'voice.young_swan': 'af_sky', 'voice.mama_duck': 'af_sarah',
  'voice.cottage_cat': 'af_nicole', 'voice.cottage_hen': 'bf_emma', 'voice.cottage_granny': 'af_sarah', 'voice.beaver_carpenter': 'am_adam',
  'voice.white_swan': 'bf_emma',
};

const chapters = [
  { knot: 'd1', title: '最大的蛋', recLevel: 19 },
  { knot: 'd2', title: '农场里的笑声', recLevel: 19 },
  { knot: 'd3', title: '离开家', recLevel: 19 },
  { knot: 'd4', title: '沼泽和大狗', recLevel: 20 },
  { knot: 'd5', title: '老婆婆的小屋', recLevel: 20 },
  { knot: 'd6', title: '秋天的天鹅', recLevel: 20 },
  { knot: 'd7', title: '冻在冰里', recLevel: 21 },
  { knot: 'd8', title: '暴风雪精', recLevel: 21 },
  { knot: 'd9', title: '春天来了', recLevel: 21 },
];

// every move is an attack or a skill attack (GDD §5.8): no defending, healing or waiting
const monsters = [
  M('pond_frog', '池塘蛙', '🐸', 'water', 19, { spd: 15 }, { res_water: 0.3 }, [A(1, 2), S('水花冲撞', 1.2, 2, { pierce: 0.3 })], [D('ether', 0.3), D('equip:feather_cap', 0.04), ...common]),
  M('bully_turkey', '霸道火鸡', '🦃', 'fire', 19, { atk: 1.05, spd: 13 }, { res_fire: 0.3 }, [A(1, 2), S('蓄力猛击', 2.1, 1), S('火焰削弱击', 0.6, 1, { weaken: 0.2 })], [D('forge_stone', 0.3), D('equip:down_vest', 0.04), ...common]),
  M('mud_eel', '泥鳅精', '🐍', 'earth', 19, { hp: 0.95, spd: 19 }, { res_earth: 0.3 }, [A(1, 3), DR(0.9, 1)], [D('forge_stone', 0.3), D('equip:reed_wand', 0.04), ...common]),
  M('marsh_crane', '沼泽灰鹤', '🪿', 'wind', 20, { spd: 18 }, { res_wind: 0.3 }, [A(1, 2), S('旋风冲撞', 1.2, 2, { pierce: 0.3 })], [D('ether', 0.3), D('equip:pond_boots', 0.04), ...common]),
  M('autumn_leaf', '秋叶精', '🍂', 'wind', 20, { hp: 0.9, spd: 21 }, { res_wind: 0.3 }, [A(1, 3), S('落叶削弱击', 0.6, 1, { weaken: 0.2 })], [D('reroll_stone', 0.2), D('equip:swan_bow', 0.04), ...common]),
  M('rain_cloud', '雨云精', '🌧️', 'thunder', 20, { spd: 16 }, { res_thunder: 0.3 }, [A(1, 2), S('雷电冲撞', 1.2, 1, { pierce: 0.3 }), DR(1, 1)], [D('ether', 0.3), D('equip:ice_dagger', 0.04), ...common]),
  M('frost_fox', '霜狐', '🦊', 'water', 21, { atk: 1.05, spd: 20 }, { res_water: 0.3 }, [A(1, 3), S('冰霜削弱击', 0.7, 1, { weaken: 0.25 }), DR(0.9, 1)], [D('reroll_stone', 0.2), D('equip:frost_hammer', 0.04), ...common]),
  M('big_hound', '追人的大狗', '🐕', 'earth', 20, { atk: 1.05, def: 1.1, spd: 17 }, { res_earth: 0.3 },
    [A(1, 3), S('蓄力猛击', 2.3, 2), S('岩石冲撞', 1.2, 1, { pierce: 0.3 })],
    [D('forge_stone', 1, 2, 2), D('equip:north_sword', 0.08), ...common], '在沼泽里追着野鸭跑的大狗，鼻子特别灵，其实只是太爱玩。怕风（风克土）', 'elite'),
  M('frozen_pike', '冰湖大狗鱼', '🐟', 'water', 21, { atk: 1.05, def: 1.1, spd: 13 }, { res_water: 0.3 },
    [A(1, 2), S('蓄力猛击', 2.2, 1), S('冰霜冲撞', 1.2, 1, { pierce: 0.3 }), SW(0.7, 1)],
    [D('reroll_stone', 0.5), D('equip:frost_hammer', 0.08), ...common], '冬天冻在冰湖底下的大狗鱼，一张嘴就是一排冰牙。怕雷（雷克水）。它会横扫一排', 'elite'),
  M('blizzard_spirit', '暴风雪精', '🌨️', 'wind', 21, { hp: 1.05, atk: 1.02, def: 1.1, spd: 17 }, { res_wind: 0.4, res_water: 0.2 },
    [A(1, 3), S('暴雪冲撞', 1.2, 2, { pierce: 0.3 }), S('蓄力猛击', 2.2, 1), SW(0.75, 1), SW(0.6, 1, { summon: 'frost_fox' }),
      A(1.1, 2, 2), SW(0.9, 2, { phase: 2 }), DR(1.2, 2, 2), S('蓄力猛击', 2.6, 2, { phase: 2 }), SW(0.6, 2, { summon: 'frost_fox', phase: 2 })],
    [D('forge_stone', 1, 3, 3), D('equip:north_sword', 0.3), D('equip:swan_charm', 0.06), D('evo_stone', 0.2, 1, 1), D('forget_glass', 0.2, 1, 1)],
    '怕火（火克风）。它一鼓起腮帮子就是蓄力：先举护盾；二阶段会叫来霜狐', 'boss'),
];

const battles = [
  battle('d_b1', '芦苇边的池塘蛙', [['pond_frog', 'pond_frog']], 19, { items: { potion_l: 2 } }),
  battle('d_b2', '农场里的霸道火鸡', [['bully_turkey', 'pond_frog']], 19, { items: { reroll_stone: 2 } }),
  battle('d_b3', '夜路上的泥鳅精', [['mud_eel', 'marsh_crane']], 19, { items: { potion_l: 2 } }),
  battle('d_b4', '追人的大狗', [['big_hound']], 20, { items: { forge_stone: 3 }, equip: ['north_sword'] }),
  battle('d_b5', '小屋外的秋叶', [['autumn_leaf', 'mud_eel']], 20, { items: { ether_l: 1 } }),
  battle('d_b6', '秋天的雨云', [['rain_cloud', 'autumn_leaf']], 20, { items: { reroll_stone: 3 } }),
  battle('d_b7', '冰湖里的大狗鱼', [['frozen_pike', 'frost_fox']], 21, { items: { potion_l: 3 } }),
  bossBattle('d_boss', 'Boss：暴风雪精', [['blizzard_spirit']], 21, { equip: ['north_sword'], items: { evo_stone: 1, forget_glass: 1 } }),
  field('df_pond', '鸭妈妈的池塘', [['pond_frog', 'mud_eel']], 19, 'd1'),
  field('df_marsh', '野鸭的沼泽', [['marsh_crane', 'mud_eel']], 20, 'd3'),
  field('df_autumn', '秋天的树林', [['autumn_leaf', 'rain_cloud'], ['marsh_crane']], 20, 'd5'),
  field('df_winter', '结冰的湖', [['frost_fox', 'rain_cloud']], 21, 'd7'),
];

const npcs = [
  { id: 'mama_duck', name: '鸭妈妈', emoji: '🦆', role: '伙伴 · 孵出一窝小鸭的鸭妈妈', shop: [], knot: 'npc_mama_duck', companion: 1 },
  { id: 'cottage_cat', name: '小屋的猫', emoji: '🐈', role: '伙伴 · 老婆婆家会打呼噜的猫', shop: [], knot: 'npc_cottage_cat', companion: 1 },
  { id: 'cottage_granny', name: '小屋婆婆', emoji: '👵', role: '小屋 · 卖药水', shop: ['potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'revive_bell', 'rainbow_potion', 'life_gourd'], knot: 'npc_cottage_granny', companion: 0 },
  { id: 'beaver_carpenter', name: '河狸木匠', emoji: '🦫', role: '木匠铺 · 做装备', shop: ['equip:swan_bow', 'equip:ice_dagger', 'equip:frost_hammer', 'equip:north_sword'], knot: 'npc_beaver_carpenter', companion: 0 },
  { id: 'grey_duckling', name: '丑小鸭', emoji: '🐥', role: '灰灰的小鸭子（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'cottage_hen', name: '小屋的母鸡', emoji: '🐔', role: '老婆婆家会下蛋的母鸡（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'white_swan', name: '白天鹅', emoji: '🦢', role: '又白又美的天鹅（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'farm_turkey', name: '霸道火鸡', emoji: '🦃', role: '农场里爱笑话人的火鸡（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'snow_boss', name: '暴风雪精', emoji: '🌨️', role: '想冻住整个冬天的暴风雪精（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'young_swan', name: '小天鹅', emoji: '🦢', role: '长大的丑小鸭（只在故事里）', shop: [], knot: '', companion: 0 },
];

const quests = [
  { id: 'q_mama_frogs', type: 'side', giver: 'mama_duck', title: '吵闹的池塘蛙', desc: '鸭妈妈说：池塘蛙整天呱呱叫，宝宝们睡不着。打退 5 只池塘蛙吧。', goal: { kind: 'kill', target: 'pond_frog', n: 5 }, reward: questReward(19), requires: 'chapter:2', bond: { mama_duck: 30 } },
  { id: 'q_cgranny_field', type: 'side', giver: 'cottage_granny', title: '去树林里捡柴', desc: '小屋婆婆说：冬天快到了，得多捡些柴。在野外打赢 5 场战斗吧。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: Math.round(2.6 * 19 * 19 * 1.1), points: 200 }, requires: 'chapter:3', bond: {} },
  { id: 'q_ccat_level', type: 'side', giver: 'cottage_cat', title: '暖和的炉火边', desc: '小屋的猫说：呼噜呼噜……等你到 20 级，就能扛得住冬天的冷风了。', goal: { kind: 'level', target: '', n: 20 }, reward: questReward(20, 1.1, { items: { potion_l: 3 } }), requires: 'chapter:5', bond: { cottage_cat: 30 } },
  { id: 'q_beaver_leaves', type: 'side', giver: 'beaver_carpenter', title: '堵住水坝的落叶', desc: '河狸木匠说：秋叶精把我的水坝堵住了！打退 4 只秋叶精吧。', goal: { kind: 'kill', target: 'autumn_leaf', n: 4 }, reward: questReward(20, 1.3, { items: { reroll_stone: 2 } }), requires: 'chapter:6', bond: {} },
  { id: 'q_mama_foxes', type: 'side', giver: 'mama_duck', title: '冰湖边的霜狐', desc: '鸭妈妈说：霜狐在湖边转悠，小鸭们都不敢出门。打退 4 只霜狐吧。', goal: { kind: 'kill', target: 'frost_fox', n: 4 }, reward: questReward(21, 1.1, { items: { potion_l: 2 } }), requires: 'chapter:8', bond: { mama_duck: 30 } },
];

const commissions = [
  { id: 'c_pond_frog', target: 'pond_frog', min: 3, max: 5, reward: commissionReward(19) },
  { id: 'c_turkey', target: 'bully_turkey', min: 2, max: 4, reward: commissionReward(19, 1.1) },
  { id: 'c_crane', target: 'marsh_crane', min: 3, max: 5, reward: commissionReward(20) },
  { id: 'c_rain_cloud', target: 'rain_cloud', min: 2, max: 4, reward: commissionReward(20, 1.1, { items: { ether: 1 } }) },
  { id: 'c_fox', target: 'frost_fox', min: 2, max: 3, reward: commissionReward(21, 1.1, { items: { forge_stone: 1 } }) },
];

const P = (...a) => piece(ID, ...a);
const equipment = [
  P('feather_cap', '羽毛小帽', '🪶', 'head', 19, gear('head', 19, ['def', 'hp'])),
  P('reed_wand', '芦苇魔杖', '🪄', 'weapon:staff', 19, { ...gear('weapon:staff', 19, ['atk']), dmg_light: 0.06 }),
  P('down_vest', '白绒背心', '🦺', 'body', 19, { ...gear('body', 19, ['def', 'hp']), res_water: 0.05 }),
  P('swan_bow', '天鹅颈长弓', '🏹', 'weapon:bow', 19, { ...gear('weapon:bow', 19, ['atk']), splash_rate: 0.07 }),
  P('pond_boots', '池塘雨靴', '🥾', 'feet', 20, gear('feet', 20, ['def', 'spd'])),
  P('ice_dagger', '冰棱小刀', '🔪', 'weapon:blade', 20, { ...gear('weapon:blade', 20, ['atk', 'spd']), combo_rate: 0.07 }, { spread: 0.1 }),
  P('frost_hammer', '冰块大锤', '🔨', 'weapon:hammer', 20, { ...gear('weapon:hammer', 20, ['atk']), pierce_rate: 0.06 }, { spread: 0.25 }),
  P('north_sword', '北风之剑', '🗡️', 'weapon:sword', 20, { ...gear('weapon:sword', 20, ['atk']), crit_rate: 0.05 }),
  P('swan_charm', '白天鹅的羽饰', '🪶', 'acc', 21, { hp: 170, spd: 2 }, { quality: 'orange', special: { turn_shield: 0.04, dmg_light: 0.1 },
    lore: '暴风雪精藏在雪堆里的一根天鹅羽毛。戴上它，每回合开始都会有一层小小的护盾' }),
];

await writeBook({
  id: ID, title: BOOK, order: 7, meta, chapters, monsters, battles, npcs, quests, commissions, equipment,
  skill: {
    id: 'white_feather', name: '白羽守护', emoji: '🦢', element: 'light', target: 'all', power: 0, mpCost: 20, cooldown: 0,
    effects: [{ kind: 'shield', value: 0.22, turns: 2 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'shield',
    desc: '童话伙伴技能：小天鹅张开雪白的翅膀，给全队每个人一层护盾（各自体力的 22%），挡两回合',
  },
  pet: {
    id: 'little_swan', name: '小天鹅', emoji: '🦢', element: 'light',
    stats: { hp: 125, atk: 11, def: 9, spd: 11 }, growth: { hp: 29, atk: 2.9, def: 2.5, spd: 0.6 },
    passive: { res_water: 0.15, res_wind: 0.1 }, skill: 'white_feather', require: null, art: '',
    desc: '童话伙伴：讲完《丑小鸭》的故事后，长成白天鹅的丑小鸭要跟你去冒险。他知道被人笑是什么滋味，所以总是第一个护住朋友',
  },
  set: {
    id: 'feather_set', name: '白羽套', emoji: '🪶', pieces: ['feather_cap', 'down_vest', 'pond_boots', 'reed_wand'],
    bonus: { 2: { def: 3 }, 3: { hp: 160 }, 4: { atk: 6, res_water: 0.1 } }, desc: '穿上它，冬天的冷风也吹不透',
  },
  evoNames: {
    pond_frog: ['荷叶蛙', '睡莲蛙王'], bully_turkey: ['红冠火鸡', '烈焰火鸡王'], mud_eel: ['河泥鳅', '沼泽泥龙'],
    marsh_crane: ['芦苇鹤', '云顶白鹤'], autumn_leaf: ['枫叶精', '金秋叶灵'], rain_cloud: ['雷雨云', '彩虹云灵'],
    frost_fox: ['雪狐', '极光冰狐'], big_hound: ['猎风大狗', '原野犬王'], frozen_pike: ['冰鳞狗鱼', '冰湖鱼王'],
    blizzard_spirit: ['寒风雪灵', '北风雪王'], little_swan: ['白翼天鹅', '星光天鹅'],
  },
});
