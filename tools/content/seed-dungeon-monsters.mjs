// Writes the 地宫 monster table (GDD §5.8): sheet `dungeon_monsters` in assets/content-src/common.xlsx.
// Floors 1..FLOORS each get 3 monsters of their own (3 different creatures, 3 different elements), FLOORS × 3 in all,
// every one a creature × element pair that appears only once. Each has one signature skill: the creature decides how it
// hits (heavy / several hits / everyone / armour-piercing / life-draining), the element adds its touch (burn, stun,
// weaken, drain, an extra hit, piercing). No defending, charging or healing: only attacks and skill attacks.
// `desc` is the English line the picture is drawn from (tools/art-gen/gen_dmon.py).
// Stats are not here: the game makes them from the floor's level (src/core/progress/dungeon.ts, config dungeon).
// Safe to run again: the sheet is rewritten; the same seed gives the same table. usage: node tools/content/seed-dungeon-monsters.mjs
import ExcelJS from 'exceljs';
import { makeRng } from '../../src/core/rng.ts';

const FLOORS = 100;
// creature: [id, 中文名, emoji, English look, how it moves/hits (中文 skill word), hit style, stat shape]
const CREATURES = [
  ['bat', '蝙蝠', '🦇', 'a round little bat with big ears and small wings', '翅击', 'multi', 'fast'],
  ['slime', '史莱姆', '🟢', 'a bouncy jelly slime blob with a happy face', '弹跳撞', 'heavy', 'tank'],
  ['beetle', '甲虫', '🪲', 'a chunky horned beetle with a shiny shell', '角顶', 'pierce', 'tank'],
  ['snail', '蜗牛', '🐌', 'a big snail with a swirly shell and long eyestalks', '壳甩', 'heavy', 'tank'],
  ['hedgehog', '刺猬', '🦔', 'a round hedgehog with a coat of spines', '尖刺雨', 'sweep', 'balanced'],
  ['crab', '螃蟹', '🦀', 'a sideways-walking crab with two big pincers', '双钳夹', 'multi', 'tank'],
  ['shroom', '蘑菇怪', '🍄', 'a walking mushroom creature with a big spotted cap and stubby legs', '孢子爆', 'sweep', 'balanced'],
  ['wisp', '鬼火', '👻', 'a floating flame-like wisp spirit with a cute face and a wavy tail', '飘飘撞', 'drain', 'fast'],
  ['gargoyle', '石像鬼', '🗿', 'a small chubby gargoyle with stubby wings and horns', '俯冲', 'heavy', 'tank'],
  ['lizard', '蜥蜴', '🦎', 'a quick lizard standing on two legs with a long curly tail', '甩尾', 'multi', 'fast'],
  ['scorpion', '蝎子', '🦂', 'a cute round scorpion with a curled tail stinger', '毒针', 'pierce', 'strong'],
  ['snake', '蛇', '🐍', 'a coiled snake with big friendly eyes', '缠咬', 'drain', 'fast'],
  ['owl', '猫头鹰', '🦉', 'a round fluffy owl with huge eyes and tufted ears', '夜羽', 'multi', 'balanced'],
  ['turtle', '乌龟', '🐢', 'a sturdy turtle standing on its back legs with a big domed shell', '壳撞', 'heavy', 'tank'],
  ['mole', '鼹鼠', '🐀', 'a chubby mole with big digging claws and tiny round glasses', '钻地爪', 'pierce', 'balanced'],
  ['raccoon', '浣熊', '🦝', 'a mischievous raccoon with a striped tail and a bandit mask', '连环抓', 'multi', 'fast'],
  ['wolfpup', '狼崽', '🐺', 'a fierce little wolf pup with a fluffy tail', '撕咬', 'drain', 'strong'],
  ['bearcub', '熊崽', '🐻', 'a sturdy bear cub standing on two legs with big paws', '熊掌拍', 'heavy', 'strong'],
  ['boar', '野猪', '🐗', 'a stocky boar with little tusks and a bristly back', '野蛮冲', 'heavy', 'strong'],
  ['fawn', '小鹿', '🦌', 'a spotted fawn with little antlers', '鹿角冲', 'pierce', 'fast'],
  ['squirrel', '松鼠', '🐿️', 'a squirrel with a huge bushy tail, holding an acorn', '橡果连投', 'multi', 'fast'],
  ['frog', '青蛙', '🐸', 'a plump frog with a wide grin and long legs', '舌鞭', 'drain', 'balanced'],
  ['bee', '蜜蜂', '🐝', 'a fuzzy round bee with tiny wings and a stinger', '蜂刺', 'pierce', 'fast'],
  ['moth', '飞蛾', '🦋', 'a fluffy moth with big patterned wings', '鳞粉风暴', 'sweep', 'fast'],
  ['spider', '蜘蛛', '🕷️', 'a cute round spider with eight little legs and big eyes', '蛛丝网', 'sweep', 'balanced'],
  ['octopus', '章鱼', '🐙', 'a little octopus walking on its curly tentacles', '八爪连打', 'multi', 'balanced'],
  ['jelly', '水母', '🪼', 'a floating jellyfish with a bell-shaped head and dangling tentacles', '触手缠', 'drain', 'tank'],
  ['penguin', '企鹅', '🐧', 'a round penguin with flippers and a determined look', '滑行撞', 'heavy', 'balanced'],
  ['fox', '狐狸', '🦊', 'a sly fox standing on two legs with a big fluffy tail', '狐尾扫', 'sweep', 'fast'],
  ['monkey', '猴子', '🐒', 'a cheeky monkey with a long curly tail', '乱拳', 'multi', 'fast'],
  ['parrot', '鹦鹉', '🦜', 'a noisy parrot with a big curved beak', '啄击', 'pierce', 'fast'],
  ['puffer', '河豚', '🐡', 'a floating puffed-up round pufferfish with little spikes', '刺球爆', 'sweep', 'tank'],
  ['armadillo', '犰狳', '🛡️', 'an armadillo with banded armour, half rolled up', '滚滚撞', 'heavy', 'tank'],
  ['chameleon', '变色龙', '🦎', 'a chameleon with a curly tail and swivelling eyes', '长舌偷袭', 'pierce', 'fast'],
  ['pumpkin', '南瓜怪', '🎃', 'a walking pumpkin creature with a carved friendly face and vine arms', '藤蔓抽', 'multi', 'tank'],
  ['teapot', '茶壶精', '🫖', 'a living teapot spirit with a lid hat and a spout nose', '沸水喷', 'sweep', 'balanced'],
  ['book', '书本怪', '📕', 'a living old book monster with pages like teeth and a bookmark tongue', '书页刃', 'multi', 'balanced'],
  ['lantern', '灯笼怪', '🏮', 'a floating paper lantern creature with a glowing face', '灯火冲', 'drain', 'balanced'],
  ['mimic', '宝箱怪', '🧰', 'a treasure chest mimic with a cheeky tongue and little legs', '宝箱咬', 'heavy', 'strong'],
  ['pot', '陶罐怪', '🏺', 'a living clay pot creature with handles like little arms', '陶罐砸', 'heavy', 'tank'],
  ['armor', '空盔甲', '⚔️', 'a small empty suit of knight armour moving on its own, glowing eyes in the helmet', '盔甲斩', 'pierce', 'strong'],
  ['dino', '小恐龙', '🦖', 'a baby dinosaur with tiny arms and a big head', '恐龙咬', 'drain', 'strong'],
  ['drake', '幼龙', '🐉', 'a baby dragon with small wings and little horns', '龙息', 'sweep', 'strong'],
  ['griffin', '狮鹫雏', '🦅', 'a baby griffin with an eagle head and a lion body, fluffy wings', '鹰爪', 'multi', 'strong'],
  ['golem', '魔像', '🪨', 'a small blocky golem made of stones with a glowing core', '巨拳', 'heavy', 'tank'],
  ['scarecrow', '稻草人', '🌾', 'a walking scarecrow with a patched hat and straw hands', '稻草乱舞', 'sweep', 'balanced'],
  ['cactus', '仙人掌', '🌵', 'a walking cactus with a flower on top and spiky arms', '仙人刺', 'multi', 'tank'],
  ['sprite', '花精', '🌸', 'a tiny flower sprite with petal wings and a flower hat', '花瓣刃', 'drain', 'fast'],
  ['treant', '树精', '🌳', 'a little walking tree spirit with leafy hair and branch arms', '树枝鞭', 'heavy', 'tank'],
  ['cloud', '云朵怪', '☁️', 'a fluffy grumpy little cloud creature floating in the air', '云团压', 'sweep', 'balanced'],
  ['rabbit', '角兔', '🐇', 'a bunny with a little single horn and strong back legs', '飞踢', 'pierce', 'fast'],
  ['owlbear', '枭熊崽', '🐻', 'a cute baby owlbear with an owl face, feathers and bear paws', '扑抱', 'heavy', 'strong'],
  ['seal', '海豹', '🦭', 'a round seal pup bouncing on its flippers', '鳍拍', 'multi', 'tank'],
  ['yeti', '雪人怪', '⛄', 'a small furry yeti with big feet and a toothy smile', '雪崩拳', 'heavy', 'strong'],
  ['ghostcat', '幽灵猫', '🐈', 'a floating cat spirit with a wispy tail and a little bell collar', '幽爪', 'drain', 'fast'],
  ['kiwi', '奇异鸟', '🐦', 'a round kiwi bird with a long beak and tiny legs', '长喙连啄', 'multi', 'fast'],
];
// element: [中文前缀, skill word, how it looks, rider]
const ELEMENTS = {
  fire: ['火焰', '烈焰', 'made of or covered with warm flames: orange and red colours, flame-tipped tail or crest, glowing embers', 'burn'],
  water: ['水泡', '激流', 'watery: blue and teal colours, glossy water droplets and bubbles around it, smooth markings without any spirals or swirls', 'drain'],
  wind: ['旋风', '旋风', 'airy: pale mint-green and white colours, swirling wind wisps and leaves around it, feathery edges', 'hit'],
  earth: ['岩石', '碎岩', 'rocky: brown and ochre colours, stone armour plates and pebbles on its body, a little moss', 'pierce'],
  thunder: ['雷电', '雷霆', 'electric: bright yellow and violet colours, zigzag lightning markings and little sparks', 'stun'],
  light: ['星光', '圣光', 'holy and sparkly: white and gold colours, a soft glowing halo and twinkling stars around it', 'shine'],
  dark: ['暗影', '暗影', 'shadowy: deep purple and dark blue colours, wispy shadow smoke and softly glowing eyes (still cute, not scary)', 'weaken'],
};
const STYLE_POWER = { heavy: { power: 1.7 }, multi: { power: 1.5, hits: 3 }, sweep: { power: 0.75, all: true }, pierce: { power: 1.3, pierce: 0.5 }, drain: { power: 1.2, drain: 0.5 } };
const SHAPES = {
  tank: { hp: 1.3, atk: 0.85, def: 1.3, spd: 0.8 },
  fast: { hp: 0.85, atk: 1, def: 0.85, spd: 1.3 },
  strong: { hp: 1, atk: 1.2, def: 0.9, spd: 0.95 },
  balanced: { hp: 1, atk: 1, def: 1, spd: 1 },
};
const RIDER_TEXT = { burn: '灼烧', drain: '吸血', hit: '多一击', pierce: '破甲', stun: '击晕', shine: '破甲', weaken: '削弱' };

