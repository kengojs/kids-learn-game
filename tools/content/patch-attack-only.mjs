// One-time edit of every storybook monster (2026-11-24, GDD §5.8 / §5.2): monsters only attack and use skill attacks.
// No more defend, charge / howl (a turn of waiting), heal, weaken-only or summon moves; each becomes a named skill attack:
//   charge / howl → 蓄力猛击 hits straight away with the charged power (no waiting turn; the 💥 shows a round ahead,
//                   so a shield still answers it — p2.test keeps thoughtful play winning and mashing losing)
//   defend        → <element>冲撞: power 1.2, ignores 30% of defence
//   status        → <element>削弱击: its own power, weakens the target's attack by its value
//   heal          → 吸血攻击 (drain, power 1, heals half the damage)
//   summon        → 横扫 (sweep, power 0.6) that keeps its `summon`: a boss no longer spends a turn calling a helper,
//                   but still calls that helper the moment its phase 2 starts (battle.ts callHelper)
// Safe to run twice (a monster with only attack-type moves is left alone). usage: node tools/content/patch-attack-only.mjs
import ExcelJS from 'exceljs';
import { readdirSync } from 'node:fs';

const EL = { fire: '火焰', water: '水流', wind: '旋风', earth: '岩石', thunder: '雷电', light: '圣光', dark: '暗影', none: '猛力' };
const round = v => Math.round(v * 100) / 100;
function convert(i, el) {
  const keep = { weight: i.weight, ...(i.phase ? { phase: i.phase } : {}) };
  switch (i.kind) {
    case 'charge': case 'howl': return { kind: 'skill', name: '蓄力猛击', power: i.power, ...keep };
    case 'defend': return { kind: 'skill', name: EL[el] + '冲撞', power: 1.2, pierce: 0.3, ...keep };
    case 'status': return { kind: 'skill', name: EL[el] + '削弱击', power: i.power || 0.8, weaken: i.value ?? 0.2, ...keep };
    case 'heal': return { kind: 'drain', power: 1, value: 0.5, ...keep };
    case 'summon': return { kind: 'sweep', power: 0.6, ...(i.summon ? { summon: i.summon } : {}), ...keep };
    default: return i;
  }
}

let changed = 0;
for (const r of readdirSync('assets/content-src/regions')) {
  const path = `assets/content-src/regions/${r}/region.xlsx`, wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet('monsters');
  const head = {}; ws.getRow(1).eachCell((c, i) => { head[String(c.value).trim()] = i; });
  const ci = head['intents{}'], ce = head['element'];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const raw = row.getCell(ci).value;
    if (!raw) return;
    const list = JSON.parse(String(raw)), el = String(row.getCell(ce).value || 'none');
    const out = list.map(i => convert(i, el));
    if (JSON.stringify(out) !== JSON.stringify(list)) { row.getCell(ci).value = JSON.stringify(out); changed++; }
  });
  await wb.xlsx.writeFile(path);
}
console.log('monsters changed:', changed);
