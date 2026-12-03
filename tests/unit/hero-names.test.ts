/* Hero names (GDD §5.0): the rules, random names, unique names through the backend, the player id, paid changes. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { cleanName, nameKey, nameProblem, randomNames, newPlayerId, profileChangeCost, type NameRules } from '../../src/core/progress/names';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { NameTakenError } from '../../src/core/api/api';
import { migrate, newSave, SAVE_VERSION } from '../../src/core/progress/save';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const rules = (): NameRules => ({ min: cfg().nameMin, max: cfg().nameMax, banned: G().common.names.banned });
const mkApi = (taken: string[] = []) => createMockApi({ kv: memoryKV(), now: () => 0, latency: [0, 0], trialDays: 7, takenNames: () => taken });

describe('name rules', () => {
  it('drops spaces and symbols but keeps Chinese, letters and digits', () => {
    expect(cleanName('  星 星!~ ')).toBe('星星');
    expect(cleanName('Leo_7号')).toBe('Leo7号');
  });
  it('rejects names that are too short, too long or contain a banned word', () => {
    const r = rules();
    expect(nameProblem('', r)).not.toBe('');
    expect(nameProblem('星', r)).toContain(`${r.min}`);
    expect(nameProblem('一二三四五六七八九', r)).toContain(`${r.max}`);
    expect(nameProblem('小笨蛋', r)).not.toBe('');
    expect(nameProblem('FUCKY', r)).not.toBe(''); // case does not hide a banned word
    expect(nameProblem('月光小鹿', r)).toBe('');
  });
  it('compares names without case', () => { expect(nameKey('Leo')).toBe(nameKey('leo')); });
});

describe('random names', () => {
  it('are different, allowed names made of one adjective and one noun', () => {
    const picks = randomNames(makeRng(7), G().common.names, rules(), 12);
    expect(picks).toHaveLength(12);
    expect(new Set(picks).size).toBe(12);
    for (const n of picks) {
      expect(nameProblem(n, rules())).toBe('');
      expect(G().common.names.adj.some(a => n.startsWith(a) && G().common.names.noun.includes(n.slice(a.length)))).toBe(true);
    }
  });
  it('every adjective + noun pair fits the length rule', () => {
    for (const a of G().common.names.adj) for (const n of G().common.names.noun) expect(nameProblem(a + n, rules())).toBe('');
  });
});

describe('unique names (mock backend)', () => {
  it('reports names other players have as not free', async () => {
    const api = mkApi(['星星']);
    expect(await api.checkNames(['星星', '月光小鹿'])).toEqual({ 星星: false, 月光小鹿: true });
  });
  it('lets one player claim a name and refuses it to another, ignoring case', async () => {
    const api = mkApi();
    await api.claimName('p_a', 'Leo');
    await expect(api.claimName('p_b', 'leo')).rejects.toBeInstanceOf(NameTakenError);
    await expect(api.claimName('p_a', 'Leo')).resolves.toEqual({ ok: true }); // the player's own name again is fine
  });
  it('frees the old name when a player renames', async () => {
    const api = mkApi();
    await api.claimName('p_a', '月光小鹿');
    await api.claimName('p_a', '星光豆豆');
    expect(await api.checkNames(['月光小鹿', '星光豆豆'])).toEqual({ 月光小鹿: true, 星光豆豆: false });
  });
  it('never hands out a taken random name when the picks are checked first', async () => {
    const all = randomNames(makeRng(1), G().common.names, rules(), 9999);
    const api = mkApi(all.slice(0, -1)); // every random name but one is taken
    const free = await api.checkNames(all);
    expect(all.filter(n => free[n])).toEqual([all[all.length - 1]]);
  });
});

describe('player id and paid changes', () => {
  it('gives each new player a different id', () => {
    expect(newPlayerId()).toMatch(/^p_[0-9a-f]{32}$/);
    expect(newPlayerId()).not.toBe(newPlayerId());
  });
  it('starts fresh rather than migrating an older save', () => {
    const old = JSON.parse(JSON.stringify(newSave(0))); old.version = 4;
    old.profile = { heroName: '小明', avatar: 'avatar_02', createdAt: 0 };
    const s = migrate(old);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.profile).toBeNull();
    expect(s.adventure.level).toBe(1);
  });
  it('charges renameGold for a new name and avatarChangeGold for a new look', () => {
    const s = freshSave(), c = cfg();
    expect(profileChangeCost(s, { name: s.profile!.heroName, avatar: s.profile!.avatar }, c).gold).toBe(0);
    expect(profileChangeCost(s, { name: '月光小鹿', avatar: s.profile!.avatar }, c).gold).toBe(c.renameGold);
    expect(profileChangeCost(s, { name: s.profile!.heroName, avatar: 'avatar_02' }, c).gold).toBe(c.avatarChangeGold);
    expect(profileChangeCost(s, { name: '月光小鹿', avatar: 'avatar_02' }, c).gold).toBe(c.renameGold + c.avatarChangeGold);
    expect([c.renameGold, c.avatarChangeGold]).toEqual([5000, 200]);
  });
});
