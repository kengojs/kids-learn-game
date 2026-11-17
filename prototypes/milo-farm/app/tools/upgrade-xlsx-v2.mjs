// One-time upgrade of content-src/<unit>.xlsx to the v2 game: turn-based battles with types and moves,
// pet levels and XP, fusion recipes, a coin shop, zones with wild pets and gym trainers.
// - adds the sheets types, moves, learnset, growth, items, recipes, zones, trainers (seeded with starter content)
// - adds columns type/hp/atk/def/words/art to pets and the two fusion pets, level to stages
// - removes the sheets skills and boss (the old smile-meter boss became the trainer "grumbo")
// Usage: node tools/upgrade-xlsx-v2.mjs [unit]   (does nothing if the workbook already has a moves sheet)
import ExcelJS from 'exceljs';

const FILE = `content-src/${process.argv[2] || 'unit1-farm'}.xlsx`;
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(FILE);
if (wb.getWorksheet('moves')) { console.log(`${FILE} is already v2`); process.exit(0); }

const style = ws => { ws.getRow(1).font = { bold: true }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3C4' } }; };
function sheet(name, columns, rows, note) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map(c => ({ header: c, key: c, width: Math.max(12, c.length + 6) }));
  style(ws);
  rows.forEach(r => ws.addRow(r));
  if (note) ws.getCell('A1').note = note;
  return ws;
}
const kv = obj => Object.entries(obj).map(([key, value]) => ({ key, value }));
const rowsOf = ws => { const head = ws.getRow(1).values; const out = []; ws.eachRow((r, i) => { if (i > 1) out.push({ row: r, get: k => r.getCell(head.indexOf(k)).value }); }); return out; };
function addColumns(ws, cols) {
  const head = ws.getRow(1).values;
  cols.forEach(c => { if (!head.includes(c)) { const n = ws.getRow(1).values.length; ws.getRow(1).getCell(n).value = c; ws.getColumn(n).width = Math.max(10, c.length + 4); } });
  style(ws);
  const h = ws.getRow(1).values;
  return (row, col, v) => { row.getCell(h.indexOf(col)).value = v; };
}

/* boss lines move to the grumbo trainer */
const boss = {};
wb.getWorksheet('boss')?.eachRow((r, i) => { if (i > 1) boss[r.getCell(1).value] = r.getCell(2).value; });

sheet('types', ['id', 'zh', 'color', 'emoji', 'strong', 'weak'], [
  { id: 'normal', zh: '普通', color: '#9a948c', emoji: '⚪' },
  { id: 'grass', zh: '草', color: '#3fae5a', emoji: '🍃', strong: 'water', weak: 'fire' },
  { id: 'fire', zh: '火', color: '#e5533d', emoji: '🔥', strong: 'grass', weak: 'water' },
  { id: 'water', zh: '水', color: '#2f7fc6', emoji: '💧', strong: 'fire', weak: 'grass' },
  { id: 'electric', zh: '电', color: '#e8a800', emoji: '⚡', strong: 'water', weak: 'grass' },
], '属性。strong = 打这些属性效果拔群；weak = 打这些属性效果不好（倍数在 growth 表）');

sheet('moves', ['id', 'name', 'zh', 'type', 'power', 'effect', 'value', 'emoji', 'icon', 'desc'], [
  { id: 'tackle', name: 'Tackle', zh: '撞一撞', type: 'normal', power: 35, emoji: '💥' },
  { id: 'scratch', name: 'Scratch', zh: '抓一抓', type: 'normal', power: 40, emoji: '🐾' },
  { id: 'stomp', name: 'Stomp', zh: '重重踩', type: 'normal', power: 65, emoji: '🦶' },
  { id: 'spark', name: 'Spark', zh: '小火花', type: 'electric', power: 45, emoji: '⚡' },
  { id: 'thunder', name: 'Thunder', zh: '大雷电', type: 'electric', power: 70, emoji: '🌩️' },
  { id: 'ember', name: 'Ember', zh: '小火苗', type: 'fire', power: 45, emoji: '🔥' },
  { id: 'flame', name: 'Flame', zh: '大火球', type: 'fire', power: 70, emoji: '☄️' },
  { id: 'bubble', name: 'Bubble', zh: '泡泡', type: 'water', power: 45, emoji: '🫧' },
  { id: 'splash', name: 'Big Wave', zh: '大浪花', type: 'water', power: 70, emoji: '🌊' },
  { id: 'leaf', name: 'Leaf', zh: '飞叶', type: 'grass', power: 45, emoji: '🍃' },
  { id: 'vine', name: 'Vine', zh: '藤鞭', type: 'grass', power: 70, emoji: '🌱' },
  { id: 'tickle', name: 'Tickle', zh: '挠痒痒', type: 'normal', power: 25, effect: 'boost', value: 2, icon: 'feather', desc: '下一次攻击 ×2' },
  { id: 'fetch', name: 'Fetch', zh: '叼球', type: 'fire', power: 40, effect: 'combo', value: 2, icon: 'tennis-ball', desc: '连对 +2' },
  { id: 'umbrella', name: 'Umbrella', zh: '小雨伞', type: 'water', power: 25, effect: 'shield', value: 1, icon: 'umbrella', desc: '挡住下一次攻击' },
  { id: 'sunsong', name: 'Sun Song', zh: '阳光歌', type: 'grass', power: 20, effect: 'heal', value: 0.35, icon: 'sing', desc: '回复 35% 体力' },
  { id: 'milk', name: 'Milk Power', zh: '牛奶能量', type: 'grass', power: 30, effect: 'heal', value: 0.3, icon: 'milk-carton', desc: '回复 30% 体力' },
], '招式。只有答对英语题才会打中。effect: boost（下一击倍数）/ combo（连对加成）/ shield（挡一次）/ heal（回复比例）。icon = content-src/icons 下的图标，留空用 emoji');

