// One-time edit of the design tables (2026-12-04, user request "英雄技能加特效，近战技能加光效"): every warrior and
// mage class skill gets its own effect in the skills sheet's `fx` column, instead of sharing the plain attack's slash
// or the pets' spells. The effects live in src/ui/skillfx.ts (HFX); the melee ones (the hero runs up and strikes)
// are listed in MELEE_FX there. GDD §5.5 技能特效.
// Safe to run twice.
// usage: node tools/content/patch-hero-skill-fx.mjs
import ExcelJS from 'exceljs';

const FX = {
  // sword: light crescents
  w_sword1: 'sword_wave', w_sword2: 'sword_spin', w_sword3: 'sword_break', w_sword4: 'sword_rain',
  // blade: quick light streaks
  w_blade1: 'blade_rush', w_blade2: 'blade_dance', w_blade3: 'blade_storm', w_blade4: 'blade_cyclone',
  // hammer: ground shocks
  w_hammer1: 'hammer_smash', w_hammer2: 'hammer_quake', w_hammer3: 'hammer_rocks', w_hammer4: 'hammer_cataclysm',
  // bow: real arrows
  w_bow1: 'arrow_shot', w_bow2: 'arrow_rain', w_bow3: 'arrow_pierce', w_bow4: 'arrow_meteor',
  // mage: tier 1 keeps the shared spell, tiers 2–4 grow bigger
  m_fire2: 'fire_ring', m_fire3: 'fire_dragon', m_fire4: 'fire_meteor',
  m_water3: 'torrent', m_water4: 'tsunami',
  m_wind3: 'vacuum', m_wind4: 'tornado',
  m_earth2: 'spikes', m_earth3: 'boulder', m_earth4: 'quake',
  m_thunder2: 'chain', m_thunder3: 'thunder_big', m_thunder4: 'thunder_storm',
};

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('skills'), h = [];
ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); });
const fi = h.indexOf('fx');
if (fi < 0) throw new Error('skills sheet: no fx column');
let n = 0;
ws.eachRow((r, i) => { const id = r.getCell(1).value; if (i > 1 && FX[id]) { r.getCell(fi).value = FX[id]; n++; } });
if (n !== Object.keys(FX).length) throw new Error(`skills sheet: found ${n} of ${Object.keys(FX).length} skills`);
await wb.xlsx.writeFile(path);
console.log('patched', path, n, 'skill effects');
