/* Magic chests in exploration scenes (GDD §10.4.1) and the 地宫 equipment drop rate (§5.8): how many chests a scene
   has and where they stand, the slot order (round and round), the book-level pick, one opening per chest, and the
   chest quality weights; all numbers from the config table. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg, region } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { chestCount, chestSpots, chestBase, openChest, chestOpened, nextChestSlot, chestQuality } from '../../src/story/chests';
import { dungeonMonster } from '../../src/core/progress/dungeon';

beforeAll(loadTestContent);
const R = 'billy_goats', SCENE = 'dry_hill';

describe('the config', () => {
  it('has one chest a scene opened by 3 right answers, the slot order and quality weights, and the higher 地宫 drop rate', () => {
    expect(cfg().chestMin).toBe(1);
    expect(cfg().chestMax).toBe(1);
    expect(cfg().chestAnswers).toBe(3);
    expect(cfg().chestSlots).toEqual(['weapon', 'body', 'head', 'feet', 'hands', 'acc', 'acc']);
    expect(cfg().chestQuality).toEqual({ white: 40, green: 35, blue: 20, purple: 5 });
    expect(cfg().dungeon.equipRate).toBe(0.08);
    const m = dungeonMonster(Object.keys(G().common.dungeonMonsters)[0], 5);
    expect(m.drops.filter(d => d.item.startsWith('equip:')).every(d => d.rate === 0.08)).toBe(true);
  });
});

describe('chests in a scene', () => {
  it('every scene of every book has exactly one chest (the 宝箱关卡), the same every time', () => {
    for (const r of G().regions) for (const id of Object.keys(r.explores ?? {})) {
      const n = chestCount(id);
      expect(n).toBeGreaterThanOrEqual(cfg().chestMin);
      expect(n).toBeLessThanOrEqual(cfg().chestMax);
      expect(chestCount(id)).toBe(n);
    }
  });
  it('stand inside the play area, clear of every object and apart from each other', () => {
    for (const r of G().regions) for (const def of Object.values(r.explores ?? {})) {
      const spots = chestSpots(def, chestCount(def.id));
      for (const s of spots) {
        expect(s.x).toBeGreaterThanOrEqual(110); expect(s.x).toBeLessThanOrEqual(1170);
        expect(s.y).toBeGreaterThanOrEqual(400); expect(s.y).toBeLessThanOrEqual(570);
        for (const o of def.objects) {
          const rad = (o.box ? Math.max(o.box[0], o.box[1]) : (o.size ?? 60) * (o.hidden ? 1.5 : 1)) / 2;
          expect(Math.hypot(s.x - o.x, s.y - o.y), `${r.id}/${def.id} chest at ${s.x},${s.y} vs ${o.id}`).toBeGreaterThan(rad);
        }
      }
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++)
        expect(Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y)).toBeGreaterThanOrEqual(92);
      expect(chestSpots(def, spots.length)).toEqual(spots);
    }
  });
});

describe('what a chest gives', () => {
  it('goes through the slot order, then starts again', () => {
    const s = freshSave(), rng = makeRng(7), order = cfg().chestSlots;
    const slots: string[] = [];
    // one chest a scene: open them across every book so the order wraps round
    for (const r of G().regions) for (const id of Object.keys(r.explores ?? {}))
      for (let i = 0; i < chestCount(id); i++) slots.push(G().common.equipment[openChest(s, r.id, id, i, rng)!.base].slot);
    expect(slots.length).toBeGreaterThan(order.length);
    slots.forEach((sl, i) => expect(sl).toBe(order[i % order.length]));
    expect(s.chests).toBe(slots.length);
  });
  it('picks the best piece not above the book top level, a weapon of the hero weapon type', () => {
    const s = freshSave(), L = region(R).recLevel[1];
    for (const slot of ['weapon', 'body', 'head', 'feet', 'hands', 'acc'] as const) {
      const e = G().common.equipment[chestBase(s, R, slot)];
      expect(e.slot).toBe(slot);
      expect(e.level).toBeLessThanOrEqual(L);
      expect(e.quality).toBe('white');
      const better = Object.values(G().common.equipment).filter(x => x.slot === slot && x.quality === 'white' && x.level <= L && x.level > e.level && (slot !== 'weapon' || x.wtype === 'staff'));
      expect(better, slot).toEqual([]);
    }
    expect(G().common.equipment[chestBase(s, R, 'weapon')].wtype).toBe('staff'); // no weapon worn = 法杖
    // a later book gives higher-level pieces
    expect(G().common.equipment[chestBase(s, 'wizard_oz', 'body')].level).toBeGreaterThan(G().common.equipment[chestBase(s, R, 'body')].level);
  });
  it('opens each chest once, and puts the piece in the bag', () => {
    const s = freshSave(), rng = makeRng(3);
    expect(nextChestSlot(s)).toBe('weapon');
    const e = openChest(s, R, SCENE, 0, rng);
    expect(e).not.toBeNull();
    expect(s.inventory.equipment).toContain(e);
    expect(chestOpened(R, SCENE, 0)).toBe(true);
    expect(openChest(s, R, SCENE, 0, rng)).toBeNull();
    expect(openChest(s, R, SCENE, 99, rng)).toBeNull();
    expect(s.chests).toBe(1);
    expect(nextChestSlot(s)).toBe('body');
  });
  it('rolls only the qualities in the weights, roughly in their shares', () => {
    const rng = makeRng(11), n = 4000, seen: Record<string, number> = {};
    for (let i = 0; i < n; i++) { const q = chestQuality(rng); seen[q] = (seen[q] ?? 0) + 1; }
    expect(Object.keys(seen).sort()).toEqual(['blue', 'green', 'purple', 'white']);
    expect(seen.white / n).toBeCloseTo(0.4, 1);
    expect(seen.purple / n).toBeLessThan(0.1);
  });
});
