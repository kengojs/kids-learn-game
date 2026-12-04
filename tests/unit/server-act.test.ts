/* POST /api/act and the whitelisted PUT (online-server-spec §2.3–2.5, §2.7): the server computes every result, and the
   usual ways of cheating get nowhere. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp, type ServerConfig } from '../../server/app';
import { mergeClientSave } from '../../server/merge';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { SAVE_VERSION, dayOf, newSave, type SaveData } from '../../src/core/progress/save';
import { queue } from '../../src/core/learn/engine';

beforeAll(loadTestContent);

class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
let store: MemoryStore, server: Server | null = null, base = '', now = 0, token = '', userId = '';
const phone = '13812345678';

async function boot(config: ServerConfig = {}) {
  store = new MemoryStore();
  now = 1_800_000_000_000;
  server = createServer(createApp({ store, clock: () => now, rng: () => 0.5, sms: { send: async () => {} }, config: { devSmsCode: true, trialDays: 7, minClientVersion: 7, ...config } }));
  await new Promise<void>(resolve => server!.listen(0, '::1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no address');
  base = `http://[::1]:${address.port}`;
  const { devCode } = await (await post('/api/auth/send-code', { phone })).json() as any;
  ({ token, userId } = await (await post('/api/auth/login', { phone, code: devCode })).json() as any);
}
beforeEach(() => boot());
afterEach(async () => {
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  server = null;
  store.close?.();
});

const hdrs = () => ({ authorization: `Bearer ${token}`, 'x-client-version': '7', 'content-type': 'application/json' });
const post = (path: string, body: unknown) => fetch(base + path, { method: 'POST', headers: hdrs(), body: JSON.stringify(body) });
const rev = () => store.getSave(userId)?.rev ?? 0;
const stored = () => store.getSave(userId)!.data as SaveData;
/** put a save straight into the store (as if the child had played this far) */
function seed(edit: (s: SaveData) => void = () => {}) {
  const s = freshSave();
  s.profile!.createdAt = now;
  edit(s);
  const cur = store.getSave(userId);
  store.putSave(userId, { version: SAVE_VERSION, rev: (cur?.rev ?? 0) + 1, updatedAt: now, data: s });
}
/** change the stored save in place (what the server already holds) */
function patch(edit: (s: SaveData) => void) {
  const cur = store.getSave(userId)!;
  const s = structuredClone(cur.data) as SaveData;
  edit(s);
  store.putSave(userId, { ...cur, data: s });
}
async function act(name: string, args: unknown = {}, baseRev = rev()) {
  const res = await post('/api/act', { name, args, baseRev });
  return { status: res.status, body: await res.json() as any };
}
const putSave = (data: unknown, baseRev = rev()) =>
  fetch(base + '/api/save', { method: 'PUT', headers: hdrs(), body: JSON.stringify({ baseRev, data }) });
/** answer n questions through learn.answer, three seconds each */
async function answer(n: number) {
  for (let i = 0; i < n; i++) {
    now += 3000;
    const p = queue(stored(), dayOf(now), now)[0];
    const r = await act('learn.answer', { itemId: p.item.id, source: p.source, questionType: 'word.meet', correct: true, ms: 3000 });
    expect(r.status).toBe(200);
  }
}

