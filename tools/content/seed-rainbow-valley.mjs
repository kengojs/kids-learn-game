// Book 11. Use book 10's current workbook layout and balanced stat templates, never generated JSON.
// Rebuild with node tools/content/seed-rainbow-valley.mjs then npm run content. Ink and exploration are authored separately.
import ExcelJS from 'exceljs';
const root = 'assets/content-src/', id = 'rainbow_valley', title = '偷走颜色的小狐狸';
const wb = await new ExcelJS.Workbook().xlsx.readFile(root + 'regions/wizard_oz/region.xlsx');
const common = await new ExcelJS.Workbook().xlsx.readFile(root + 'common.xlsx');
function rows(sheet) {
  const cols = sheet.getRow(1).values.slice(1);
  return sheet.getRows(2, sheet.rowCount - 1).map(r => Object.fromEntries(cols.map((c,i) => {
    const v = r.getCell(i+1).value ?? '';
    return [c.replace(/\[\]|\{\}/g,''), c.endsWith('{}') && v ? JSON.parse(v) : v];
  })));
}
function put(sheet, data, replace = false) {
  const cols = sheet.getRow(1).values.slice(1);
  if (replace) sheet.eachRow((r, i) => { if (i > 1) r.values = []; });
  const index = new Map();
  sheet.eachRow(r => index.set(r.getCell(1).value,r));
  for (const o of data) {
    const values = cols.map(k => {
      const x = o[k.replace(/\[\]|\{\}/g,'')] ?? '';
      return typeof x === 'object' ? JSON.stringify(x) : x;
    });
    const old = index.get(values[0]);
    if (old) old.values = values;
    else sheet.addRow(values);
  }
}
const write = (s,data) => put(wb.getWorksheet(s),data,true);
const upsert = (s,data) => put(common.getWorksheet(s),data);
const meta = { id, name:title, emoji:'🌈', order:11, desc:'彩虹谷一夜褪色。跟着一串沾满果汁的脚印，找到七颗宝石，听一听灰灰没说完的愿望。',
  recLevel:[31,33], unlockAfter:'wizard_oz', themeTags:'story|nature|animals', bg:['0xbfe6ff','0xcdeccf'],
  finalBattle:'rv_b8', storyPet:'rv_fox', titleReward:{id:'rv_guardian',name:'彩虹守护者',level:4}, 'voice.narrator':'af_heart', 'voice.rv_ash':'am_puck',
  'voice.rv_lulu':'af_bella', 'voice.rv_otto':'am_onyx', 'voice.rv_blue':'af_nicole', 'voice.rv_voice':'am_michael' };
write('region',Object.entries(meta).map(([key,value])=>({key,value})));
const chapters = ['没有颜色的早晨','红色的苹果森林','不会发光的向日葵','蓝羽鸟的歌声','狐狸的秘密','绿色迷宫','最后三种颜色','世界上最美的彩虹','尾声 · 铃铛响了七次']
  .map((title,i)=>({title,knot:'rv'+(i+1),recLevel:31+Math.floor(i/3)}));
write('chapters', chapters);
const gearNames = ['晨霞帽','雨滴法杖','虹光斗篷','光谱法杖','踏露靴','琥珀短刀','鸣泉锤','晴空剑','星砂坠','染霞手套','露珠戒'];
// emoji that fit the new names (the template's own ones are a high heel, an axe, a wheat stalk)
const gearEmoji = {2:'🧥',3:'🪄',4:'🥾',5:'🔪',8:'📿'};
const gear = rows(wb.getWorksheet('equipment')).map((e,i)=>({...e,id:'rv_gear'+i,name:gearNames[i],emoji:gearEmoji[i]??e.emoji,region:id,level:e.level+3,
  stats:Object.fromEntries(Object.entries(e.stats).map(([k,v])=>[k,Math.round(v*10.8)/10])), price:Math.round(e.price*1.08),lore:i===8?'镜湖的星光凝成一颗水珠。':''}));
write('equipment',gear);
upsert('sets',[{id:'rv_set',name:'虹光套装',emoji:'🌈',pieces:'rv_gear0|rv_gear2|rv_gear4|rv_gear9',level:31,
  bonus:{2:{hp:120,mp:20},4:{patk:18,matk:18}},desc:'彩虹谷的晨霞帽、虹光斗篷、踏露靴和染霞手套。'}]);
