// Idempotent source patch, GDD §8.1 宠物辅助技能 (2026-12-11): a pet's shield and heal were a share of the receiver's
// max HP, so late in the game (a hero with thousands of HP from gear) they grew far too strong. Now each one is a fixed
// amount: flat + perLevel × the pet's level + ratio × one of the pet's own stats (battle/support.ts supportAmount).
// Different skills lean on different stats: 魔力 (mp) for the magic ones, 体力 (hp) for the hardy ones, 防御 for 砖墙.
// `value` stays (the old share) only for reference; it is no longer read once `stat` is set.
// usage: node tools/content/patch-pet-support-flat.mjs [path-to-common.xlsx]
import ExcelJS from 'exceljs';

const path = process.argv[2] ?? 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value ?? '').trim(); }); return h; };

// per skill, per effect kind: { stat, flat, perLevel, ratio } — tuned so a level-10 pet gives about what the old share
// gave a level-10 hero, while at level 50 it is roughly half of the old share of a geared hero
const F = (stat, flat, perLevel, ratio) => ({ stat, flat, perLevel, ratio });
const PLAN = {
  mist_veil: { shield: F('mp', 20, 4, 1.5), desc: '宠物技能：给一个队友披上雾纱护盾（随宠物等级和魔力变厚）' },
  grandma_cake: { heal: F('mp', 20, 4, 1.2), shield: F('hp', 5, 1, 0.06),
    desc: '童话伙伴技能：从篮子里拿出蛋糕，给一个队友回血，再加一层小护盾（随宠物等级和魔力变多）' },
  brick_wall: { shield: F('def', 20, 4, 2), heal: F('hp', 5, 1, 0.04),
    desc: '童话伙伴技能：一块砖、再一块砖，砌起一面砖墙，给一个队友加一层厚厚的护盾，再回一点血（随宠物等级和防御变厚）' },
  golden_egg: { heal: F('mp', 25, 4, 1.4), shield: F('hp', 5, 1, 0.04),
    desc: '童话伙伴技能：金蛋母鸡下一枚暖暖的金蛋，给一个队友回血，再加一层小护盾（随宠物等级和魔力变多）' },
  white_feather: { shield: F('hp', 10, 2, 0.15),
    desc: '童话伙伴技能：小天鹅张开雪白的翅膀，给全队每个人一层护盾，挡两回合（随宠物等级和体力变厚）' },
  moonlight: { heal: F('mp', 20, 3, 1),
    desc: '童话伙伴技能：小玉兔捧起一捧凉凉的月光，全队每个人回血（随宠物等级和魔力变多）' },
  p_earth2: { shield: F('hp', 5, 1, 0.03) },
  p_earth3: { shield: F('hp', 8, 1.5, 0.05) },
};

const sk = wb.getWorksheet('skills'), sh = head(sk);
const col = name => { const i = sh.indexOf(name); if (i < 0) throw new Error('skills: no column ' + name); return i; };
const [cId, cFx, cDesc] = ['id', 'effects{}', 'desc'].map(col);
let n = 0;
sk.eachRow((r, i) => {
  if (i === 1) return;
  const plan = PLAN[String(r.getCell(cId).value ?? '')];
  if (!plan) return;
  const fx = JSON.parse(String(r.getCell(cFx).value || '[]'));
  for (const e of fx) if (plan[e.kind]) Object.assign(e, plan[e.kind]);
  r.getCell(cFx).value = JSON.stringify(fx);
  if (plan.desc) r.getCell(cDesc).value = plan.desc;
  n++;
});
if (n !== Object.keys(PLAN).length) throw new Error(`patched ${n} of ${Object.keys(PLAN).length} skills`);
await wb.xlsx.writeFile(path);
console.log(`pet support skills: ${n} now give fixed amounts`);
