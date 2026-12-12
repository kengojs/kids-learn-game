// Idempotent source patch (2026-12-12, design/boss-challenge-spec.md, GDD §10.1.1 首领挑战): adds config key
// `bossChallenge` (2026-12-13: equipMin 保底 equipment per won fight, hell rewards raised) — four difficulty tiers for fighting a storybook boss again, the helpers' tricks and the enemy caps.
// Safe to run twice (the key is rewritten). usage: node tools/content/patch-boss-challenge.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'bossChallenge') row = r; });
if (!row) row = ws.addRow(['bossChallenge']);

const value = {
  // most enemies standing at once: alone, and in a party (the party dungeon's two rows of five)
  enemyMax: 6, partyEnemyMax: 10,
  // guard: damage cut on the boss; heal: share of the boss's max HP a round; rally: attack raise (2 rounds);
  // blast: power of the hit on each of ours when it falls; revive: share of HP it stands up with
  mech: { guard: 0.3, heal: 0.04, rally: 0.15, blast: 0.6, revive: 0.5 },
  tiers: [
    { id: 'normal', name: '普通', emoji: '🟢', levelAdd: 0, hp: 1, atk: 1, res: 0, every: 0, open: 0, enrage: 0, mechs: 0, mechKinds: 0, minionRes: 0,
      exp: 1, gold: 1, drop: 1, legend: 1, equipMin: 1, first: { gold: 300, items: { forge_stone: 3 } } },
    { id: 'hard', name: '困难', emoji: '🟡', levelAdd: 5, hp: 1.6, atk: 1.2, res: 0.1, every: 4, open: 0, enrage: 0, mechs: 1, mechKinds: 1, minionRes: 0,
      exp: 1.5, gold: 1.5, drop: 1.3, legend: 1.5, equipMin: 1, quality: { white: 10, green: 35, blue: 40, purple: 15 },
      first: { gold: 800, items: { forge_stone: 6, reroll_stone: 2 } } },
    { id: 'nightmare', name: '噩梦', emoji: '🟣', levelAdd: 10, hp: 2.5, atk: 1.4, res: 0.2, every: 3, open: 0, enrage: 0, mechs: 1, mechKinds: 2, minionRes: 0,
      exp: 2.2, gold: 2.2, drop: 1.7, legend: 2, equipMin: 2, quality: { white: 0, green: 25, blue: 50, purple: 25 },
      first: { gold: 2000, items: { forge_stone: 10, reroll_stone: 4, evo_stone: 1 } } },
    { id: 'hell', name: '地狱', emoji: '🔥', levelAdd: 15, hp: 4, atk: 1.7, res: 0.35, every: 2, open: 1, enrage: 0.2, mechs: 2, mechKinds: 2, minionRes: 0.15,
      // 2026-12-13: hell pays clearly more (user: 地狱难度的首领挑战提高奖励)
      exp: 5, gold: 5, drop: 3, legend: 5, equipMin: 3, quality: { white: 0, green: 0, blue: 35, purple: 50, orange: 15 },
      first: { gold: 12000, items: { forge_stone: 25, reroll_stone: 12, evo_stone: 4, shard_purple: 6 } } },
  ],
};
row.getCell(2).value = JSON.stringify(value);
await wb.xlsx.writeFile(path);
console.log('patched', path, 'bossChallenge', value.tiers.map(t => t.name).join(' / '));