const learn = [];
const add = (pet, list) => list.forEach(([level, move]) => learn.push({ pet, level, move }));
add('cat', [[1, 'scratch'], [1, 'tickle'], [5, 'spark'], [9, 'thunder']]);
add('dog', [[1, 'tackle'], [1, 'fetch'], [5, 'ember'], [9, 'flame']]);
add('duck', [[1, 'tackle'], [1, 'umbrella'], [5, 'bubble'], [9, 'splash']]);
add('pig', [[1, 'tackle'], [1, 'sunsong'], [5, 'leaf'], [9, 'vine']]);
add('cow', [[1, 'tackle'], [1, 'milk'], [5, 'leaf'], [9, 'stomp']]);
add('kitpup', [[1, 'spark'], [1, 'fetch'], [1, 'ember'], [10, 'thunder']]);
add('moopig', [[1, 'vine'], [1, 'milk'], [1, 'sunsong'], [10, 'stomp']]);
sheet('learnset', ['pet', 'level', 'move'], learn, '升到这个等级学会这个招式。每只宠物最多带 growth.maxMoves 个，用最新学会的');

sheet('growth', ['key', 'value'], kv({
  startLevel: 3, maxLevel: 30, xpBase: 20, xpStep: 12,
  hpPerLevel: 6, atkPerLevel: 2, defPerLevel: 1.5, stageBonus: 0.1, maxMoves: 4,
  damageScale: 0.4, enemyDamageScale: 0.6, strong: 1.5, weak: 0.67, ownWordBonus: 1.5, comboStep: 0.1, comboMax: 5,
  xpPerEnemyLevel: 6, xpPerReview: 10, xpPerPractice: 3,
  coinsPerStar: 10, coinsPerReview: 2, wildCoins: 10, wildCoinsPerLevel: 2, wildDropChance: 0.25, wildDrop: 'star',
  repeatTrainerShare: 0.25,
}), '成长与战斗参数。升到下一级要 xpBase + xpStep×(等级-1) 经验。伤害 = 威力 × 攻击/防御 × damageScale × 属性 × 连对 × 本命');

sheet('items', ['id', 'name', 'zh', 'kind', 'price', 'value', 'emoji', 'desc'], [
  { id: 'berry', name: 'Berry', zh: '小树莓', kind: 'heal', price: 30, value: 0.4, emoji: '🍓', desc: '对战中回复 40% 体力' },
  { id: 'apple', name: 'Big Apple', zh: '大苹果', kind: 'heal', price: 80, value: 1, emoji: '🍎', desc: '对战中回满体力' },
  { id: 'candy', name: 'XP Candy', zh: '经验糖', kind: 'xp', price: 60, value: 50, emoji: '🍬', desc: '宠物经验 +50' },
  { id: 'star', name: 'Star Piece', zh: '星星碎片', kind: 'material', price: 50, emoji: '⭐', desc: '合成新宠物的材料。野外对战也可能掉落' },
  { id: 'cap', name: 'Cap', zh: '小帽子', kind: 'hat', price: 120, emoji: '🧢', desc: '给宠物戴上' },
  { id: 'bow', name: 'Bow', zh: '蝴蝶结', kind: 'hat', price: 150, emoji: '🎀', desc: '给宠物戴上' },
  { id: 'tophat', name: 'Top Hat', zh: '魔术帽', kind: 'hat', price: 250, emoji: '🎩', desc: '给宠物戴上' },
  { id: 'crown', name: 'Crown', zh: '小皇冠', kind: 'hat', price: 400, emoji: '👑', desc: '给宠物戴上' },
], '商城。只用游戏内金币，金币靠学习和对战获得。kind: heal（对战用，value=回复比例）/ xp（value=经验）/ material（合成材料）/ hat（装扮，只买一次）');

