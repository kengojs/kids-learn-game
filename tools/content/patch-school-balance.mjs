// 体系平衡（2026-12-12，用户：「做平衡体系」，GDD §5.9 / §6.1 / §5.5）。剧情模拟（tools/balance/story-sim.ts）里满装满加点的法师
// 16–30 级只有战士 55–65% 的输出：
// 1. 加点：攻击点给 物理攻击 +2，魔力点只给 魔法攻击 +1（和 魔力 +4），18 级法师魔攻 246 对战士物攻 345，而 350–560 点魔力
//    根本用不完（技能 7–22 魔）。魔力点改成 魔力 +2、魔法攻击 +2：每点和攻击点一样给 2 点本职攻击。宠物的魔力点用同一张表
//    （points.ts petPointGain），一起变。已经加的点保留，只是每点给的不一样。
// 2. 20 级起法师二级群攻威力 1.4（全体）对战士二级 2.0（打两个），两只怪时只有战士的 70%；按四级的比例（2.55 / 3.2 ≈ 0.8）
//    改成 MAGE_TIER2。
// 3. 首领抗控：打首领时控制和持续伤害的体系（锤、雷、水、火）通过率 64–68%，没有的（剑、刀、弓、土、风）21–43%——眩晕让首领
//    整回合不动，灼烧按首领最大血量扣（首领血越厚越占便宜）。配置 BOSS_CONTROL：对首领眩晕几率 × stunChance，灼烧 × burnMul，
//    降攻 × atkDownMul（水系降攻打首领几乎一直挂着，通过率 64%）（battle.ts useSkill）。
// 4. 风系只有暴击、没有别的特效：四级的暴击加成 × WIND_CRIT（0.25 / 0.2 / 0.35 / 0.3 → 0.5 / 0.4 / 0.7 / 0.6）。
// Safe to run twice.  usage: node tools/content/patch-school-balance.mjs   (then npm run content)
import ExcelJS from 'exceljs';

export const MP_POINT = { mp: 2, matk: 2 };
export const MAGE_TIER2 = 1.6;
export const BOSS_CONTROL = { stunChance: 0.5, burnMul: 0.5, atkDownMul: 0.5 };
export const WIND_CRIT = { 1: 0.5, 2: 0.4, 3: 0.7, 4: 0.6 };
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
let row = null;
wb.getWorksheet('config').eachRow((r, i) => { if (i > 1 && r.getCell(1).value === 'heroPointStats') row = r; });
if (!row) throw new Error('config: no heroPointStats');
const points = JSON.parse(String(row.getCell(2).value));
points.mp = MP_POINT;
row.getCell(2).value = JSON.stringify(points);

const sk = wb.getWorksheet('skills'), h = [];
sk.getRow(1).eachCell((c, i) => { h[i] = String(c.value ?? '').trim(); });
const [cPow, cCls, cTier, cFx, cSchool] = ['power', 'cls', 'tier', 'effects{}', 'school'].map(n => h.indexOf(n));
let n = 0;
sk.eachRow((r, i) => {
  if (i === 1 || r.getCell(cCls).value !== 'mage') return;
  const tier = Number(r.getCell(cTier).value);
  if (tier === 2) { r.getCell(cPow).value = MAGE_TIER2; n++; }
  if (r.getCell(cSchool).value === 'wind' && WIND_CRIT[tier]) {
    const fx = JSON.parse(String(r.getCell(cFx).value || '[]')).map(e => (e.kind === 'crit' ? { ...e, value: WIND_CRIT[tier] } : e));
    r.getCell(cFx).value = JSON.stringify(fx);
  }
});
let bc = null;
wb.getWorksheet('config').eachRow((r, i) => { if (i > 1 && r.getCell(1).value === 'bossControl') bc = r; });
(bc ?? wb.getWorksheet('config').addRow(['bossControl'])).getCell(2).value = JSON.stringify(BOSS_CONTROL);
await wb.xlsx.writeFile(path);
console.log('heroPointStats.mp =', JSON.stringify(MP_POINT), `· mage tier 2 power ${MAGE_TIER2} (${n} skills) · bossControl ${JSON.stringify(BOSS_CONTROL)} · wind crit ${JSON.stringify(WIND_CRIT)}`);
