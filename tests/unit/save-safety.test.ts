/* Save safety (GDD §12.2 存档安全): a save this build cannot read is never written over.
   Online phase 1: the live save is server-only; localStorage is not rewritten on commit. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { commit, SAVE_VERSION } from '../../src/core/progress/save';
import { startSave } from '../../src/core/progress/sync';

beforeAll(loadTestContent);

const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
/** a save as a newer build would write it, with progress worth keeping */
function newer() {
  const s = freshSave() as unknown as Record<string, unknown> & { adventure: { level: number } };
  s.version = SAVE_VERSION + 1; s.adventure.level = 42; s.savedAt = 1000;
  return s;
}
function setup() {
  const kv = memoryKV(), api = createMockApi({ kv, now: () => 5000, latency: [0, 0], trialDays: 7 });
  return { kv, api };
}

describe('save safety', () => {
  it('never writes over a local save from a newer build', async () => {
    const { kv, api } = setup();
    const raw = JSON.stringify(newer());
    kv.setItem('yuling:save', raw);
    const r = await startSave(api, kv);
    commit(); await tick();
    expect(kv.getItem('yuling:save')).toBe(raw);
    expect(await api.getSave()).toBeNull();
    expect(r.blocked).toBe(true);
    r.session?.stop();
  });
  it('never writes over a server save from a newer build', async () => {
    const { kv, api } = setup();
    await api.putSave(0, newer() as never);
    const before = JSON.stringify(await api.getSave());
    const r = await startSave(api, kv);
    commit(); await tick();
    expect(JSON.stringify(await api.getSave())).toBe(before);
    expect(r.blocked).toBe(true);
    r.session?.stop();
  });
  it('keeps a broken local save aside before starting over', async () => {
    const { kv, api } = setup();
    kv.setItem('yuling:save', '{"version": 7, "adventure": {');
    const r = await startSave(api, kv);
    expect(kv.getItem('yuling:save:broken')).toBe('{"version": 7, "adventure": {');
    expect(r.blocked).toBe(false);
    r.session?.stop();
  });
  it('loads a local leftover only when offered, and keeps saving on the server', async () => {
    const { kv, api } = setup();
    const s = freshSave(); s.adventure.level = 9;
    kv.setItem('yuling:save', JSON.stringify(s));
    const r = await startSave(api, kv, { offerLocal: async () => true });
    expect(r.blocked).toBe(false);
    expect(r.data.adventure.level).toBe(9);
    expect(kv.getItem('yuling:save:uploaded')).toBeTruthy();
    commit(); await tick();
    expect(((await api.getSave())?.data as { adventure: { level: number } }).adventure.level).toBe(9);
    // live save is server-only: the active local key is cleared after upload
    expect(kv.getItem('yuling:save') ?? '').toBe('');
    r.session?.stop();
  });
});
