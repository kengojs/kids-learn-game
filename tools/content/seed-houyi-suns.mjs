// Content pack 9 (story 008): 《后羿射日》(中国古代神话，公有领域；文字为本项目自己改写。射下的太阳变成天上的星星，不写死亡；
// 最后一个太阳大哥被说服每天按时升起、落下) → assets/content-src/regions/houyi_suns/, plus its pieces in common.xlsx (story pet
// 小玉兔 `jade_rabbit`, skill 月光 `moonlight` — a heal on the whole team, GDD §10.13 rule — set 射日套, every monster as a pet
// line with an egg). Numbers come from book-kit.mjs (3 levels a book: 22–24, GDD §10.9). Safe to run twice.
// usage: node tools/content/seed-houyi-suns.mjs   (then npm run content)
import { M, A, S, DR, SW, D, COMMON_DROPS as common, battle, bossBattle, field, questReward, commissionReward, gear, piece, writeBook } from './book-kit.mjs';

const ID = 'houyi_suns', BOOK = '后羿射日';

const meta = {
  id: ID, name: BOOK, emoji: '☀️', order: 8,
  desc: '故事书《后羿射日》褪色了：天上一下子出来了十个太阳，河干了，地裂了。跟神箭手后羿一起去昆仑山找神弓，从十倒着数，把太阳们变成星星吧！（中英双语）',
  recLevel: [22, 24], unlockAfter: 'ugly_duckling', themeTags: 'story|numbers|sky',
  bg: ['0xffe4a8', '0xf7d28a'], finalBattle: 'h_boss', storyPet: 'jade_rabbit',
  'voice.narrator': 'af_heart', 'voice.houyi': 'am_adam', 'voice.change_e': 'af_nicole', 'voice.sun_boy': 'am_michael',
  'voice.herb_auntie': 'af_sarah', 'voice.bow_smith': 'bm_george', 'voice.mountain_sage': 'bm_george', 'voice.moon_rabbit': 'af_sky',
};

const chapters = [
  { knot: 'h1', title: '十个太阳', recLevel: 22 },
  { knot: 'h2', title: '后羿和嫦娥', recLevel: 22 },
  { knot: 'h3', title: '昆仑山的神弓', recLevel: 22 },
  { knot: 'h4', title: '从十倒着数', recLevel: 23 },
  { knot: 'h5', title: '太阳们的花招', recLevel: 23 },
  { knot: 'h6', title: '干裂的田地', recLevel: 23 },
  { knot: 'h7', title: '只剩两个太阳', recLevel: 24 },
  { knot: 'h8', title: '太阳大哥', recLevel: 24 },
  { knot: 'h9', title: '中秋的月亮', recLevel: 24 },
];