sheet('recipes', ['result', 'a', 'b', 'minLevel', 'coins', 'items', 'level'], [
  { result: 'kitpup', a: 'cat', b: 'dog', minLevel: 6, coins: 100, items: 'star:2', level: 5 },
  { result: 'moopig', a: 'pig', b: 'cow', minLevel: 6, coins: 100, items: 'star:2', level: 5 },
], '合成配方：a 和 b 都达到 minLevel，花掉 coins 和 items（id:数量，空格分隔），得到 result（pets 表里的宠物），从 level 级开始。a 和 b 会保留');

sheet('zones', ['id', 'name', 'zh', 'emoji', 'levels', 'wild', 'wildLevel', 'gym'], [
  { id: 'meadow', name: 'Sunny Meadow', zh: '阳光草地', emoji: '🌻', levels: '1 3', wild: 'cat dog duck', wildLevel: '2 5', gym: 'fred' },
  { id: 'barn', name: 'Windy Barn', zh: '风车谷仓', emoji: '🌾', levels: '4 5', wild: 'pig cow duck dog', wildLevel: '5 9', gym: 'grumbo' },
], '区域：levels = 第几关到第几关；wild = 草丛里会遇到的宠物；wildLevel = 野生宠物等级范围；gym = 道馆训练师。打赢道馆开下一个区域');

sheet('trainers', ['id', 'name', 'zh', 'emoji', 'team', 'coins', 'items', 'intro', 'win', 'lose'], [
  { id: 'fred', name: 'Farmer Fred', zh: '农夫弗雷德', emoji: '👨‍🌾', team: 'dog:4 cat:5', coins: 80, items: 'star:1',
    intro: "Let's have a friendly battle!", win: 'Great job! You are a star!', lose: 'Good try! Practice and come back!' },
  { id: 'grumbo', name: boss.name || 'Grumbo', zh: boss.zh || '坏脾气云', emoji: 'grumbo', team: 'duck:9 pig:10 cow:11', coins: 200, items: 'star:3',
    intro: boss['line.intro'] || 'I am Grumbo!', win: boss['line.thanks'] || 'Thank you!', lose: boss['line.lose'] || 'Ha! Try again!' },
], '训练师（道馆）。emoji = 头像（grumbo 用画好的云）；team = 宠物:等级；coins/items = 首次打赢的奖励，之后再赢按 growth.repeatTrainerShare 比例');

/* pets: types and base stats, plus the two fusion pets */
const pets = wb.getWorksheet('pets');
const set = addColumns(pets, ['type', 'hp', 'atk', 'def', 'words', 'art']);
const base = { cat: ['electric', 44, 13, 10], dog: ['fire', 46, 13, 11], duck: ['water', 48, 11, 12], pig: ['grass', 52, 12, 12], cow: ['grass', 56, 12, 13] };
rowsOf(pets).forEach(({ row, get }) => { const b = base[get('word')]; if (b) ['type', 'hp', 'atk', 'def'].forEach((c, i) => set(row, c, b[i])); });
pets.getCell('A1').note = 'word = 宠物 id（普通宠物就是它代表的单词）。words = 它代表的单词（合成宠物填两个）；art = 没有 Spine 时显示的 emoji。unlockLevel 留空 = 只能合成获得。type/hp/atk/def = 属性和 1 级基础值。form = 第一形态（forms 表）';
const head = pets.getRow(1).values;
const addPet = o => { const r = pets.addRow([]); Object.entries(o).forEach(([k, v]) => { r.getCell(head.indexOf(k)).value = v; }); };
addPet({ word: 'kitpup', name: 'Kitpup', type: 'electric', hp: 54, atk: 15, def: 12, words: 'cat dog', art: '🐱🐶' });
addPet({ word: 'moopig', name: 'Moopig', type: 'grass', hp: 62, atk: 14, def: 14, words: 'pig cow', art: '🐷🐮' });

/* stages: evolution now needs a pet level (and still a memory level); stardust is gone */
const stages = wb.getWorksheet('stages');
const sset = addColumns(stages, ['level']);
rowsOf(stages).forEach(({ row, get }) => sset(row, 'level', [1, 7, 14][get('stage')] ?? 1));
stages.getCell('A1').note = '进化阶段：level = 宠物等级要求，memory = 记忆等级要求（见 memory 表）。cost 列已不用';

['skills', 'boss'].forEach(n => { const ws = wb.getWorksheet(n); if (ws) wb.removeWorksheet(ws.id); });
await wb.xlsx.writeFile(FILE);
console.log(`upgraded ${FILE}: ${wb.worksheets.map(w => w.name).join(', ')}`);
