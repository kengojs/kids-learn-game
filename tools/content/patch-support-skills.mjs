// 2026-12-12 用户要求：人物技能增加辅助系（每系 4 级，沿用 10 / 20 / 30 / 40 级解锁）：
//   昏睡（让敌人睡几回合，被攻击会提前醒）、迷惑（让敌人随机攻击场上任何人）、
//   加攻、加速、加防、加抗性（队友 / 全队 buff，逐级变强）。
// 转生以后可以从全部系里选 3 个系学习（GDD §5.5 / §11，代码在 src/core/progress/classes.ts）。
// 幂等：技能行已存在时更新目标、耗蓝、效果和说明（target / mpCost / effects{} / desc），skillSchools 里已有的系不重复加。
// usage: node tools/content/patch-support-skills.mjs [xlsx]
import ExcelJS from 'exceljs';

const path = process.argv[2] ?? 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const cell = v => (v && typeof v === 'object' && 'result' in v ? v.result : v);
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(cell(c.value) ?? '').trim(); }); return h; };
const col = (h, name) => { const i = h.indexOf(name); if (i < 0) throw new Error('no column ' + name); return i; };

/* ---------------- 六个辅助系 ---------------- */
const SCHOOLS = [
  { id: 'sleep', name: '昏睡', emoji: '😴', trait: '昏睡：让敌人睡几回合不能行动，被攻击会提前醒' },
  { id: 'confuse', name: '迷惑', emoji: '💫', trait: '迷惑：让敌人分不清敌友，随机攻击场上的任何人' },
  { id: 'atk_buff', name: '加攻', emoji: '🔥', trait: '加攻：1、3 级给一个队友，2、4 级给全队，攻击提高几回合' },
  { id: 'spd_buff', name: '加速', emoji: '💨', trait: '加速：1、3 级给一个队友，2、4 级给全队，速度提高、更快出手' },
  { id: 'def_buff', name: '加防', emoji: '🛡️', trait: '加防：1、3 级给一个队友，2、4 级给全队，防御提高、受伤变少' },
  { id: 'res_buff', name: '加抗性', emoji: '🔮', trait: '加抗性：1、3 级给一个队友，2、4 级给全队，元素抗性提高' },
];