// every move is an attack or a skill attack (GDD §5.8): no defending, healing or waiting
const monsters = [
  M('cinder_sprite', '火星精', '✨', 'fire', 22, { hp: 0.9, spd: 20 }, { res_fire: 0.3 }, [A(1, 3), S('火焰削弱击', 0.6, 1, { weaken: 0.2 })], [D('ether', 0.3), D('equip:sun_hat', 0.04), ...common]),
  M('crack_turtle', '旱地龟', '🐢', 'earth', 22, { def: 1.2, spd: 10 }, { res_earth: 0.3 }, [A(1, 2), S('岩石冲撞', 1.2, 2, { pierce: 0.3 })], [D('forge_stone', 0.3), D('equip:cloud_robe', 0.04), ...common]),
  M('dust_mole', '尘土鼹鼠', '🐀', 'earth', 22, { atk: 1.05, spd: 16 }, {}, [A(1, 2), S('蓄力猛击', 2.1, 1), DR(1, 1)], [D('forge_stone', 0.3), D('equip:moon_staff', 0.04), ...common]),
  M('heat_mirage', '蜃气精', '🫧', 'light', 23, { hp: 0.9, spd: 19 }, { res_light: 0.3 }, [A(1, 3), S('圣光削弱击', 0.6, 1, { weaken: 0.2 })], [D('reroll_stone', 0.2), D('equip:star_shoes', 0.04), ...common]),
  M('flame_bird', '火羽鸟', '🔥', 'fire', 23, { atk: 1.05, spd: 21 }, { res_fire: 0.3 }, [A(1, 3), S('火焰冲撞', 1.2, 1, { pierce: 0.3 }), DR(0.9, 1)], [D('ether', 0.3), D('equip:red_bow', 0.04), ...common]),
  M('storm_ox', '雷云牛', '🐂', 'thunder', 23, { hp: 1.1, spd: 12 }, { res_thunder: 0.3 }, [A(1, 2), S('蓄力猛击', 2.2, 2)], [D('forge_stone', 0.4), D('equip:sky_hammer', 0.04), ...common]),
  M('thirst_bat', '干渴蝙蝠', '🦇', 'dark', 24, { spd: 20 }, {}, [A(1, 3), S('暗影削弱击', 0.7, 1, { weaken: 0.25 }), DR(0.9, 1)], [D('reroll_stone', 0.2), D('equip:jade_knife', 0.04), ...common]),
  M('kunlun_tiger', '昆仑白虎', '🐅', 'wind', 22, { atk: 1.05, def: 1.1, spd: 18 }, { res_wind: 0.3 },
    [A(1, 3), S('蓄力猛击', 2.3, 2), S('旋风冲撞', 1.2, 1, { pierce: 0.3 })],
    [D('forge_stone', 1, 2, 2), D('equip:sunset_sword', 0.08), ...common], '守着昆仑山神弓的白老虎，只让有礼貌的人过去。怕火（火克风）', 'elite'),
  M('gold_crow', '金乌', '🐦', 'fire', 24, { atk: 1.05, def: 1.1, spd: 15 }, { res_fire: 0.3 },
    [A(1, 2), S('蓄力猛击', 2.2, 1), S('火焰冲撞', 1.2, 1, { pierce: 0.3 }), SW(0.7, 1)],
    [D('reroll_stone', 0.5), D('equip:sky_hammer', 0.08), ...common], '太阳背上的三脚金鸟，一扇翅膀就是一阵热风。怕水（水克火）。它会横扫一排', 'elite'),
  M('big_sun', '太阳大哥', '🌞', 'fire', 24, { hp: 1.05, atk: 1.02, def: 1.1, spd: 15 }, { res_fire: 0.4, res_light: 0.2 },
    [A(1, 3), S('烈日冲撞', 1.2, 2, { pierce: 0.3 }), S('蓄力猛击', 2.2, 1), SW(0.75, 1), SW(0.6, 1, { summon: 'flame_bird' }),
      A(1.1, 2, 2), SW(0.9, 2, { phase: 2 }), DR(1.2, 2, 2), S('蓄力猛击', 2.6, 2, { phase: 2 }), SW(0.6, 2, { summon: 'flame_bird', phase: 2 })],
    [D('forge_stone', 1, 3, 3), D('equip:sunset_sword', 0.3), D('equip:moon_pendant', 0.06), D('evo_stone', 0.2, 1, 1), D('forget_glass', 0.2, 1, 1)],
    '怕水（水克火）。他一鼓起脸就是蓄力：先举护盾；二阶段会叫来火羽鸟', 'boss'),
];

const battles = [
  battle('h_b1', '村口的火星精', [['cinder_sprite', 'cinder_sprite']], 22, { items: { potion_l: 2 } }),
  battle('h_b2', '河床上的旱地龟', [['crack_turtle', 'dust_mole']], 22, { items: { reroll_stone: 2 } }),
  battle('h_b3', '昆仑白虎', [['kunlun_tiger']], 22, { items: { forge_stone: 3 }, equip: ['sunset_sword'] }),
  battle('h_b4', '太阳边的火羽鸟', [['flame_bird', 'heat_mirage']], 23, { items: { ether_l: 1 } }),
  battle('h_b5', '假月亮和雷云牛', [['heat_mirage', 'storm_ox']], 23, { items: { reroll_stone: 3 } }),
  battle('h_b6', '田里的干渴蝙蝠', [['thirst_bat', 'dust_mole']], 23, { items: { potion_l: 3 } }),
  battle('h_b7', '金乌', [['gold_crow', 'flame_bird']], 24, { items: { forge_stone: 3 } }),
  bossBattle('h_boss', 'Boss：太阳大哥', [['big_sun']], 24, { equip: ['sunset_sword'], items: { evo_stone: 1, forget_glass: 1 } }),
  field('hf_village', '干裂的村口', [['cinder_sprite', 'crack_turtle']], 22, 'h1'),
  field('hf_river', '没有水的河床', [['crack_turtle', 'dust_mole']], 22, 'h2'),
  field('hf_sky', '热热的天边', [['flame_bird', 'heat_mirage'], ['storm_ox']], 23, 'h5'),
  field('hf_field', '旱地田野', [['thirst_bat', 'storm_ox']], 24, 'h7'),
];

