import { describe, it, expect, beforeAll } from 'vitest';
import { makeRng } from '../../src/core/rng';
import { migrate, newSave, SAVE_VERSION } from '../../src/core/progress/save';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { ConflictError } from '../../src/core/api/api';
import { loadTestContent, freshSave } from './helpers';
import { heroStats, counter, levelStats } from '../../src/core/stats/stats';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

describe('rng', () => {
  it('replays the same sequence for a seed', () => {
    const a = makeRng(42), b = makeRng(42);
    expect([a(), a(), a.int(1, 6)]).toEqual([b(), b(), b.int(1, 6)]);
  });
  it('is roughly uniform', () => {
    const r = makeRng(7); let hits = 0;
    for (let i = 0; i < 20000; i++) if (r.chance(0.3)) hits++;
    expect(hits / 20000).toBeGreaterThan(0.28); expect(hits / 20000).toBeLessThan(0.32);
  });
});

describe('save', () => {
  it('starts a clean character for an unversioned save', () => {
    const s = migrate({ currencies: { gold: 99 } });
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.currencies.gold).toBe(newSave().currencies.gold);
    expect(s.currencies.points).toBe(0);
    expect(s.inventory.items).toEqual({});
  });
  it('refuses a save from a newer build', () => {
    expect(() => migrate({ version: SAVE_VERSION + 1 })).toThrow();
  });
});

describe('mock api', () => {
  const mk = (now = () => 1000) => createMockApi({ kv: memoryKV(), now, latency: [0, 0], trialDays: 7 });
  it('returns 409 when the base timestamp is stale', async () => {
    const api = mk();
    const a = await api.putSave(0, newSave());
    await api.putSave(a.updatedAt, newSave());
    await expect(api.putSave(a.updatedAt, newSave())).rejects.toBeInstanceOf(ConflictError);
  });
  it('expires the trial after 7 days and a purchase reactivates', async () => {
    let t = 0; const api = mk(() => t);
    expect((await api.getSubscription()).status).toBe('trial');
    t = 7 * 86400000 + 1;
    expect((await api.getSubscription()).status).toBe('expired');
    expect((await api.purchase('month', 30)).status).toBe('active');
    t += 31 * 86400000;
    expect((await api.getSubscription()).status).toBe('expired');
  });
});

describe('stats', () => {
  it('counters follow the element ring', () => {
    expect(counter('fire', 'wind')).toBe(1.5);
    expect(counter('wind', 'fire')).toBe(0.75);
    expect(counter('light', 'dark')).toBe(1.5);
    expect(counter('dark', 'light')).toBe(1.5);
    expect(counter('fire', 'thunder')).toBe(1);
  });
  it('every registered attribute has a value and respects caps', () => {
    const s = freshSave();
    s.adventure.bonus = { crit_rate: 5 };
    const h = heroStats(s);
    for (const a of G().common.attributes) expect(h[a.id]).toBeDefined();
    expect(h.crit_rate).toBe(0.8);
    expect(levelStats(10).hp).toBeGreaterThan(levelStats(1).hp);
  });
});
