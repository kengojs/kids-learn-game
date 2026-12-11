// 生成 design/pet-roster.md：109 条进化线一行（一阶满值、每级成长、物种成长率、一路学到的技能）。
// 宠物表改了以后跑一次；usage: node tools/content/pet-roster.mjs [xlsx] [out.md]
import ExcelJS from 'exceljs';
import { writeFileSync } from 'node:fs';

const path = process.argv[2] ?? 'assets/content-src/common.xlsx';
const outPath = process.argv[3] ?? 'design/pet-roster.md';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

const cell = v => (v && typeof v === 'object' && 'result' in v ? v.result : v);
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(cell(c.value) ?? '').trim(); }); return h; };
const rowsOf = ws => {
  const h = head(ws), out = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const o = {};
    for (let i = 1; i < h.length; i++) if (h[i]) o[h[i].replace(/(\[\]|\{\})$/, '')] = cell(row.getCell(i).value);
    out.push(o);
  });
  return out;
};

const ROLE = { physical: '物理攻击', magic: '魔法', defense: '防御', hp: '血量', support: '辅助' };
const STYLE = {
  combo: '连击', crit: '暴击', pierce: '破防', chase: '击杀追击',
  spell_combo: '法术连击', spell_crit: '法术暴击', spell_pen: '法术穿透', spell_aoe: '法术群攻',
  tank: '减伤', thorns: '反震', guard: '每回合护盾',
  lifesteal: '吸血', regen: '再生', bulwark: '血盾',
  heal: '治疗', shield: '护盾', atk_up: '加攻', spd_up: '加速', def_up: '加防', res_up: '加抗性',
};
const ELEM = { fire: '火', water: '水', thunder: '雷', wind: '风', earth: '土', light: '光', dark: '暗', none: '无' };

const pets = rowsOf(wb.getWorksheet('pets')).filter(p => p.id);
const byId = Object.fromEntries(pets.map(p => [p.id, p]));
const evos = rowsOf(wb.getWorksheet('pet_evolutions')).filter(e => e.from && e.to);
const to = new Set(evos.map(e => e.to));
const children = {};
for (const e of evos) (children[e.from] ??= []).push(e.to);
const skills = Object.fromEntries(rowsOf(wb.getWorksheet('skills')).filter(s => s.id).map(s => [s.id, s]));

const tag = p => {
  const main = `${ROLE[p.role] ?? p.role} · ${STYLE[p.style] ?? p.style}`;
  return p.role2 && p.style2 ? `${main} / ${ROLE[p.role2] ?? p.role2} · ${STYLE[p.style2] ?? p.style2}` : main;
};

const out = ['# 宠物定位一览（2026-12-11 重做，2026-12-12 加混合定位与加防 / 加抗性）', '',
  '由 `assets/content-src/common.xlsx › pets` 生成（`node tools/content/pet-roster.mjs`）：每条进化线一行。数值是一阶（初始形态）的满值——孵出来的宠物再乘自己的资质（初值 50%–100%，成长率 0.70–1.00）；技能写这条线一阶到三阶学到的技能。定位规则见 [pet-roles.md](pet-roles.md)。', '',
  '| 宠物 | 元素 | 定位 · 流派 | 体力 / 攻击 / 防御 / 速度 / 魔力 / 魔攻 | 每级成长（体/攻/防/速） | 物种成长率 | 技能（一阶 → 三阶） |',
  '|---|---|---|---|---|---|---|'];

for (const p of pets) {
  if (to.has(p.id)) continue;
  const chain = [p.id], stack = [p.id];
  while (stack.length) {
    const x = stack.shift();
    for (const c of children[x] ?? []) { chain.push(c); stack.push(c); }
  }
  let s = {}, g = {};
  try { s = JSON.parse(String(p['stats'] ?? '{}')); } catch { s = {}; }
  try { g = JSON.parse(String(p['growth'] ?? '{}')); } catch { g = {}; }
  const list = [], seen = new Set();
  for (const id of chain) {
    const sid = byId[id]?.skill;
    if (sid && skills[sid] && !seen.has(sid)) { seen.add(sid); list.push(`${skills[sid].emoji ?? ''} ${skills[sid].name}`); }
  }
  const vals = `${s.hp} / ${s.atk} / ${s.def} / ${s.spd} / ${s.mp ?? 0} / ${s.matk ?? 0}`;
  const grow = `${g.hp} / ${g.atk} / ${g.def} / ${g.spd}`;
  out.push(`| ${p.name} | ${ELEM[p.element] ?? p.element} | ${tag(p)} | ${vals} | ${grow} | ${p.rate} | ${list.join('、')} |`);
}

writeFileSync(outPath, out.join('\n') + '\n', 'utf8');
console.log(`pet roster: ${out.length - 6} lines -> ${outPath}`);
