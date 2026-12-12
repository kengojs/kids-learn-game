// Idempotent source patch (2026-12-12, user: new pretty avatars the child picks; GDD §12.3.2 头像):
// config `faces` = the portraits in tools/art-gen/prompts/faces/faces.json (pictures: public/assets/faces/<id>.png,
// made with the LAN tela service and cut round by tools/art-gen/faces_round.py).
// Safe to run twice. usage: node tools/content/patch-1212-faces.mjs
import ExcelJS from 'exceljs';
import { readFileSync, existsSync } from 'node:fs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const faces = JSON.parse(readFileSync('tools/art-gen/prompts/faces/faces.json', 'utf8'))
  .filter(f => existsSync(`public/assets/faces/${f.id}.png`));
const ws = wb.getWorksheet('config');
let row = null;
ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'faces') row = r; });
(row ?? ws.addRow(['faces'])).getCell(2).value = JSON.stringify(faces);
await wb.xlsx.writeFile(path);
console.log('patched', path, `config faces: ${faces.length}`);
