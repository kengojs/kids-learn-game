// 剧情怪物难度（2026-12-12，用户：「15 级后剧情怪物太简单」，GDD §5.9）。
// 模拟（tools/balance/story-sim.ts）：每场剧情战斗按推荐等级造满装备满加点的勇者，9 个体系各打一遍，答对率 80%；
// 改前 16–30 级全部 100% 通过。用户定的目标：小怪平均 85%、首领平均 50%。
// 做法：每本书的小怪一个系数 mob（血量和攻击都 ×mob）；首领的攻击 ×bossAtk（= max(首领系数, mob)，首领每下不比小弟轻），
// 血量 ×boss；防御、速度、抗性不变。系数由 tests/unit/story-balance.tune.test.ts 二分搜索得到。
// 每只怪物的 storyMul{} 列记下用的系数，地宫借首领时除掉（src/core/progress/dungeon.ts unStory）。
// 第一次运行时把原始 stats 存进 tools/content/story-balance.json 的 base；以后每次都从原值乘系数，所以可以重复运行、改了系数再运行。
// bossNoRes（story-balance.json）：这些书的首领不带元素抗性（2026-12-12 用户要求；原值存在 base 的 "书/怪#res"）。
// usage: node tools/content/patch-story-balance.mjs   (then npm run content)
import ExcelJS from 'exceljs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

// tools/content/story-balance.json: { factors: book → { mob: 小怪血量和攻击的 k, boss: 首领血量的 k, bossAtk: 首领攻击的 k },
//                                     base: "book/monster" → 原始 stats（第一次运行时写入） }
const FILE = 'tools/content/story-balance.json';
const data = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { factors: {}, base: {} };
const base = data.base ??= {};

for (const [id, f] of Object.entries(data.factors)) {
  const path = `assets/content-src/regions/${id}/region.xlsx`, wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet('monsters'), head = {};
  ws.getRow(1).eachCell((c, i) => { head[String(c.value).trim()] = i; });
  // storyMul{}: the multipliers used, so the 地宫 can take them off again when it borrows a boss (dungeon.ts unStory)
  if (!head['storyMul{}']) { head['storyMul{}'] = ws.getRow(1).cellCount + 1; ws.getRow(1).getCell(head['storyMul{}']).value = 'storyMul{}'; }
  let n = 0;
  ws.eachRow((row, r) => {
    if (r === 1) return;
    const mid = String(row.getCell(head.id).value ?? '').trim();
    if (!mid) return;
    const key = `${id}/${mid}`, cell = row.getCell(head['stats{}']);
    base[key] ??= JSON.parse(String(cell.value));
    const o = base[key], boss = String(row.getCell(head.boss).value ?? '').trim().toLowerCase();
    const isBoss = ['1', 'true', 'yes', 'y', '是'].includes(boss);
    const kHp = isBoss ? f.boss : f.mob, kAtk = isBoss ? f.bossAtk : f.mob;
    cell.value = JSON.stringify({ ...o, hp: Math.round(o.hp * kHp), atk: Math.round(o.atk * kAtk) });
    // 2026-12-12 用户：「剧情怪 boss 先不要加抗性」— a boss of these books has no element resistance (the original is kept in base)
    const resCell = row.getCell(head['res{}']);
    base[`${key}#res`] ??= resCell.value ? JSON.parse(String(resCell.value)) : {};
    // f.keepRes (books 3–5, 2026-12-15): only their boss is made harder, and it keeps its resistance
    resCell.value = JSON.stringify(isBoss && data.bossNoRes && !f.keepRes ? {} : base[`${key}#res`]);
    row.getCell(head['storyMul{}']).value = JSON.stringify({ hp: kHp, atk: kAtk });
    n++;
  });
  await wb.xlsx.writeFile(path);
  console.log(`${id}: ${n} monsters (小怪 ×${f.mob}, 首领血量 ×${f.boss} 攻击 ×${f.bossAtk})`);
}
writeFileSync(FILE, JSON.stringify(data, null, 1) + '\n');
