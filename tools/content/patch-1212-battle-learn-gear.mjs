// Idempotent source patch (2026-12-12, user requests; GDD §4.2 拼写穿插, §5.1 小怪, §5.5 技能, §7.1 物理/魔法装备):
//  - warrior skills and schools renamed after what they do (no weapon names), and no skill needs a weapon any more
//    (skills.weapon and skillSchools[].weapon emptied; every trait and number stays)
//  - config: battleHelpers (no calls for help mid-fight, more helpers from the start, party monster count, helpers'
//    heal / rally chance), spellEvery, equipLeanOwn / affixLeanCoreMul / affixFamilyWeight
// Safe to run twice. usage: node tools/content/patch-1212-battle-learn-gear.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

// ---- skills: new names, no weapon ----
const SCHOOLS = {
  sword: { name: '裂甲', emoji: '⚔️', trait: '破甲：无视一部分防御', skills: ['裂甲斩', '双刃裂甲', '碎甲重击', '千钧裂甲'] },
  blade: { name: '疾影', emoji: '💨', trait: '连击：更容易多打一下', skills: ['疾影连击', '影步乱舞', '千影突袭', '影舞旋风'] },
  hammer: { name: '震岳', emoji: '💥', trait: '眩晕：打晕的敌人下回合动不了', skills: ['震岳击', '震地波', '山崩震', '地裂天崩'] },
  bow: { name: '流星', emoji: '🌠', trait: '多段：一招分几段打，每段都能暴击', skills: ['流星连打', '星雨', '穿云星击', '流星火雨'] },
};
const OLD_SCHOOL = { sword: '剑术', blade: '刀术', hammer: '锤术', bow: '弓术' };
const sk = wb.getWorksheet('skills');
const head = sk.getRow(1).values, col = name => head.indexOf(name);
let renamed = 0, freed = 0;
sk.eachRow((r, n) => {
  if (n === 1) return;
  const id = String(r.getCell(col('id')).value ?? '');
  const m = /^w_(sword|blade|hammer|bow)([1-4])$/.exec(id);
  if (m) {
    const sc = SCHOOLS[m[1]], tier = Number(m[2]);
    r.getCell(col('name')).value = sc.skills[tier - 1];
    const desc = String(r.getCell(col('desc')).value ?? '').replace(OLD_SCHOOL[m[1]], sc.name).replace('更容易多砍一刀', '更容易多打一下').replace('一招分几箭打，每箭都能暴击', '一招分几段打，每段都能暴击');
    r.getCell(col('desc')).value = desc;
    renamed++;
  }
  if (id === 'strike') r.getCell(col('name')).value = '普通攻击';
  if (r.getCell(col('weapon')).value) { r.getCell(col('weapon')).value = null; freed++; }
});

// ---- config ----
const cfgWs = wb.getWorksheet('config');
const rowOf = key => { let row = null; cfgWs.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; }); return row ?? cfgWs.addRow([key]); };
const schoolsRow = rowOf('skillSchools');
const schools = JSON.parse(String(schoolsRow.getCell(2).value));
for (const s of schools) {
  s.weapon = '';
  const n = SCHOOLS[s.id];
  if (n) { s.name = n.name; s.emoji = n.emoji; s.trait = n.trait; }
}
schoolsRow.getCell(2).value = JSON.stringify(schools);
const set = (key, value) => { rowOf(key).getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value; };
set('battleHelpers', {
  // no monster calls for help during a fight (boss half-HP calls, 首领挑战 calls, summon moves): its helpers stand there from the start
  midFight: false,
  // helpers each caller brings into the fight at the start, and the most monsters a solo fight starts with
  start: 1, soloMax: 5,
  // a party fight (野外 / 首领): this many more monsters per extra player for each non-boss monster, up to partyMax
  partyMul: 0.8, partyMax: 10,
  // a helper (not the boss) with a hurt teammate: chance to heal the most hurt one (power = share of its max HP),
  // and chance to rally (raise a teammate's attack for 2 rounds)
  supportChance: 0.3, healPower: 0.12, rallyChance: 0.15, rallyValue: 0.2,
});
set('spellEvery', 4);
set('equipLeanOwn', 0.7);
set('affixLeanCoreMul', 2.5);
set('affixFamilyWeight', 1.5);

await wb.xlsx.writeFile(path);
console.log('patched', path, `renamed ${renamed} skills, freed ${freed} from weapons; config battleHelpers / spellEvery / equipLean*`);
