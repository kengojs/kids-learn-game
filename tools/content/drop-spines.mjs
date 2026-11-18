// One-time cleanup (2026-11-18): drops the `spines` sheet from common.xlsx. Every character it listed has HD pixel
// art, which always won, so the Spine skeletons were never shown and were removed. Safe to run twice.
// usage: node tools/content/drop-spines.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('spines');
if (ws) { wb.removeWorksheet(ws.id); await wb.xlsx.writeFile(path); console.log('removed the spines sheet from', path); }
else console.log('no spines sheet in', path);
