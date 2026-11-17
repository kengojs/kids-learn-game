// One-time migration: turn the prototype's content/unit1-farm.json into the Excel workbook
// content-src/unit1-farm.xlsx that designers edit from now on. Story and dialogue text moved
// to content-src/unit1-farm.ink, so story/dialog steps here only name an Ink knot.
// Usage: node tools/seed-xlsx.mjs   (refuses to overwrite an existing workbook unless --force)
// This writes the v1 workbook; run tools/upgrade-xlsx-v2.mjs afterwards for the battle/level/fusion/shop sheets.
import ExcelJS from 'exceljs';
import { readFileSync, existsSync } from 'node:fs';

const OUT = 'content-src/unit1-farm.xlsx';
if (existsSync(OUT) && !process.argv.includes('--force')) {
  console.error(`${OUT} already exists; pass --force to overwrite it`);
  process.exit(1);
}
const u = JSON.parse(readFileSync('../content/unit1-farm.json', 'utf8'));
const wb = new ExcelJS.Workbook();

function sheet(name, columns, rows, note) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map(c => ({ header: c, key: c, width: Math.max(12, c.length + 4) }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3C4' } };
  rows.forEach(r => ws.addRow(r));
  if (note) ws.getCell('A1').note = note;
}
const kv = obj => Object.entries(obj).map(([key, value]) => ({ key, value }));

sheet('unit', ['key', 'value'], kv({
  id: u.id, title: u.title, subtitle: u.subtitle, ink: 'unit1-farm.ink',
  'voice.narrator': u.voices.narrator, 'voice.farmer': u.voices.farmer,
}), '单元基本信息。voice.<角色> = Kokoro 音色');

sheet('words', ['word', 'art', 'zh', 'sound', 'intro'],
  Object.entries(u.words).map(([word, w]) => ({ word, ...w })), '单词表：art 用表情字符，会自动换成插画');

const skillOf = { cat: 'tickle', dog: 'fetch', duck: 'umbrella', pig: 'sunsong', cow: 'milk' };
sheet('pets', ['word', 'name', 'unlockLevel', 'skill', 'sprite', 'frameW', 'frameH', 'idleFrames', 'form'],
  u.pets.map(p => ({ word: p.word, name: p.name, unlockLevel: p.unlockLevel + 1, skill: skillOf[p.word] })),
  'unlockLevel 从 1 开始数。form = 第一形态（forms 表的 id，也就是 content-src/spine/ 下的文件夹名）；留空 = 用插画。sprite 列是旧的序列帧方式');

sheet('forms', ['id', 'name', 'zh', 'evolvesTo', 'skin', 'scale', 'idle', 'happy', 'attack', 'hit'], [],
  '每行一个 Spine 角色。id = content-src/spine/ 下的文件夹名（里面放 .json 或 .skel + .atlas + .png，用 Spine 4.3 导出）。name 留空 = 用文件夹名。evolvesTo = 进化后的形态 id，留空 = 最终形态。idle/happy/attack/hit 填动画名，留空会按名字自动猜。');

sheet('stages', ['stage', 'title', 'prefix', 'cost', 'memory'],
  u.petStages.map((s, i) => ({ stage: i, title: s.title, prefix: s.prefix, cost: s.cost, memory: s.box })),
  '进化阶段：cost = 需要的星尘，memory = 需要的记忆等级（见 memory 表）');

sheet('skills', ['id', 'name', 'zh', 'icon', 'effect', 'value', 'desc'], [
  { id: 'tickle', name: 'Tickle', zh: '挠痒痒', icon: 'feather', effect: 'boost', value: 2.5, desc: '笑容 ×2.5' },
  { id: 'fetch', name: 'Fetch', zh: '叼球', icon: 'tennis-ball', effect: 'combo', value: 2, desc: '笑容 ×2，连击 +2' },
  { id: 'umbrella', name: 'Umbrella', zh: '小雨伞', icon: 'umbrella', effect: 'shield', value: 2, desc: '笑容 ×2，挡住下一场雨' },
  { id: 'sunsong', name: 'Sun Song', zh: '阳光歌', icon: 'sing', effect: 'heal', value: 2, desc: '笑容 ×2，找回 1 个阳光' },
  { id: 'milk', name: 'Milk Power', zh: '牛奶能量', icon: 'milk-carton', effect: 'boost', value: 3, desc: '笑容 ×3' },
], '本命技能：题目正好是这只宠物的名字时触发。effect: boost / combo / shield / heal。icon = content-src/icons 下的文件名');

sheet('memory', ['level', 'minStability', 'label'], [
  { level: 1, minStability: 0, label: '刚认识' }, { level: 2, minStability: 3, label: '有点印象' },
  { level: 3, minStability: 8, label: '记住了' }, { level: 4, minStability: 20, label: '记得很牢' },
  { level: 5, minStability: 40, label: '忘不掉' },
], '记忆等级 = FSRS 稳定度（天）达到的门槛');

sheet('review', ['key', 'value'], kv({
  desiredRetention: 0.9, maximumIntervalDays: 45, firstReviewAfterDays: 1,
  dustDue: u.review.dustDue, dustPractice: u.review.dustPractice, maxWords: u.review.maxWords,
}), '复习参数：desiredRetention 越高复习越频繁');

sheet('levels', ['level', 'title', 'zh', 'icon'],
  u.levels.map((l, i) => ({ level: i + 1, title: l.title, zh: l.zh, icon: l.icon })));

const inkKnots = ['intro', 'barn', 'sleeping', 'tell_friends', 'farmer_question', 'farmer_quiz', 'duck_home'];
let storyN = 0;
const steps = [];
u.levels.forEach((l, i) => l.steps.forEach(s => {
  const row = { level: i + 1, type: s.type };
  if (s.type === 'story' || s.type === 'dialog') row.ink = inkKnots[storyN++];
  if (s.type === 'doors') row.words = s.hidden.join(' ');
  if (s.type === 'listen') { row.word = s.answer; row.options = s.options.join(' '); }
  if (s.type === 'catch') { row.words = s.rounds.join(' '); row.options = s.pool.join(' '); }
  if (s.type === 'match') row.words = s.words.join(' ');
  if (s.type === 'spell') { row.word = s.word; row.extra = s.extra; }
  if (s.type === 'order') { row.words = s.words.join(' '); row.zh = s.zh; row.art = s.art; }
  if (s.type === 'speak') { row.word = s.word; row.en = s.en; }
  steps.push(row);
}));
sheet('steps', ['level', 'type', 'ink', 'word', 'options', 'words', 'extra', 'en', 'zh', 'art'], steps,
  '每行一步。列表用空格分隔。story/dialog 只填 ink 节点名，台词写在 .ink 文件里');

const b = u.boss;
sheet('boss', ['key', 'value'], kv({
  id: b.id, name: b.name, zh: b.zh, unlockLevel: b.unlockLevel + 1, story: b.story,
  smile: b.smile, suns: b.suns, teamSize: b.teamSize, phase2At: b.phase2At,
  'power.0': b.power[0], 'power.1': b.power[1], 'power.2': b.power[2],
  homeBonus: b.homeBonus, comboStep: b.comboStep, comboMax: b.comboMax,
  'reward.daily': b.reward.daily, 'reward.repeat': b.reward.repeat,
  ...Object.fromEntries(Object.entries(b.lines).map(([k, v]) => ['line.' + k, v])),
}), 'Boss 参数。power.<阶段> = 各进化阶段的逗乐力。homeBonus 已由 skills 表取代，仅作没有技能时的默认倍数');

await wb.xlsx.writeFile(OUT);
console.log('wrote', OUT);