const npcs = [
  { id: 'houyi', name: '后羿', emoji: '🏹', role: '伙伴 · 力气最大的神箭手', shop: [], knot: 'npc_houyi', companion: 1 },
  { id: 'change_e', name: '嫦娥', emoji: '🌙', role: '伙伴 · 后羿的妻子，聪明又温柔', shop: [], knot: 'npc_change_e', companion: 1 },
  { id: 'herb_auntie', name: '草药大婶', emoji: '👩‍🌾', role: '草药铺 · 卖药水', shop: ['potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'revive_bell', 'rainbow_potion', 'life_gourd'], knot: 'npc_herb_auntie', companion: 0 },
  { id: 'bow_smith', name: '做弓的爷爷', emoji: '👴', role: '弓箭铺 · 做装备', shop: ['equip:red_bow', 'equip:jade_knife', 'equip:sky_hammer', 'equip:sunset_sword'], knot: 'npc_bow_smith', companion: 0 },
  { id: 'mountain_sage', name: '昆仑山神', emoji: '🏔️', role: '守着神弓的山神（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'sun_boy', name: '太阳大哥', emoji: '🌞', role: '最大、最倔的那个太阳（只在故事里）', shop: [], knot: '', companion: 0 },
  { id: 'moon_rabbit', name: '小玉兔', emoji: '🐇', role: '嫦娥身边的小兔子（只在故事里）', shop: [], knot: '', companion: 0 },
];

const quests = [
  { id: 'q_houyi_sprites', type: 'side', giver: 'houyi', title: '满地的火星', desc: '后羿说：火星精把村口的草都点着了！打退 5 只火星精吧。', goal: { kind: 'kill', target: 'cinder_sprite', n: 5 }, reward: questReward(22), requires: 'chapter:2', bond: { houyi: 30 } },
  { id: 'q_auntie_field', type: 'side', giver: 'herb_auntie', title: '采草药', desc: '草药大婶说：地都干了，草药只长在野外。在野外打赢 5 场战斗吧。', goal: { kind: 'win', target: 'field', n: 5 }, reward: { exp: Math.round(2.6 * 22 * 22 * 1.1), points: 200 }, requires: 'chapter:3', bond: {} },
  { id: 'q_change_level', type: 'side', giver: 'change_e', title: '够得着月亮', desc: '嫦娥说：Ten, nine, eight… 等你到 23 级，就能跟后羿一起把太阳数清楚了。', goal: { kind: 'level', target: '', n: 23 }, reward: questReward(23, 1.1, { items: { potion_l: 3 } }), requires: 'chapter:4', bond: { change_e: 30 } },
  { id: 'q_smith_oxen', type: 'side', giver: 'bow_smith', title: '雷云牛的牛筋', desc: '做弓的爷爷说：雷云牛的角最适合做弓。去打退 3 只雷云牛吧。', goal: { kind: 'kill', target: 'storm_ox', n: 3 }, reward: questReward(23, 1.3, { items: { reroll_stone: 2 } }), requires: 'chapter:6', bond: {} },
  { id: 'q_houyi_bats', type: 'side', giver: 'houyi', title: '偷水的蝙蝠', desc: '后羿说：干渴蝙蝠把井里最后的水都喝光了。打退 4 只干渴蝙蝠吧。', goal: { kind: 'kill', target: 'thirst_bat', n: 4 }, reward: questReward(24, 1.1, { items: { potion_l: 2 } }), requires: 'chapter:7', bond: { houyi: 30 } },
];

const commissions = [
  { id: 'c_sprite', target: 'cinder_sprite', min: 3, max: 5, reward: commissionReward(22) },
  { id: 'c_turtle', target: 'crack_turtle', min: 2, max: 4, reward: commissionReward(22, 1.1) },
  { id: 'c_mirage', target: 'heat_mirage', min: 3, max: 5, reward: commissionReward(23) },
  { id: 'c_ox', target: 'storm_ox', min: 2, max: 4, reward: commissionReward(23, 1.1, { items: { ether: 1 } }) },
  { id: 'c_thirst_bat', target: 'thirst_bat', min: 2, max: 3, reward: commissionReward(24, 1.1, { items: { forge_stone: 1 } }) },
];

const P = (...a) => piece(ID, ...a);
const equipment = [
  P('sun_hat', '遮阳斗笠', '👒', 'head', 22, gear('head', 22, ['def', 'hp'])),
  P('moon_staff', '月牙法杖', '🪄', 'weapon:staff', 22, { ...gear('weapon:staff', 22, ['atk']), dmg_light: 0.06 }),
  P('cloud_robe', '云纹长袍', '🥋', 'body', 22, { ...gear('body', 22, ['def', 'hp']), res_fire: 0.05 }),
  P('red_bow', '红漆神弓', '🏹', 'weapon:bow', 22, { ...gear('weapon:bow', 22, ['atk']), splash_rate: 0.07 }),
  P('star_shoes', '踏星布鞋', '👟', 'feet', 23, gear('feet', 23, ['def', 'spd'])),
  P('jade_knife', '玉柄小刀', '🔪', 'weapon:blade', 23, { ...gear('weapon:blade', 23, ['atk', 'spd']), combo_rate: 0.07 }, { spread: 0.1 }),
  P('sky_hammer', '开天大锤', '🔨', 'weapon:hammer', 23, { ...gear('weapon:hammer', 23, ['atk']), pierce_rate: 0.06 }, { spread: 0.25 }),
  P('sunset_sword', '落日长剑', '🗡️', 'weapon:sword', 23, { ...gear('weapon:sword', 23, ['atk']), crit_rate: 0.05 }),
  P('moon_pendant', '月宫玉佩', '🌕', 'acc', 24, { hp: 190, spd: 2 }, { quality: 'orange', special: { heal_bonus: 0.15, dmg_light: 0.1 },
    lore: '嫦娥送给后羿的玉佩，摸上去凉凉的，像月光。戴上它，回血的本领会更强' }),
];

await writeBook({
  id: ID, title: BOOK, order: 8, meta, chapters, monsters, battles, npcs, quests, commissions, equipment,
  skill: {
    id: 'moonlight', name: '月光', emoji: '🌙', element: 'light', target: 'all', power: 0, mpCost: 22, cooldown: 0,
    effects: [{ kind: 'heal', value: 0.2 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'heal',
    desc: '童话伙伴技能：小玉兔捧起一捧凉凉的月光，全队每个人回复各自体力的 20%',
  },
  pet: {
    id: 'jade_rabbit', name: '小玉兔', emoji: '🐇', element: 'light',
    stats: { hp: 120, atk: 11, def: 8, spd: 13 }, growth: { hp: 28, atk: 2.9, def: 2.3, spd: 0.8 },
    passive: { res_fire: 0.15, heal_bonus: 0.1 }, skill: 'moonlight', require: null, art: '',
    desc: '童话伙伴：讲完《后羿射日》的故事后，嫦娥身边的小玉兔要跟你去冒险。她捣的月光药，什么伤都能治好一点',
  },
  set: {
    id: 'sunshot_set', name: '射日套', emoji: '🏹', pieces: ['sun_hat', 'cloud_robe', 'star_shoes', 'moon_staff'],
    bonus: { 2: { def: 3 }, 3: { hp: 180 }, 4: { atk: 7, res_fire: 0.1 } }, desc: '穿上它，再毒的太阳也晒不着你',
  },
  evoNames: {
    cinder_sprite: ['火花精', '烈焰星灵'], crack_turtle: ['石甲龟', '大地玄龟'], dust_mole: ['沙土鼹鼠', '地心鼹王'],
    heat_mirage: ['彩虹蜃精', '海市蜃楼灵'], flame_bird: ['赤羽鸟', '朱雀火鸟'], storm_ox: ['雷角牛', '天雷神牛'],
    thirst_bat: ['夜影蝙蝠', '月夜蝠王'], kunlun_tiger: ['雪山白虎', '昆仑虎王'], gold_crow: ['日光金乌', '三足金乌王'],
    big_sun: ['晨光太阳', '金色日轮'], jade_rabbit: ['月光玉兔', '月宫玉兔'],
  },
});