describe('POST /api/act', () => {
  it('learn.answer also logs the answer for the parent report, so the device sends one request per answer', async () => {
    seed();
    await answer(2);
    const ev = store.learnEvents(userId, 0);
    expect(ev.length).toBe(2);
    expect(ev[0]).toMatchObject({ questionType: 'word.meet', correct: true, ms: 3000 });
  });
  it('runs an action on the server copy and returns the new save, rev and result', async () => {
    seed();
    const r = await act('checkin.claim');
    expect(r.status).toBe(200);
    expect(r.body.rev).toBe(2);
    expect(r.body.result.gains).toBeTruthy();
    expect(r.body.save.checkin.lastDay).toBe(dayOf(now));
    expect(rev()).toBe(2);
    expect(stored().checkin.lastDay).toBe(dayOf(now));
  });
  it('a refused action changes neither the save nor rev (a second check-in the same day)', async () => {
    seed();
    await act('checkin.claim');
    const before = store.getSave(userId);
    const r = await act('checkin.claim');
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: 'bad_action', code: 'already_claimed' });
    expect(store.getSave(userId)).toEqual(before);
  });
  it('answers 409 with the server save on a stale baseRev', async () => {
    seed();
    const r = await act('checkin.claim', {}, 0);
    expect(r.status).toBe(409);
    expect(r.body.server.rev).toBe(1);
  });
  it('refuses an unknown action', async () => {
    seed();
    expect((await act('gold.give', { n: 1e6 })).body.code).toBe('unknown_action');
  });
  it('answers 402 locked once the trial is over', async () => {
    seed();
    expect((await act('checkin.claim')).status).toBe(200);
    now += 8 * 86_400_000;
    const r = await act('checkin.claim');
    expect(r.status).toBe(402);
    expect(r.body.error).toBe('locked');
  });
  it('a second chest or quest turn-in is refused', async () => {
    seed(s => { s.regions.xinxin_meadow = { chapter: 2, quests: { q_pipi_feather: 'active' }, questProgress: {}, bond: {}, cleared: false, flags: {}, wins: {} }; s.inventory.items.soft_feather = 6; });
    expect((await act('explore.chest', { regionId: 'xinxin_meadow', exploreId: 'crossroads', index: 0 })).status).toBe(200);
    expect((await act('explore.chest', { regionId: 'xinxin_meadow', exploreId: 'crossroads', index: 0 })).body.code).toBe('already_claimed');
    expect((await act('quest.turnIn', { regionId: 'xinxin_meadow', questId: 'q_pipi_feather' })).status).toBe(200);
    expect((await act('quest.turnIn', { regionId: 'xinxin_meadow', questId: 'q_pipi_feather' })).body.code).toBe('already_claimed');
  });
  it('debug.grant is refused unless the server runs with DEV_CHEATS', async () => {
    seed();
    expect((await act('debug.grant', { gold: 1000 })).body.code).toBe('not_dev');
    await new Promise<void>(resolve => server!.close(() => resolve()));
    await boot({ devCheats: true });
    seed();
    const gold = stored().currencies.gold;
    expect((await act('debug.grant', { gold: 1000 })).status).toBe(200);
    expect(stored().currencies.gold).toBe(gold + 1000);
  });
  it('a forged hatch "all right" is refused', async () => {
    seed(s => { s.inventory.items.egg_ember = 1; });
    expect((await act('egg.hatch', { id: 'egg_ember', allRight: true })).body.code).toBe('bad_hatch');
    await answer(cfg().hatchQuestions);
    expect((await act('egg.hatch', { id: 'egg_ember', allRight: true })).status).toBe(200);
  });
});

describe('battle tickets', () => {
  const start = async (battleId = 'b_tut1') => (await act('battle.start', { kind: 'region', regionId: 'xinxin_meadow', battleId })).body.result.ticket;
  const finish = (ticketId: string, extra: object = {}) => act('battle.finish', { ticketId, won: true, vit: { hp: 10, mp: 5 }, potions: {}, pets: [], ...extra });
  const ready = () => seed(s => { s.regions.xinxin_meadow = { chapter: 0, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: { 'read:ch1': true }, wins: {} }; });

  it('a won battle with its ticket pays out', async () => {
    ready();
    const t = await start();
    await answer(1);
    const r = await finish(t.id);
    expect(r.status).toBe(200);
    expect(r.body.result.gains.exp).toBeGreaterThan(0);
    expect(stored().regions.xinxin_meadow.wins.b_tut1).toBe(1);
    expect(stored().online?.ticket).toBeUndefined();
  });
  it('finishing without a ticket, or with someone else\'s, is refused', async () => {
    ready();
    expect((await finish('t_made_up')).body.code).toBe('bad_ticket');
    const t = await start();
    await answer(1);
    expect((await finish(t.id + 'x')).body.code).toBe('bad_ticket');
    expect((await finish(t.id)).status).toBe(200);
    expect((await finish(t.id)).body.code).toBe('bad_ticket');
  });
  it('a win with fewer answers than enemies is refused', async () => {
    ready();
    const t = await start();
    now += 60_000;
    expect((await finish(t.id)).body.code).toBe('too_few_answers');
  });
  it('answering faster than a child can is refused', async () => {
    ready();
    const t = await start();
    patch(s => { s.stats.answered += 10; });
    now += 1000;
    expect((await finish(t.id)).body.code).toBe('too_fast');
  });
  it('too big a level gap is refused', async () => {
    ready();
    const t = await start();
    patch(s => { s.online!.ticket!.recLevel = s.adventure.level + cfg().actMaxUnderLevel + 1; });
    await answer(1);
    expect((await finish(t.id)).body.code).toBe('level_gap');
  });
  it('kills sent by the device count for nothing', async () => {
    seed(s => { s.regions.xinxin_meadow = { chapter: 5, quests: { q_chief_pigs: 'active' }, questProgress: {}, bond: {}, cleared: false, flags: {}, wins: { f_mud: 1 } }; });
    const t = await start('f_mud');
    await answer(2);
    const r = await finish(t.id, { kills: { mud_pig: 99 } });
    expect(r.status).toBe(200);
    expect(stored().regions.xinxin_meadow.questProgress.q_chief_pigs).toBe(1);
  });
  it('a potion the hero does not have is refused; one they have is used up', async () => {
    ready();
    const t = await start();
    await answer(1);
    expect((await finish(t.id, { potions: { potion_s: 1 } })).body.code).toBe('no_potion');
    patch(s => { s.inventory.items.potion_s = 2; });
    // lost, so no drops muddle the count
    expect((await finish(t.id, { won: false, potions: { potion_s: 1 } })).status).toBe(200);
    expect(stored().inventory.items.potion_s).toBe(1);
  });
  it('HP sent back is kept within the hero\'s range', async () => {
    ready();
    const t = await start();
    await answer(1);
    const r = await finish(t.id, { vit: { hp: 1e9, mp: 1e9 } });
    expect(r.status).toBe(200);
    expect(stored().adventure.vit?.hp ?? 0).toBeLessThan(1e6);
  });
});