upsert('equipment',[{id:'rv_bell',name:'灰灰的七彩铃铛',emoji:'🔔',slot:'acc',quality:'orange',level:33,region:id,price:0,
  stats:{pt_hp:8,pt_mp:6,pt_atk:5},effectId:'rainbow_chime',effectParams:{colors:3,power:0.45,heal:0.05},
  lore:'用三种不同元素的攻击技能点亮铃铛，释放彩虹冲击，并为在场伙伴恢复 5% 体力。'}]);
const cast = [
  ['rv_ash','灰灰','🦊','听得出每颗宝石声音的小狐狸'],
  ['rv_lulu','露露','🐰','画家兔','equip:rv_gear1|equip:rv_gear7|equip:rv_gear5|equip:rv_gear6|equip:rv_gear10'],
  ['rv_blue','蓝羽鸟','🐦','镜湖的歌手'],
  ['rv_otto','彩虹爷爷','🦉','守护人','potion_l|ether|forge_stone|reroll_stone'],
  ['rv_voice','吞色巨兽','🌑','从宝石盒里逃出的黑雾']
];
write('npcs',cast.map(([id,name,emoji,role,shop],i)=>({id,name,emoji,role,shop,knot:i===4?'':'talk_'+id,companion:i<3})));
const specs = [
  ['dust','灰尘团子','🌫️','tornado_imp',31,'风絮球','云绒王'],
  ['apple','红果大王','🍎','grey_wolf',31,'红果卫士','赤果领主'],
  ['sun','烈日花王','🌻','poppy_sprite',31,'日轮花','曜日花灵'],
  ['lake','深蓝水灵','💧','river_sprite',32,'湖心灵','深湖歌者'],
  ['thorn','荆棘古树','🌳','fighting_tree',32,'荆棘树卫','翠冠树王'],
  ['lava','熔岩橘兽','🍊','west_witch',33,'火橘兽','熔金橘兽'],
  ['moth','夜幕飞蛾','🦋','tornado_imp',33,'靛翼蛾','夜幕蝶后'],
  ['violet','紫荆女王','🪻','field_crow',33,'紫荆花灵','紫雾花后'],
  ['hollow','吞色巨兽','🌑','field_crow',33,'拾光兽','织虹巨兽'],
];
put(wb.getWorksheet('region'), [{key:'eggs',value:specs.map(([key])=>'egg_rv_'+key).join('|')}]);
const pets = new Map(rows(common.getWorksheet('pets')).map(p=>[p.id,p]));
const templates = new Map(rows(wb.getWorksheet('monsters')).map(m=>[m.id,m]));
const monsters = [];
for (const [i,[key,name,emoji,model,level]] of specs.entries()) {
  const boss = key==='hollow', elite = key==='thorn';
  const m = templates.get(boss?'west_witch':elite?'kalidah':model==='west_witch'?'black_bee':model);
  const drops = [{item:'forge_stone',rate:.5},{item:'equip:rv_gear'+i,rate:.12},{item:'evo_stone',rate:boss ? .2 : .03},{item:'forget_glass',rate:boss ? .2 : .02}];
  if (boss) drops.push({item:'equip:legend_t4_wall',rate:.06});
  const phases = [{kind:'attack',power:1,weight:3},{kind:'skill',name:['扬灰','果核弹','日轮闪','回声浪','藤蔓缠绕','熔橘滚滚','夜幕扑击','落花雨','褪色之息'][i],power:1.15,weight:2}];
  if (key==='apple') phases.push({kind:'drain',power:.8,value:.5,weight:1});
  if (boss) phases.push({kind:'skill',name:'吞色',power:.85,weaken:.2,weight:2},
    {kind:'sweep',power:.65,weight:2,phase:2,summon:'rv_dust'},{kind:'drain',power:1.1,value:.4,weight:2,phase:2});
  monsters.push({...m,id:'rv_'+key,name,emoji,element:templates.get(model).element,level,boss,phase2At:boss ? .5 : 0,res:{},
    stats:{...m.stats,hp:Math.round(m.stats.hp*1.1),atk:Math.round(m.stats.atk*1.06)},intents:phases,drops,
    exp:Math.round(6.04*level*level),gold:level*(boss?32:4),desc:boss?'半血后召出七道影子，还会叫来灰尘团子、吸收体力。答对问题可驱散影子。':'黑雾藏进了彩虹谷。'});
}
write('monsters',monsters);
const battles = wb.getWorksheet('battles');
battles.getRow(1).getCell(battles.columnCount + 1).value = 'fox{}';
const fights = [];
function fight(i, waves, first = {}, field = false) {
  const c=chapters[i-1], L=c.recLevel;
  fights.push({id:'rv_'+(field?'f':'b')+i,name:field?'重访·'+c.title:c.title,recLevel:L,recRank:'r0',waves:waves.map(w=>w.split(' ').map(k=>'rv_'+k)),
    fox:!field && i>=6 ? {shield:.12,turns:2,fire:.35,reduction:.5,shadows:i===8?7:0} : undefined,
    firstReward:field?{}:{gold:L*22,exp:3*L*L,...first},reward:{gold:L*2,exp:L*6},repeatable:true,field,opensAt:field?c.knot:''});
}
fight(1,['dust dust']); fight(2,['apple dust'],{equip:['rv_gear0']}); fight(3,['sun sun'],{equip:['rv_gear2']});
fight(4,['lake lake'],{equip:['rv_gear4']}); fight(6,['thorn'],{equip:['rv_gear9']});
fight(7,['lava','moth','violet']); fight(8,['hollow'],{items:{evo_stone:2,forget_glass:1}});
fight(1,['dust dust'],{},true); fight(3,['apple sun'],{},true); fight(6,['lake thorn'],{},true); fight(7,['lava moth violet'],{},true);
write('battles',fights);
const jobs = [['rv_lulu','dust','把画纸掸干净'],['rv_blue','lake','找回湖里的回声'],['rv_otto','moth','给夜路点灯']];
write('quests',jobs.map(([giver,key,title],i)=>({id:'rv_q'+i,type:'side',giver,title,desc:'打退 3 只'+monsters.find(m=>m.id==='rv_'+key).name+'，再回来找我。',
  goal:{kind:'kill',target:'rv_'+key,n:3},reward:{exp:2600,gold:600},requires:'chapter:'+[1,4,7][i],bond:{[giver]:30}})));
