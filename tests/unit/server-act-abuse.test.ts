/* Server-side abuse cases: every refused request must leave the stored save and revision unchanged. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { SAVE_VERSION, dayOf, type SaveData } from '../../src/core/progress/save';
import { queue } from '../../src/core/learn/engine';
import { newEquip } from '../../src/core/forge/forge';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
let store: MemoryStore, server: Server | null = null, base = '', now = 0, token = '', userId = '';
const phone = '13812345678';
async function boot() {
  store = new MemoryStore(); now = 1_800_000_000_000;
  server = createServer(createApp({ store, clock: () => now, rng: () => 0.5, sms: { send: async () => {} }, config: { devSmsCode: true, trialDays: 7, minClientVersion: 7 } }));
  await new Promise<void>(resolve => server!.listen(0, '::1', resolve));
  const a = server.address(); if (!a || typeof a === 'string') throw new Error('no address'); base = `http://[::1]:${a.port}`;
  const { devCode } = await (await post('/api/auth/send-code', { phone })).json() as any;
  ({ token, userId } = await (await post('/api/auth/login', { phone, code: devCode })).json() as any);
}
beforeEach(() => boot());
afterEach(async () => { if (server) await new Promise<void>(resolve => server!.close(() => resolve())); server = null; store.close?.(); });
const hdr = () => ({ authorization: `Bearer ${token}`, 'x-client-version': '7', 'content-type': 'application/json' });
const post = (path: string, body: unknown, auth = hdr()) => fetch(base + path, { method: 'POST', headers: auth, body: JSON.stringify(body) });
const current = () => store.getSave(userId)!;
const saved = () => current().data as SaveData;
const seed = (edit: (s: SaveData) => void = () => {}) => { const s = freshSave(); s.profile!.createdAt = now; edit(s); const old = store.getSave(userId); store.putSave(userId, { version: SAVE_VERSION, rev: (old?.rev ?? 0) + 1, updatedAt: now, data: s }); };
const patch = (edit: (s: SaveData) => void) => { const e = current(), d = structuredClone(e.data) as SaveData; edit(d); store.putSave(userId, { ...e, data: d }); };
const act = async (name: string, args: unknown = {}, baseRev = current()?.rev ?? 0, auth = hdr()) => { const r = await post('/api/act', { name, args, baseRev }, auth); return { status: r.status, body: await r.json() as any }; };
const put = (data: unknown) => fetch(base + '/api/save', { method: 'PUT', headers: hdr(), body: JSON.stringify({ baseRev: current()?.rev ?? 0, data }) });
const rejectedUnchanged = async (name: string, args: unknown, code?: string) => { const before = current(); const r = await act(name, args); expect(r.status, name).toBe(422); if (code) expect(r.body.code).toBe(code); expect(current()).toEqual(before); };
async function answers(n: number) { for (let i=0;i<n;i++) { now += 3000; const p = queue(saved(), dayOf(now), now)[0]; const r = await act('learn.answer', { itemId:p.item.id, source:p.source, questionType:'word.meet', correct:true, ms:3000 }); expect(r.status).toBe(200); } }
const region = (s: SaveData, id = 'xinxin_meadow') => s.regions[id] ??= { chapter:0, quests:{}, questProgress:{}, bond:{}, cleared:false, flags:{}, wins:{} };

describe('票据伪造与重放', () => {
  it('同一张战斗票据重复结算应拒绝第二次且不改存档和 rev', async () => { seed(s=>{region(s).flags['read:ch1']=true;}); const t=(await act('battle.start',{kind:'region',regionId:'xinxin_meadow',battleId:'b_tut1'})).body.result.ticket; await answers(1); expect((await act('battle.finish',{ticketId:t.id,won:true,vit:{hp:10,mp:5},potions:{},pets:[]})).status).toBe(200); await rejectedUnchanged('battle.finish',{ticketId:t.id,won:true,vit:{hp:10,mp:5},potions:{},pets:[]},'bad_ticket'); });
  it('另一个账号通过上传存档塞进别人的票据也结算不了', async () => { seed(s=>{region(s).flags['read:ch1']=true;}); const ticket=(await act('battle.start',{kind:'region',regionId:'xinxin_meadow',battleId:'b_tut1'})).body.result.ticket; await answers(1); const other=await (await post('/api/auth/send-code',{phone:'13800000002'})).json() as any; const {token:ot,userId:ou}=await (await post('/api/auth/login',{phone:'13800000002',code:other.devCode})).json() as any; const h={authorization:'Bearer '+ot,'x-client-version':'7','content-type':'application/json'}; const put=(baseRev:number)=>fetch(base+'/api/save',{method:'PUT',headers:h,body:JSON.stringify({baseRev,data:(()=>{const s=freshSave();s.online={ticket};return s;})()})}); expect((await put(0)).status).toBe(200); expect((await put(1)).status).toBe(200); expect((store.getSave(ou)!.data as SaveData).online?.ticket).toBeUndefined(); const r=await act('battle.finish',{ticketId:ticket.id,won:true,vit:{hp:10,mp:5},potions:{},pets:[]},2,h); expect(r.status).toBe(422); expect(r.body.code).toBe('bad_ticket'); });
  it('未开战时发送 won:true 应拒绝且不改存档和 rev', async () => { seed(); await rejectedUnchanged('battle.finish',{ticketId:'forged',won:true,vit:{hp:10,mp:5},potions:{},pets:[]},'bad_ticket'); });
  it('把 A 关票据改成 B 关结算应拒绝且不改存档和 rev', async () => { seed(s=>{region(s).flags['read:ch1']=true;}); const t=(await act('battle.start',{kind:'region',regionId:'xinxin_meadow',battleId:'b_tut1'})).body.result.ticket; await answers(1); patch(s=>{s.regions.xinxin_meadow!.flags['read:ch1']=true;}); const before=current(); const r=await act('battle.finish',{ticketId:t.id,won:true,regionId:'three_pigs',battleId:'f_mud',vit:{hp:10,mp:5},potions:{},pets:[]}); expect(r.status).toBe(200); expect(saved().regions.xinxin_meadow.wins.b_tut1).toBe(1); expect(saved().regions.three_pigs?.wins.f_mud).toBeUndefined(); expect(before.rev+1).toBe(current().rev); });
});

describe('存档字段伪造', () => {
  it.each(['gold','equipment','pets','level','knowledge','regionWins','regionFlags','regionChapter','onlineTicket','checkin','daily'])('PUT /api/save 伪造 %s 应保留服务器值', async field => { seed(); const before=structuredClone(saved()); const forged=structuredClone(before); switch(field){case 'gold':forged.currencies.gold=999999;break;case 'equipment':forged.inventory.equipment.push({uid:'fake',base:'grass_wand',quality:'gold',enhance:99,affixes:[]} as any);break;case 'pets':forged.pets.push({uid:'fake',base:'ember_kit',level:99,exp:0});break;case 'level':forged.adventure.level=99;break;case 'knowledge':forged.knowledge[Object.keys(G().knowledge.words[0])[0] as string]=G().knowledge.words[0] as any;break;case 'regionWins':region(forged).wins.b_tut1=99;break;case 'regionFlags':region(forged).flags.hacked=true;break;case 'regionChapter':region(forged).chapter=99;break;case 'onlineTicket':forged.online={ticket:{id:'fake',kind:'region',roster:['x'],recLevel:1,startedAt:now,answersAtStart:0}};break;case 'checkin':forged.checkin={lastDay:dayOf(now),count:999,month:-1,days:[],chests:[],makeups:0};break;case 'daily':forged.daily={day:dayOf(now),commissions:[]};break;} const r=await put(forged); expect(r.status).toBe(200); expect(saved()).toEqual(before); });
});

describe('故事奖励重放', () => {
  it('story.tags 从其他区域或 knot 发送奖励 tag 应拒绝且不改存档和 rev', async () => { seed(s=>{region(s).chapter=1;}); await rejectedUnchanged('story.tags',{regionId:'xinxin_meadow',knot:'ch2',tags:[{tag:'gold',arg:'1000'}]},'bad_tag'); });
  it('同一 knot 奖励 tag 发两次，第二次什么也拿不到', async () => { seed(s=>{region(s).chapter=1;}); const args={regionId:'xinxin_meadow',knot:'ch2',tags:[{tag:'pet',arg:'sprout_bunny'}]}; expect((await act('story.tags',args)).status).toBe(200); const pets=saved().pets.length, gold=saved().currencies.gold; await act('story.tags',args); expect(saved().pets.length).toBe(pets); expect(saved().currencies.gold).toBe(gold); });
});

describe('商店与合成输入', () => {
  it.each([-1,1.5,1e20])('shop.buy 的恶意 n=%s 应拒绝且不改存档和 rev', async n => { seed(); await rejectedUnchanged('shop.buy',{entry:'potion_s',currency:'gold',n},'bad_args'); });
  it('shop.buy 不存在商品应拒绝且不改存档和 rev', async () => { seed(); await rejectedUnchanged('shop.buy',{entry:'fake_item',currency:'gold',n:1}); });
  it('shop.buy 购买未开放店铺的商品应拒绝且不改存档和 rev', async () => { seed(); const locked=G().regions.find(r=>r.unlockAfter)!; const entry=Object.values(locked.npcs).flatMap(n=>n.shop).find(x=>!G().regions.filter(r=>!r.unlockAfter).some(r=>Object.values(r.npcs).some(n=>n.shop.includes(x)))); expect(entry).toBeTruthy(); await rejectedUnchanged('shop.buy',{entry,currency:'gold',n:1},'not_on_sale'); });
  it('item.sell 卖出超过拥有数应拒绝且不改存档和 rev', async () => { seed(s=>{s.inventory.items.potion_s=1;}); await rejectedUnchanged('item.sell',{id:'potion_s',n:2}); });
  it('forge.synthesize 重复 uid 应拒绝且不改存档和 rev', async () => { seed(s=>{const e=newEquip(s,'brick_helm','white',makeRng(2));s.inventory.equipment.push(e);}); const uid=saved().inventory.equipment[0].uid; await rejectedUnchanged('forge.synthesize',{uids:[uid,uid,uid]}); });
  it('forge.synthesize 他人 uid 应拒绝且不改存档和 rev', async () => { seed(); await rejectedUnchanged('forge.synthesize',{uids:['other_1','other_2','other_3']}); });
});

describe('进度与宠物规则', () => {
  it('points.alloc 没有剩余点时应拒绝且不改存档和 rev', async () => { seed(); await rejectedUnchanged('points.alloc',{target:'hero',stat:'atk',n:999}); });
  it('skill.learn 已经学会的技能应拒绝且不改存档和 rev', async () => { seed(); await rejectedUnchanged('skill.learn',{id:'strike'}); });
  it('skill.learn 等级不足应拒绝且不改存档和 rev', async () => { seed(); const skill=Object.values(G().common.skills).find(x=>x.unlockLevel>saved().adventure.level); expect(skill).toBeTruthy(); await rejectedUnchanged('skill.learn',{id:skill!.id}); });
  it('pet.release 童话宠物应拒绝且不改存档和 rev', async () => { seed(s=>{s.pets.push({uid:'story',base:'red_hood',level:1,exp:0},{uid:'other',base:'ember_kit',level:1,exp:0});s.activePet='other';}); await rejectedUnchanged('pet.release',{uid:'story'}); });
  it('pet.release 唯一出战宠物应拒绝且不改存档和 rev', async () => { seed(s=>{s.pets.push({uid:'only',base:'ember_kit',level:1,exp:0});s.activePet='only';}); await rejectedUnchanged('pet.release',{uid:'only'}); });
});

describe('时钟和答题刷分', () => {
  it('篡改 settings.clockOffsetDays 再签到仍应拒绝第二次', async () => { seed(); expect((await act('checkin.claim')).status).toBe(200); const forged=structuredClone(saved()); forged.settings.clockOffsetDays=1; await put(forged); expect(saved().settings.clockOffsetDays).toBe(0); await rejectedUnchanged('checkin.claim',{},'already_claimed'); });
  it('learn.answer ms 太小应拒绝且不改存档和 rev', async () => { seed(); const p=queue(saved(),dayOf(now),now)[0]; await rejectedUnchanged('learn.answer',{itemId:p.item.id,source:p.source,questionType:'word.meet',correct:true,ms:1},'too_fast'); });
  it('同一分钟高频 learn.answer 应拒绝且不改存档和 rev', async () => { seed(); for(let i=0;i<cfg().actMaxAnswersPerMin;i++){ const p=queue(saved(),dayOf(now),now)[0]; const r=await act('learn.answer',{itemId:p.item.id,source:p.source,questionType:'word.meet',correct:false,ms:cfg().actMinAnswerMs}); expect(r.status).toBe(200); } const p=queue(saved(),dayOf(now),now)[0]; await rejectedUnchanged('learn.answer',{itemId:p.item.id,source:p.source,questionType:'word.meet',correct:true,ms:cfg().actMinAnswerMs},'too_many'); });
  it('learn.answer 不存在的 itemId 应拒绝且不改存档和 rev', async () => { seed(); await rejectedUnchanged('learn.answer',{itemId:'not_a_word',source:'new',questionType:'word.meet',correct:true,ms:3000},'bad_item'); });
  it('learn.answer 伪造 source=new 不能给已存在知识条目更多积分', async () => { seed(); const id=G().knowledge.words[0].id; patch(s=>{s.knowledge[id]={stage:1,stageCorrect:0,ladderDone:false,firstDay:dayOf(now),lastSeen:0,review:null,mastered:false,masteredDay:null,rusty:false,today:{day:dayOf(now),correct:0,wrong:0,nodeDone:false,retry:false},fsrs:null,seen:1,right:0};}); const before=saved().currencies.points; const r=await act('learn.answer',{itemId:id,source:'new',questionType:'word.meet',correct:true,ms:3000}); expect(r.status).toBe(200); expect(r.body.result.source).not.toBe('new'); expect(saved().currencies.points-before).toBeLessThan(cfg().points.new); });
});

describe('並发与拒绝原子性', () => {
  it('相同 baseRev 并发提交两个动作应只成功一个', async () => { seed(); const baseRev=current().rev; const [a,b]=await Promise.all([act('checkin.claim',{},baseRev),act('checkin.claim',{},baseRev)]); expect([a.status,b.status].filter(s=>s===200)).toHaveLength(1); expect([a.status,b.status].filter(s=>s===409)).toHaveLength(1); expect(current().rev).toBe(baseRev+1); });
  it('被拒绝的动作不应改存档或增加 rev', async () => { seed(); const before=current(); const r=await act('checkin.claim'); expect(r.status).toBe(200); const after=current(); const denied=await act('checkin.claim'); expect(denied.status).toBe(422); expect(current()).toEqual(after); expect(current().rev).toBe(before.rev+1); });
});


