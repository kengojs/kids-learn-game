/* The 2026-11-19 pass: salvage by colour and level (GDD §7.5), synthesis shards by average level (§7.4), boss moves and
   helpers, the boss rematch with better drops (§10.1), and pet points that follow each pet's own starting stats (§8). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { shardsFor, synthShardsFor, synthCheck, salvage } from '../../src/core/forge/forge';
import { newEquip, givePet } from '../../src/core/progress/adventure';
import { createBattle, beginRound, runRound, heroOf, partyOf } from '../../src/core/battle/battle';
import { bossRematch } from '../../src/story/story';
import { petPointGain, allocPet } from '../../src/core/progress/points';
import { petInstStats } from '../../src/core/stats/stats';
import { regionState } from '../../src/core/progress/save';
import { cfg, G, region } from '../../src/core/data/content';
import { itemSellPrice, equipSellPrice } from '../../src/core/progress/shop';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const QI = ['white', 'green', 'blue', 'purple', 'orange', 'red'];

describe('salvage by colour and level', () => {
  it('a level 1 white piece gives one shard', () => {
    const s = freshSave();
    expect(shardsFor(newEquip(s, 'wood_wand', 'white', makeRng(1)))).toBe(1);
  });
  it('a higher level piece gives more shards', () => {
    const s = freshSave();
    const low = shardsFor(newEquip(s, 'wood_wand', 'white', makeRng(1))), high = shardsFor(newEquip(s, 'spoon_hammer', 'white', makeRng(1)));
    expect(G().common.equipment.spoon_hammer.level).toBeGreaterThan(G().common.equipment.wood_wand.level);
    expect(high).toBeGreaterThan(low);
    expect(high).toBe(1 + Math.floor(G().common.equipment.spoon_hammer.level / cfg().salvageLevelStep));
  });
  it('a better colour gives more shards', () => {
    const s = freshSave();
    expect(shardsFor(newEquip(s, 'brick_helm', 'purple', makeRng(1)))).toBeGreaterThan(shardsFor(newEquip(s, 'brick_helm', 'green', makeRng(1))));
  });
  it('the colour multiplies the level part (2026-12-11), never below the colour base', () => {
    const c = cfg(), eq = Object.values(G().common.equipment).filter(e => !e.effectId && !e.pvp);
    const hi = eq.reduce((a, e) => e.level > a.level ? e : a), lv1 = eq.find(e => e.level === 1)!;
    const n = (base: string, quality: string) => shardsFor({ base, quality: quality as never });
    const byLevel = 1 + Math.floor(hi.level / c.salvageLevelStep);
    expect(n(hi.id, 'white')).toBe(byLevel);
    expect(n(hi.id, 'red')).toBe(Math.ceil(byLevel * c.salvageQualityMul.red - 1e-9));
    const order = ['white', 'green', 'blue', 'purple', 'orange', 'red'];
    for (let i = 1; i < order.length; i++) expect(n(hi.id, order[i])).toBeGreaterThan(n(hi.id, order[i - 1]));
    for (const q of G().common.qualities.filter(q => q.id !== 'set')) expect(n(lv1.id, q.id)).toBeGreaterThanOrEqual(q.shards);
  });
  it('salvaging a piece and selling its shards never beats selling the piece much', () => {
    const eq = Object.values(G().common.equipment).filter(e => !e.effectId && !e.pvp);
    const hi = eq.reduce((a, e) => e.level > a.level ? e : a);
    for (const q of ['white', 'green', 'blue', 'purple', 'orange', 'red']) {
      const shards = shardsFor({ base: hi.id, quality: q as never }) * itemSellPrice('shard_' + q);
      expect(shards).toBeLessThan(equipSellPrice({ base: hi.id, quality: q, enhance: 0 }) * 1.5);
    }
  });
  it('salvage pays out that many shards', () => {
    const s = freshSave(), e = newEquip(s, 'spoon_hammer', 'blue', makeRng(1)); s.inventory.equipment.push(e);
    const n = shardsFor(e);
    expect(salvage(s, e.uid)).toMatchObject({ ok: true, shards: n });
    expect(s.inventory.items.shard_blue).toBe(n);
  });
});

describe('synthesis shards by average level', () => {
  it('needs more shards the higher the three pieces are', () => {
    expect(synthShardsFor([1, 1, 1])).toBe(cfg().synthShards);
    expect(synthShardsFor([16, 16, 16])).toBeGreaterThan(synthShardsFor([1, 1, 1]));
  });
  it('the synthesis check asks for the level-based count', () => {
    const s = freshSave();
    const three = [0, 1, 2].map(i => { const e = newEquip(s, 'brick_helm', 'white', makeRng(i + 1)); s.inventory.equipment.push(e); return e.uid; });
    const need = synthShardsFor([G().common.equipment.brick_helm.level]);
    expect(need).toBeGreaterThan(1);
    s.inventory.items.shard_white = need - 1;
    expect(synthCheck(s, three).ok).toBe(false);
    s.inventory.items.shard_white = need;
    expect(synthCheck(s, three)).toMatchObject({ ok: true, shards: need });
  });
});

describe('boss moves', () => {
  const bossFight = () => {
    const s = freshSave(); s.adventure.level = 13; givePet(s, 'sprout_bunny', 13);
    const rng = makeRng(3), b = createBattle(s, 'p_boss', rng);
    beginRound(b, rng);
    return { s, b, rng, boss: b.enemies[0] };
  };
  it('every storybook boss only attacks: a sweep and a skill attack, a drain in phase 2, and a helper it calls at phase 2', () => {
    for (const id of ['xinxin_meadow', 'three_pigs', 'jack_beanstalk']) {
      const boss = Object.values(region(id).monsters).find(m => m.boss)!;
      const kinds = (p: number) => boss.intents.filter(i => (i.phase ?? 1) === p).map(i => i.kind);
      expect(kinds(1)).toEqual(expect.arrayContaining(['sweep', 'skill']));
      expect(kinds(2)).toEqual(expect.arrayContaining(['sweep', 'drain']));
      boss.intents.forEach(i => expect(['attack', 'skill', 'sweep', 'drain']).toContain(i.kind));
      expect(boss.intents.some(i => !!i.summon)).toBe(true);
    }
  });
  it('a sweep hits the hero and the pet in one move', () => {
    const { b, rng, boss } = bossFight();
    boss.intent = { kind: 'sweep', power: 0.7, weight: 1 };
    const ev = runRound(b, {}, {}, rng);
    const hitBy = ev.filter(e => e.k === 'hit' && e.from === boss.key && (e as { skill?: string }).skill === 'sweep').map(e => (e as { to: string }).to);
    expect(new Set(hitBy).size).toBe(b.allies.filter(a => a.side === 'ally').length);
  });
  it('a drain heals the boss by part of the damage', () => {
    const { b, rng, boss } = bossFight();
    boss.hp = Math.round(boss.maxHp * 0.6);
    boss.intent = { kind: 'drain', power: 1.2, weight: 1, value: 0.5 }; boss.aim = heroOf(b, 'me').key;
    const ev = runRound(b, {}, {}, rng);
    expect(ev.some(e => e.k === 'heal' && (e as { to: string }).to === boss.key)).toBe(true);
  });
  it('a boss reaching phase 2 calls no helper mid-fight (2026-12-12: helpers come at the start), so the line-up stays put', () => {
    const { b, rng, boss } = bossFight();
    boss.hp = Math.round(boss.maxHp * boss.monster!.phase2At) + 5;
    boss.intent = { kind: 'attack', power: 1, weight: 1 };
    const h = heroOf(b, 'me');
    h.stats.atk = 999; // one hit takes it under the line
    const before = b.enemies.length;
    runRound(b, { [h.key]: { kind: 'attack', target: boss.key } }, { me: true }, rng);
    expect(boss.phase).toBe(2);
    expect(b.enemies.length).toBe(before);
    void partyOf;
  });
});

describe('boss rematch and boss drops', () => {
  it('the rematch opens once the story boss is beaten', () => {
    freshSave();
    expect(bossRematch('three_pigs')).toBeNull();
    regionState('three_pigs').wins.p_boss = 1;
    expect(bossRematch('three_pigs')?.id).toBe('p_boss');
  });
  it('a boss drops better colours than other monsters', () => {
    const avg = (t: Record<string, number | undefined>) => {
      const tot = Object.values(t).reduce<number>((a, b) => a + (b ?? 0), 0);
      return Object.entries(t).reduce((a, [q, w]) => a + QI.indexOf(q) * (w ?? 0), 0) / tot;
    };
    expect(avg(cfg().bossDropQuality)).toBeGreaterThan(avg(cfg().dropQuality));
  });
});

describe('pet points follow the pet', () => {
  it('a hard-hitting pet gets more attack per point than a sturdy one, and less defence', () => {
    const s = freshSave();
    const fox = givePet(s, 'ember_kit', 5)!, pig = givePet(s, 'brick_pig', 5)!;
    const f = petPointGain(fox), p = petPointGain(pig);
    // an 攻击 point gives 物理攻击, a 魔力 point 魔力 + 魔法攻击 (2026-12-03); both attacks follow the pet's 攻击 shape
    expect(f.atk.patk).toBeGreaterThan(p.atk.patk);
    expect(f.mp.matk).toBeGreaterThan(p.mp.matk);
    expect(p.def.def).toBeGreaterThan(f.def.def);
  });
  it('every gain stays inside the configured range, scaled by the species growth rate', () => {
    const s = freshSave(), [lo, hi] = cfg().petPointMul;
    for (const id of Object.keys(G().common.pets).slice(0, 8)) {
      // a full-aptitude pet: growthRate = the species rate (GDD §8, 2026-12-11)
      const rate = G().common.pets[id].rate ?? 1;
      const g = petPointGain({ uid: 'x', base: id, level: 5, exp: 0 });
      for (const k of Object.keys(cfg().pointStats)) for (const [a, v] of Object.entries(cfg().heroPointStats![k])) {
        expect(g[k][a]).toBeGreaterThanOrEqual(Math.round(v * lo * rate * 10) / 10 - 0.05);
        expect(g[k][a]).toBeLessThanOrEqual(Math.round(v * hi * rate * 10) / 10 + 0.05);
      }
    }
    void s;
  });
  it('the pet sheet adds the pet\'s own gain per point', () => {
    const s = freshSave(), fox = givePet(s, 'ember_kit', 5)!;
    const before = petInstStats(fox).stats;
    expect(allocPet(fox, 'atk', 3)).toBe(true);
    expect(allocPet(fox, 'mp', 1)).toBe(true);
    const after = petInstStats(fox).stats;
    expect(after.atk).toBe(before.atk); // the shared 攻击 stays
    // 火花狐 is a mixed 物理 · 暴击 / 魔法 · 法术暴击 pet (2026-12-12), so it already has some 魔法攻击
    expect(after.patk).toBe((before.patk ?? 0) + Math.round(3 * petPointGain(fox).atk.patk));
    expect(after.matk).toBe((before.matk ?? 0) + Math.round(petPointGain(fox).mp.matk));
  });
});
