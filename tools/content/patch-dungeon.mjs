// One-time edit of the design tables (2026-11-24, GDD §5.8 地宫挑战): the dungeon's numbers go in config key `dungeon`.
//   floors 1..floors; floor N's monsters are level levelStart + (N-1)·levelPerFloor (stats follow the hero's level curve);
//   闯关 = winsPerFloor wins in a row clears a floor and opens the next; every bossEvery floors the last fight is a boss;
//   each floor has its own 3 monsters (sheet dungeon_monsters); a fight has enemiesMin..enemiesMax of them together;
//   their stats = levelStats(level) × statMul × the monster's shape (lower than the storybook's since 2–3 come at once);
//   exp = expK·level², gold = goldK·level; drops = drops + 2 white equipment of about its level at equipRate;
//   floorRewards: the first 闯关 clear of a floor gives the first tier whose `every` divides the floor (every 10 big,
//   every 5 medium, else small): gold goldBase + goldPerFloor·floor, items, and one equipment of that quality;
//   past the table's floors the monsters come round again with rounds[i] (name prefix, colour) and skills +roundPower each.
// Safe to run twice. usage: node tools/content/patch-dungeon.mjs
import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const DUNGEON = {
  floors: 999, unlockLevel: 5, winsPerFloor: 3, levelStart: 1, levelPerFloor: 1,
  enemiesMin: 2, enemiesMax: 3, bossEvery: 10,
  statMul: { hp: 0.5, atk: 0.62, def: 0.7, spd: 0.95 }, ownRes: 0.3, expK: 4, goldK: 3,
  drops: [{ item: 'forge_stone', rate: 0.15 }, { item: 'ether', rate: 0.1 }, { item: 'evo_stone', rate: 0.01 }], equipRate: 0.03,
  rounds: [
    { prefix: '暗金', tint: 0xffd27a }, { prefix: '深渊', tint: 0xb08cff }, { prefix: '血月', tint: 0xff8a8a },
    { prefix: '寒霜', tint: 0x9fe8ff }, { prefix: '翡翠', tint: 0x9dffb0 }, { prefix: '虚空', tint: 0x9a9ab8 },
    { prefix: '炽阳', tint: 0xffb36b }, { prefix: '星辉', tint: 0xfff3a8 }, { prefix: '幽影', tint: 0x8a7bd1 },
  ],
  roundPower: 0.15,
  floorRewards: [
    { every: 10, name: '大奖励', emoji: '👑', goldBase: 300, goldPerFloor: 60, items: { evo_stone: 1, reroll_stone: 2, revive_bell: 1, potion_l: 2 }, equip: 'blue' },
    { every: 5, name: '中奖励', emoji: '🎁', goldBase: 120, goldPerFloor: 25, items: { forge_stone: 2, potion_m: 2, ether: 1 }, equip: 'green' },
    { every: 1, name: '小奖励', emoji: '🪙', goldBase: 40, goldPerFloor: 8, items: { potion_s: 1 } },
  ],
};
let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'dungeon') row = r; });
if (!row) row = ws.addRow(['dungeon']);
row.getCell(2).value = JSON.stringify(DUNGEON);
await wb.xlsx.writeFile(path);
console.log('patched', path);