const buff = (kind, value, turns) => [{ kind, value, turns }];
// 2026-12-12 用户要求（分级规则，和战士 / 法师系一样）：1 级单体、2 级全体、3 级单体（更强）、4 级全体（更强）。
// 昏睡：睡 2 / 2 / 3 / 3 回合不能行动，被攻击会提前醒；命中 70% / 60% / 90% / 80%（每个目标单独判）。
// 迷惑：2 / 2 / 3 / 3 回合；命中 50% / 45% / 75% / 70%。
// 加攻 / 加速 / 加防 / 加抗性：1、3 级给一个队友，2、4 级给全队。
const SKILLS = [
  // 昏睡
  ['sleep1', '打盹术', '😴', 'single', 10, [{ kind: 'sleep', value: 1, turns: 2, chance: 0.7 }], 10, 100, 1, '昏睡 1 级：70% 让一个敌人睡 2 回合，被攻击会醒'],
  ['sleep2', '沉睡术', '🌙', 'all', 16, [{ kind: 'sleep', value: 1, turns: 2, chance: 0.6 }], 20, 200, 2, '昏睡 2 级：每个敌人 60% 睡 2 回合，被攻击会醒'],
  ['sleep3', '安眠曲', '🎵', 'single', 18, [{ kind: 'sleep', value: 1, turns: 3, chance: 0.9 }], 30, 400, 3, '昏睡 3 级：90% 让一个敌人睡 3 回合，被攻击会醒'],
  ['sleep4', '长眠之歌', '🌌', 'all', 26, [{ kind: 'sleep', value: 1, turns: 3, chance: 0.8 }, { kind: 'atkDown', value: 0.2, turns: 2 }], 40, 700, 4, '昏睡 4 级：每个敌人 80% 睡 3 回合（被攻击会醒），攻击也降低'],
  // 迷惑
  ['confuse1', '迷魂咒', '💫', 'single', 12, [{ kind: 'confuse', value: 1, turns: 2, chance: 0.5 }], 10, 100, 1, '迷惑 1 级：50% 让一个敌人分不清敌友 2 回合，随机攻击场上任何人'],
  ['confuse2', '乱心咒', '🌀', 'all', 18, [{ kind: 'confuse', value: 1, turns: 2, chance: 0.45 }], 20, 200, 2, '迷惑 2 级：每个敌人 45% 分不清敌友 2 回合'],
  ['confuse3', '迷心雾', '🌫️', 'single', 20, [{ kind: 'confuse', value: 1, turns: 3, chance: 0.75 }], 30, 400, 3, '迷惑 3 级：75% 让一个敌人分不清敌友 3 回合'],
  ['confuse4', '大混乱', '🎭', 'all', 28, [{ kind: 'confuse', value: 1, turns: 3, chance: 0.7 }], 40, 700, 4, '迷惑 4 级：每个敌人 70% 分不清敌友 3 回合'],
  // 加攻
  ['atk_buff1', '战意', '🔥', 'ally', 8, buff('atkUp', 0.15, 2), 10, 100, 1, '加攻 1 级：一个队友攻击提高 15%，2 回合'],
  ['atk_buff2', '鼓舞', '📣', 'all', 12, buff('atkUp', 0.25, 2), 20, 200, 2, '加攻 2 级：全队攻击提高 25%，2 回合'],
  ['atk_buff3', '狂热', '⚔️', 'ally', 18, buff('atkUp', 0.4, 3), 30, 400, 3, '加攻 3 级：一个队友攻击提高 40%，3 回合'],
  ['atk_buff4', '战神之歌', '🏆', 'all', 24, buff('atkUp', 0.6, 3), 40, 700, 4, '加攻 4 级：全队攻击提高 60%，3 回合'],
  // 加速
  ['spd_buff1', '轻身', '🍃', 'ally', 8, buff('spdUp', 0.15, 2), 10, 100, 1, '加速 1 级：一个队友速度提高 15%，2 回合'],
  ['spd_buff2', '疾行', '💨', 'all', 12, buff('spdUp', 0.25, 2), 20, 200, 2, '加速 2 级：全队速度提高 25%，2 回合'],
  ['spd_buff3', '风驰', '🌪️', 'ally', 18, buff('spdUp', 0.35, 2), 30, 400, 3, '加速 3 级：一个队友速度提高 35%，2 回合'],
  ['spd_buff4', '追风', '✨', 'all', 24, buff('spdUp', 0.5, 3), 40, 700, 4, '加速 4 级：全队速度提高 50%，3 回合'],
  // 加防
  ['def_buff1', '护身', '🛡️', 'ally', 8, buff('defUp', 0.2, 2), 10, 100, 1, '加防 1 级：一个队友防御提高 20%，2 回合'],
  ['def_buff2', '铁壁', '🔰', 'all', 12, buff('defUp', 0.35, 2), 20, 200, 2, '加防 2 级：全队防御提高 35%，2 回合'],
  ['def_buff3', '铜墙', '🧱', 'ally', 18, buff('defUp', 0.5, 3), 30, 400, 3, '加防 3 级：一个队友防御提高 50%，3 回合'],
  ['def_buff4', '不动如山', '🏔️', 'all', 24, buff('defUp', 0.7, 3), 40, 700, 4, '加防 4 级：全队防御提高 70%，3 回合'],
  // 加抗性
  ['res_buff1', '抗性祝福', '🌟', 'ally', 8, buff('resUp', 0.1, 2), 10, 100, 1, '加抗性 1 级：一个队友元素抗性提高 10%，2 回合'],
  ['res_buff2', '元素屏障', '🔮', 'all', 12, buff('resUp', 0.2, 2), 20, 200, 2, '加抗性 2 级：全队元素抗性提高 20%，2 回合'],
  ['res_buff3', '万法不侵', '🛡️', 'ally', 18, buff('resUp', 0.3, 3), 30, 400, 3, '加抗性 3 级：一个队友元素抗性提高 30%，3 回合'],
  ['res_buff4', '五行护体', '🌈', 'all', 24, buff('resUp', 0.4, 3), 40, 700, 4, '加抗性 4 级：全队元素抗性提高 40%，3 回合'],
];
// each school has its own effect (src/ui/skillfx.ts); the tier makes it bigger
const FX = { sleep: 'sk_sleep', confuse: 'sk_confuse', atk_buff: 'buff_atk', spd_buff: 'buff_spd', def_buff: 'buff_def', res_buff: 'buff_res' };

