// Idempotent source patch, GDD §10.17 故事屋 (2026-12-04, user): the picture-book reward numbers (config `tales`,
// src/core/progress/tales.ts). Rewards come once per ending; a new ending is worth about 3–4 field battles at the hero's
// level (a field battle gives about 0.075 × L² exp and 0.7 × L gold, tools/content/book-kit.mjs).
//  endingGold / endingExp: × hero level / × hero level², by ending type, then × (1 + levelStep × (book level − 1))
//  chestTypes: ending types that open a magic chest the first time
//  starPoints: 学识积分 per quiz star gained over the best before, × book level
//  speakPoints: 学识积分 per page read aloud on a run that reaches a new ending
//  buffBattles / buffExp: the next N won battles give +buffExp monster exp (a new ending refreshes it, it never stacks)
//  completeGold / completeExp / completePoints: every ending of a book read (× hero level, × hero level², × book level)
//  titleBase / titlePerLevel: the worn title's hero skill power bonus = titleBase + titlePerLevel × (book level − 1), no cap
//  commissionGold / commissionExp: the daily 故事屋 commission (read any ending), × hero level / × hero level²
// usage: node tools/content/patch-tales.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const head = [];
ws.getRow(1).eachCell((c, i) => { head[i] = String(c.value ?? '').trim(); });
const descCol = head.findIndex(h => /^(desc|note|说明|备注)$/i.test(h ?? ''));
let row = null;
ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'tales') row = r; });
if (!row) row = ws.addRow(['tales']);
row.getCell(2).value = JSON.stringify({
  endingGold: { perfect: 3, warm: 2.4, lesson: 2.4, nearly: 1 },
  endingExp: { perfect: 0.3, warm: 0.24, lesson: 0.24, nearly: 0.1 },
  levelStep: 0.25,
  chestTypes: ['perfect', 'warm', 'lesson'],
  starPoints: 1, speakPoints: 1,
  buffBattles: 3, buffExp: 0.2,
  completeGold: 5, completeExp: 0.5, completePoints: 5,
  titleBase: 0.02, titlePerLevel: 0.01,
  commissionGold: 1.5, commissionExp: 0.15,
});
if (descCol > 0) row.getCell(descCol).value = '故事屋奖励（GDD §10.17）：每个结局只奖励一次；新结局按类型给金币（×英雄等级）和经验（×英雄等级²），完美/温馨/道理结局开魔法宝箱；测验多得的星 ×书本等级 给学识积分；朗读页给学识积分；之后 3 场胜利怪物经验 +20%；集齐全部结局给大奖和称谓；称谓技能威力 = 2% + 1% ×（书本等级 − 1），不封顶';
await wb.xlsx.writeFile(path);
console.log('patched tales config:', path);
