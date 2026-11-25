/* Save safety (GDD §12.2 存档安全, 2026-11-25): a save this build cannot read is never written over. A save from a newer
   build blocks the game and nothing is written, locally or to the server; a broken local save is kept aside first.
   (Regression: an older build hot-reloaded on a version-7 save reset it to a new save and overwrote both copies.) */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { commit, SAVE_VERSION } from '../../src/core/progress/save';
import * as sync from '../../src/core/progress/sync';

beforeAll(loadTestContent);

const start = sync.startSave as unknown as (...a: Parameters<typeof sync.startSave>) => Promise<{ blocked?: boolean } | unknown>;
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
    const r = await start(api, kv, { debounceMs: 0 });
    commit(); await tick();
    expect(kv.getItem('yuling:save')).toBe(raw);
    expect(await api.getSave()).toBeNull();
    expect((r as { blocked?: boolean }).blocked).toBe(true);
  });
  it('never writes over a server save from a newer build', async () => {
    const { kv, api } = setup();
    await api.putSave(0, newer() as never);
    const before = JSON.stringify(await api.getSave());
    const r = await start(api, kv, { debounceMs: 0 });
    commit(); await tick();
    expect(JSON.stringify(await api.getSave())).toBe(before);
    expect(kv.getItem('yuling:save')).toBeNull();
    expect((r as { blocked?: boolean }).blocked).toBe(true);
  });
  it('keeps a broken local save aside before starting over', async () => {
    const { kv, api } = setup();
    kv.setItem('yuling:save', '{"version": 7, "adventure": {');
    const r = await start(api, kv, { debounceMs: 0 });
    expect(kv.getItem('yuling:save:broken')).toBe('{"version": 7, "adventure": {');
    expect((r as { blocked?: boolean }).blocked).toBe(false);
  });
  it('loads and keeps saving a save of this version as before', async () => {
    const { kv, api } = setup();
    const s = freshSave(); s.adventure.level = 9;
    kv.setItem('yuling:save', JSON.stringify(s));
    const r = await start(api, kv, { debounceMs: 0 }) as { data: { adventure: { level: number } }; blocked: boolean };
    expect(r.blocked).toBe(false);
    expect(r.data.adventure.level).toBe(9);
    commit(); await tick();
    expect(JSON.parse(kv.getItem('yuling:save')!).adventure.level).toBe(9);
    expect(((await api.getSave())?.data as { adventure: { level: number } }).adventure.level).toBe(9);
  });
});