describe('daily upkeep and the server clock', () => {
  it('GET /api/save rolls the day\'s commissions on the server date', async () => {
    seed(s => { s.daily = { day: 1, commissions: [] }; });
    const body = await (await fetch(base + '/api/save', { headers: hdrs() })).json() as any;
    expect(body.data.daily.day).toBe(dayOf(now));
    expect(body.data.subscription.status).toBe('trial');
  });
  it('the save\'s debug clock gives no extra check-in on a real server', async () => {
    seed();
    expect((await act('checkin.claim')).status).toBe(200);
    expect((await putSave({ ...stored(), settings: { ...stored().settings, clockOffsetDays: 5 } })).status).toBe(200);
    expect(stored().settings.clockOffsetDays).toBe(0);
    patch(s => { s.settings.clockOffsetDays = 5; });
    expect((await act('checkin.claim')).body.code).toBe('already_claimed');
  });
  it('with DEV_CHEATS the debug clock moves the server day', async () => {
    await new Promise<void>(resolve => server!.close(() => resolve()));
    await boot({ devCheats: true });
    seed();
    expect((await act('checkin.claim')).status).toBe(200);
    expect((await putSave({ ...stored(), settings: { ...stored().settings, clockOffsetDays: 1 } })).status).toBe(200);
    expect((await act('checkin.claim')).status).toBe(200);
  });
});

describe('PUT /api/save whitelist', () => {
  it('ignores gold, equipment and level from the device but keeps settings', async () => {
    seed();
    const s = stored(), gold = s.currencies.gold, level = s.adventure.level;
    const forged = structuredClone(s);
    forged.currencies.gold = 999_999; forged.adventure.level = 99;
    forged.inventory.equipment.push({ uid: 'e_fake', base: 'grass_wand', rarity: 'gold', enhance: 15, affixes: [] } as any);
    forged.settings.muted = !s.settings.muted;
    expect((await putSave(forged)).status).toBe(200);
    expect(stored().currencies.gold).toBe(gold);
    expect(stored().adventure.level).toBe(level);
    expect(stored().inventory.equipment).toHaveLength(0);
    expect(stored().settings.muted).toBe(!s.settings.muted);
    expect(rev()).toBe(2);
  });
});