write('commissions',jobs.map(([,key],i)=>({id:'rv_c'+i,target:'rv_'+key,min:2,max:4,reward:{exp:1750,gold:360}})));
for (const [key,name,emoji,model,,second,third] of [...specs,['fox','灰尾狐','🦊','tornado_imp',1,'星彩狐','七曜灵狐']]) {
  const base = 'rv_'+key;
  for (const [t,label] of [name,second,third].entries()) {
    const suffix = t?'_'+(t+1):'', template = pets.get(model+suffix);
    upsert('pets',[{...template,id:base+suffix,name:label,emoji,art:t?base:'',desc:key==='fox'?'彩尾狐灰灰，听得见彩虹的声音。':title+'的伙伴。',
      ...(key==='fox'?{element:'fire',skill:['ember','pet_shield_2','p_fire3'][t],role2:'support',style2:'shield'}:{})}]);
    if(t) {
      const from=t===1?base:base+'_2',to=base+suffix;
      upsert('pet_evolutions',[{id:from+'>'+to,from,to,level:t===1?10:30,rebirth:0,items:{evo_stone:t===1?1:3},gold:t===1?600:4000,points:t===1?80:300}]);
    }
  }
  if(key!=='fox') upsert('items',[{id:'egg_'+base,name:key==='hollow'?'闪亮的神秘蛋':'神秘的蛋',emoji:'🥚',kind:'egg',price:0,points:0,value:{pet:base},quality:key==='hollow'?'purple':'blue',desc:'彩虹谷的蛋，连续答对五道题就能孵化。'}]);
}
await wb.xlsx.writeFile(root+'regions/'+id+'/region.xlsx');
await common.xlsx.writeFile(root+'common.xlsx');