/* ---------------- 写技能表 ---------------- */
const sk = wb.getWorksheet('skills'), h = head(sk);
const idCol = col(h, 'id');
const ids = new Set();
sk.eachRow((r, n) => { if (n > 1) { const id = String(cell(r.getCell(idCol).value) ?? ''); if (id) ids.add(id); } });
let added = 0, updated = 0;
const fxColumn = col(h, 'fx'), fxCol = col(h, 'effects{}'), descCol = col(h, 'desc'), targetCol = col(h, 'target'), mpCol = col(h, 'mpCost');
for (const [id, name, emoji, target, mp, effects, unlock, learn, tier, desc] of SKILLS) {
  if (ids.has(id)) {
    // the row is there: bring its effects and text up to date (hit chances were added later)
    sk.eachRow((r, n) => {
      if (n === 1 || String(cell(r.getCell(idCol).value) ?? '') !== id) return;
      r.getCell(fxCol).value = JSON.stringify(effects); r.getCell(descCol).value = desc;
      r.getCell(targetCol).value = target; r.getCell(mpCol).value = mp;
      r.getCell(fxColumn).value = FX[id.replace(/\d+$/, '')] ?? 'beam'; updated++;
    });
    continue;
  }
  const school = id.replace(/_\d$/, '').replace(/\d+$/, '');
  const row = [];
  const put = (name, value) => { row[col(h, name)] = value; };
  put('id', id); put('name', name); put('emoji', emoji); put('element', 'none'); put('target', target);
  put('power', 0); put('mpCost', mp); put('cooldown', 0); put('effects{}', JSON.stringify(effects));
  put('unlockRank', 'r0'); put('unlockLevel', unlock); put('pointsPerLevel', [80, 100, 120, 150][tier - 1]);
  put('fx', FX[school] ?? 'beam'); put('desc', desc); put('weapon', ''); put('learnPoints', learn);
  put('cls', 'support'); put('school', school); put('tier', tier); put('words', 0);
  sk.addRow(row); ids.add(id); added++;
}
if (added !== SKILLS.length && SKILLS.some(s => !ids.has(s[0]))) throw new Error('some support skills could not be added');

/* ---------------- 写系表（config.skillSchools） ---------------- */
const cfgWs = wb.getWorksheet('config');
let cfgRow = 0;
cfgWs.eachRow((r, n) => { if (n > 1 && String(cell(r.getCell(1).value) ?? '') === 'skillSchools') cfgRow = n; });
if (!cfgRow) throw new Error('config: no skillSchools row');
const schools = JSON.parse(String(cell(cfgWs.getRow(cfgRow).getCell(2).value) ?? '[]'));
const have = new Set(schools.map(s => s.id));
let schoolAdded = 0;
for (const s of SCHOOLS) {
  if (have.has(s.id)) { Object.assign(schools.find(x => x.id === s.id), { name: s.name, emoji: s.emoji, trait: s.trait }); continue; }
  schools.push({ id: s.id, cls: 'support', name: s.name, emoji: s.emoji, weapon: '', element: 'none', trait: s.trait });
  schoolAdded++;
}
cfgWs.getRow(cfgRow).getCell(2).value = JSON.stringify(schools);

await wb.xlsx.writeFile(path);
console.log(`support skills: ${added} skills added, ${updated} updated, ${schoolAdded} schools added (total ${schools.length})`);