function skillOf(style, rider, name) {
  const s = { kind: 'skill', name, weight: 2, ...STYLE_POWER[style] };
  if (rider === 'burn') { s.burn = 0.04; s.burnTurns = 2; s.chance = 0.5; }
  if (rider === 'drain') s.drain = Math.max(s.drain ?? 0, 0.4);
  if (rider === 'hit') s.hits = (s.hits ?? 1) + 1;
  if (rider === 'pierce') s.pierce = Math.max(s.pierce ?? 0, 0.3);
  if (rider === 'shine') { s.pierce = Math.max(s.pierce ?? 0, 0.4); s.power = +(s.power + 0.1).toFixed(2); }
  if (rider === 'stun') { s.stun = 0.25; }
  if (rider === 'weaken') { s.weaken = 0.2; }
  return s;
}

// every creature × element pair once, shuffled with a fixed seed; floors take 3 with different creatures and elements
const r = makeRng(20261124);
let pool = r.shuffle(CREATURES.flatMap(c => Object.keys(ELEMENTS).map(e => [c, e])));
const rows = [];
for (let f = 1; f <= FLOORS; f++) {
  const pick = [];
  for (let i = 0; i < pool.length && pick.length < 3; i++) {
    const [c, e] = pool[i];
    if (pick.some(([pc, pe]) => pc[0] === c[0] || pe === e)) continue;
    pick.push(pool[i]); pool.splice(i, 1); i--;
  }
  if (pick.length < 3) throw new Error('ran out of pairs at floor ' + f);
  pick.forEach(([c, e], slot) => {
    const [cid, cname, emoji, look, move, style, shape] = c, [pre, sw, elook, rider] = ELEMENTS[e];
    const skill = skillOf(style, rider, sw + move);
    rows.push({
      id: `dm_${e}_${cid}`, floor: f, slot, name: pre + cname, emoji, element: e, creature: cid,
      shape: SHAPES[shape], intents: [{ kind: 'attack', power: 1, weight: 3 }, skill],
      skill: `${skill.name}：${style === 'sweep' ? '打所有人' : style === 'multi' ? `连打 ${skill.hits} 下` : style === 'heavy' ? '重重一击' : style === 'pierce' ? '无视防御' : '吸血攻击'}${RIDER_TEXT[rider] && !(style === 'drain' && rider === 'drain') ? ' · ' + RIDER_TEXT[rider] : ''}`,
      desc: `${look}, ${elook}.`,
    });
  });
}

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
if (wb.getWorksheet('dungeon_monsters')) wb.removeWorksheet(wb.getWorksheet('dungeon_monsters').id);
const ws = wb.addWorksheet('dungeon_monsters');
ws.addRow(['id', 'floor', 'slot', 'name', 'emoji', 'element', 'creature', 'shape{}', 'intents{}', 'skill', 'desc']);
for (const m of rows) ws.addRow([m.id, m.floor, m.slot, m.name, m.emoji, m.element, m.creature, JSON.stringify(m.shape), JSON.stringify(m.intents), m.skill, m.desc]);
await wb.xlsx.writeFile(path);
console.log('wrote', rows.length, 'dungeon monsters for', FLOORS, 'floors; pairs left', pool.length);