describe('mergeClientSave', () => {
  const server = () => { const s = freshSave(); s.skills.owned = { strike: 1, fireball: 1 }; s.skills.loadout = ['strike']; return s; };
  it('takes only the whitelisted fields', () => {
    const s = server(), c = structuredClone(s) as any;
    c.currencies.gold = 1e9; c.pets.push({ uid: 'x', base: 'ember_kit', level: 50, exp: 0 }); c.stats.answered = 9999;
    c.learn.placed = true; c.learn.band = G().knowledge.bands[1].id; c.savedAt = 123;
    const out = mergeClientSave(s, c);
    expect(out.currencies.gold).toBe(s.currencies.gold);
    expect(out.pets).toEqual(s.pets);
    expect(out.stats.answered).toBe(s.stats.answered);
    expect(out.learn.placed).toBe(true);
    expect(out.learn.band).toBe(G().knowledge.bands[1].id);
    expect(out.savedAt).toBe(123);
  });
  it('the loadout keeps owned skills only, no more than the slots', () => {
    const s = server(), c = structuredClone(s);
    c.skills.loadout = ['fireball', 'heal_song', 'strike', 'strike'];
    c.skills.owned.heal_song = 9;
    const out = mergeClientSave(s, c);
    expect(out.skills.loadout).toEqual(['fireball', 'strike'].slice(0, Math.min(cfg().loadoutMax, s.skills.slots)));
    expect(out.skills.owned.heal_song).toBeUndefined();
  });
  it('currentRegion only to an open region', () => {
    const s = server(), locked = G().regions.find(r => r.unlockAfter)!;
    expect(mergeClientSave(s, { ...s, currentRegion: locked.id }).currentRegion).toBe(s.currentRegion);
    s.regions[locked.unlockAfter!] = { chapter: 9, quests: {}, questProgress: {}, bond: {}, cleared: true, flags: {}, wins: {} };
    expect(mergeClientSave(s, { ...s, currentRegion: locked.id }).currentRegion).toBe(locked.id);
  });
  it('story vars: only names the story declares, only for regions already started', () => {
    const s = server(), r = G().regions.find(x => (x.inkVars ?? []).length)!;
    s.regions[r.id] = { chapter: 1, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: {}, wins: {} };
    const c = structuredClone(s);
    c.regions[r.id].vars = { [r.inkVars![0]]: 3, hacked: 1 };
    c.regions[r.id].chapter = 99; c.regions[r.id].cleared = true;
    const out = mergeClientSave(s, c);
    expect(out.regions[r.id].vars).toEqual({ [r.inkVars![0]]: 3 });
    expect(out.regions[r.id].chapter).toBe(1);
    expect(out.regions[r.id].cleared).toBe(false);
  });
  it('clockOffsetDays only on a DEV_CHEATS server', () => {
    const s = server(), c = structuredClone(s);
    c.settings.clockOffsetDays = 3;
    expect(mergeClientSave(s, c).settings.clockOffsetDays).toBe(0);
    expect(mergeClientSave(s, c, { dev: true }).settings.clockOffsetDays).toBe(3);
  });
});

describe('review fixes (Claude)', () => {
  it('one answer may win a fight against up to actKillsPerAnswer enemies', async () => {
    seed(s => { s.regions.xinxin_meadow = { chapter: 0, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: { 'read:ch1': true }, wins: {} }; });
    const t = (await act('battle.start', { kind: 'region', regionId: 'xinxin_meadow', battleId: 'b_tut1' })).body.result.ticket;
    const one = stored().online!.ticket!.roster[0];
    patch(s => { s.online!.ticket!.roster = Array(cfg().actKillsPerAnswer).fill(one); });
    await answer(1);
    expect((await act('battle.finish', { ticketId: t.id, won: true, vit: { hp: 10, mp: 5 }, potions: {}, pets: [] })).status).toBe(200);
  });
  it('with legacy import off, an account\'s first upload cannot bring forged riches', async () => {
    await new Promise<void>(resolve => server!.close(() => resolve()));
    await boot({ legacyImport: false });
    const forged = freshSave();
    forged.currencies.gold = 999999;
    forged.settings.muted = true;
    const res = await fetch(base + '/api/save', { method: 'PUT', headers: hdrs(), body: JSON.stringify({ baseRev: rev(), data: forged }) });
    expect(res.status).toBe(200);
    expect(stored().currencies.gold).toBe(newSave(0).currencies.gold);
    expect(stored().settings.muted).toBe(true);
  });
});

describe('PK over POST /api/act (GDD §12.3.3)', () => {
  it('fights another player\'s stored hero, never oneself, and the win lands on the PK board', async () => {
    seed(s => { s.adventure.level = 8; openFeatures(s); });
    const other = store.createUser('13900000001', now).id, o = newSave(now);
    o.version = SAVE_VERSION; o.profile = { heroName: '对手', avatar: 'boy1', createdAt: now, playerId: 'p_o' }; o.adventure.level = 9;
    store.putSave(other, { version: SAVE_VERSION, rev: 1, updatedAt: now, data: o });
    expect((await act('battle.start', { kind: 'pk', opponent: userId })).status).toBe(422); // not myself
    const start = await act('battle.start', { kind: 'pk', opponent: other });
    expect(start.status).toBe(200);
    expect(start.body.result.pk).toMatchObject({ name: '对手', level: 9 });
    expect(JSON.stringify(start.body.result)).not.toContain('13900000001'); // no phone, no save handed over
    await answer(2);
    now += 10_000;
    const fin = await act('battle.finish', { ticketId: start.body.result.ticket.id, won: true, vit: { hp: 1, mp: 0 }, potions: {}, pets: [] });
    expect(fin.status).toBe(200);
    expect(fin.body.result.pk.gain).toBeGreaterThan(0);
    const page = await (await fetch(base + '/api/rank?board=pk&period=all&scope=all', { headers: hdrs() })).json() as any;
    expect(page.me).toMatchObject({ rank: 1, value: fin.body.result.pk.score });
    expect(page.rows.map((r: any) => r.player.name)).toContain('对手'); // listed as a challenger (no points yet)
  });
});
