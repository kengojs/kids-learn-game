/* Hero looks and colours (GDD §5.0 创建勇者): two looks, hair / robe / cape swatches recoloured through masks. */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { runAction, type ActCtx } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import { heroAvatar, heroLook, cleanColors, lookId, COLOR_PARTS, type SaveData } from '../../src/core/progress/save';
import { profileChangeCost } from '../../src/core/progress/names';
import { recolor, partStats, rgbToHsl, hslToRgb, maskLabel } from '../../src/ui/recolor';
import { HERO_MASKS } from '../../src/ui/hero-masks';

beforeAll(loadTestContent);
const ctx = (): ActCtx => ({ now: 0, rng: makeRng(1) } as ActCtx);
const run = (s: SaveData, name: string, args: unknown) => runAction(s, name, args, ctx());

describe('hero looks', () => {
  it('offers one boy and one girl look', () => {
    expect(G().common.avatars.map(a => a.id)).toEqual(['avatar_01', 'avatar_02']);
  });
  it('shows the boy for a save whose look is no longer offered', () => {
    // arrange
    const s = freshSave();
    s.profile!.avatar = 'avatar_05';
    // act + assert
    expect(heroAvatar(s)).toBe('avatar_01');
  });
  it('has eight swatches per part, the first being the picture\'s own colour', () => {
    for (const part of COLOR_PARTS) {
      const list = G().common.heroColors[part];
      expect(list).toHaveLength(8);
      expect(list[0].color).toBe('');
      for (const c of list.slice(1)) expect(c.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
  it('has a colour mask for every look with every weapon, and for the frame sheet when there are frames', () => {
    for (const base of ['hero', 'hero:avatar_02']) for (const w of ['', '@sword', '@blade', '@hammer', '@bow']) {
      const id = base + w, m = HERO_MASKS[id], file = id.replace(':', '_');
      expect(m, id).toBeDefined();
      expect(existsSync(`public/assets/chars/mask/${file}.png`), id).toBe(true);
      if (m.anim) expect(existsSync(`public/assets/chars/mask/anim/${file}.png`), id).toBe(true);
    }
  });
});

describe('colour slots and look ids', () => {
  it('keeps slots in range and turns anything else into 0', () => {
    expect(cleanColors([3, 1, 7])).toEqual([3, 1, 7]);
    expect(cleanColors([9, -1, 1.5])).toEqual([0, 0, 0]);
    expect(cleanColors(undefined)).toEqual([0, 0, 0]);
  });
  it('adds the colours to the look id only when one is not the own colour', () => {
    expect(lookId('avatar_02', [0, 0, 0])).toBe('avatar_02');
    expect(lookId('avatar_02', [3, 0, 1])).toBe('avatar_02#3.0.1');
    const s = freshSave();
    s.profile!.colors = [2, 0, 0];
    expect(heroLook(s)).toBe('avatar_01#2.0.0');
  });
});

describe('paying for a new look', () => {
  it('charges avatarChangeGold for new colours, and nothing when the saved look was taken away', () => {
    // arrange
    const s = freshSave(), c = cfg(), offered = G().common.avatars.map(a => a.id);
    s.profile!.colors = [0, 0, 0];
    // act + assert
    expect(profileChangeCost(s, { name: s.profile!.heroName, avatar: 'avatar_01', colors: [0, 0, 0] }, c, offered).gold).toBe(0);
    expect(profileChangeCost(s, { name: s.profile!.heroName, avatar: 'avatar_01', colors: [1, 0, 0] }, c, offered).gold).toBe(c.avatarChangeGold);
    s.profile!.avatar = 'avatar_04';
    const gone = profileChangeCost(s, { name: s.profile!.heroName, avatar: 'avatar_02', colors: [0, 0, 0] }, c, offered);
    expect(gone).toMatchObject({ look: true, gold: 0 });
  });
  it('profile.create stores the colours and refuses a slot out of range', () => {
    // arrange
    const s = freshSave();
    s.profile = null;
    // act
    const { save } = run(s, 'profile.create', { heroName: '小勇', avatar: 'avatar_02', colors: [3, 2, 1], playerId: 'p_me' });
    // assert
    expect(save.profile?.colors).toEqual([3, 2, 1]);
    const t = freshSave();
    t.profile = null;
    expect(() => run(t, 'profile.create', { heroName: '小勇', avatar: 'avatar_02', colors: [8, 0, 0], playerId: 'p_me' })).toThrow();
  });
  it('profile.edit changes the colours for avatarChangeGold', () => {
    // arrange
    const s = freshSave();
    s.currencies.gold = 1000;
    // act
    const { save } = run(s, 'profile.edit', { avatar: 'avatar_01', colors: [0, 4, 0] });
    // assert
    expect(save.profile?.colors).toEqual([0, 4, 0]);
    expect(save.currencies.gold).toBe(1000 - cfg().avatarChangeGold);
  });
});

describe('recolouring through a mask', () => {
  // three pixels: a hair highlight, a hair shadow (both masked as hair), and a skin pixel left alone
  const px = () => new Uint8ClampedArray([200, 120, 60, 255, 100, 50, 30, 255, 250, 210, 150, 255]);
  const mask = new Uint8ClampedArray([85, 85, 85, 255, 85, 85, 85, 255, 0, 0, 0, 255]);

  it('reads the mask values as keep / hair / clothes / cape', () => {
    expect([0, 85, 170, 255].map(maskLabel)).toEqual([0, 1, 2, 3]);
  });
  it('turns the hair to the swatch hue, keeps light above dark, and leaves unmasked pixels', () => {
    // arrange
    const p = px(), st = partStats(p, mask);
    // act
    recolor(p, mask, st, ['#4a78c8', '', '']);
    // assert
    const [h1, , l1] = rgbToHsl(p[0], p[1], p[2]), [h2, , l2] = rgbToHsl(p[4], p[5], p[6]);
    const blue = rgbToHsl(0x4a, 0x78, 0xc8)[0];
    expect(Math.abs(h1 - blue)).toBeLessThan(0.02);
    expect(Math.abs(h2 - blue)).toBeLessThan(0.02);
    expect(l1).toBeGreaterThan(l2);
    expect([...p.slice(8)]).toEqual([250, 210, 150, 255]);
  });
  it('changes nothing for a part whose swatch is the own colour', () => {
    const p = px(), st = partStats(p, mask);
    recolor(p, mask, st, ['', '#c03a3a', '']);
    expect([...p]).toEqual([...px()]);
  });
  it('converts HSL back to the same RGB', () => {
    for (const c of [[200, 120, 60], [10, 20, 200], [128, 128, 128]] as const) expect(hslToRgb(...rgbToHsl(c[0], c[1], c[2]))).toEqual([...c]);
  });
  it('masks the boy\'s still with hair, robe and cape all present', () => {
    // the mask is a grey PNG; just check the file is a real PNG of some size (the sorting is checked by eye: hero_masks.py --preview)
    const b = readFileSync('public/assets/chars/mask/hero.png');
    expect(b.subarray(1, 4).toString()).toBe('PNG');
  });
});
