/* Painted backgrounds load region by region (hdart.ts queueRegionBgs, 2026-11-27): start-up loaded all 243 (about
   100 MB) and the phone waited a long time on 正在打开冒险日记…. Each background must be filed under the right region,
   or a screen of that region would open without its picture; only the world map and hero portrait are shared. */
import { describe, it, expect } from 'vitest';
import { BGS_HD } from '../../src/ui/art-hd';
import { bgRegion, BG_REGIONS } from '../../src/ui/bg-region';

describe('background regions', () => {
  it('files every background under a region except the shared world map and portrait', () => {
    const shared = Object.keys(BGS_HD).filter(n => !bgRegion(n));
    expect(shared.sort()).toEqual(['portrait', 'world']);
  });
  it('reads the region from each kind of name', () => {
    expect(bgRegion('xinxin_meadow_village')).toBe('xinxin_meadow');
    expect(bgRegion('story_three_pigs_ch2', ['three_pigs', 'xinxin_meadow'])).toBe('three_pigs');
    expect(bgRegion('ex_jack_beanstalk_market', ['jack_beanstalk'])).toBe('jack_beanstalk');
    expect(bgRegion('clear_wizard_oz', ['wizard_oz'])).toBe('wizard_oz');
  });
  it('never takes a stage or explore picture named *_village for a region of its own', () => {
    for (const r of BG_REGIONS) expect(r).not.toMatch(/^(stage|ex|story|clear)_/);
    expect(bgRegion('stage_rainbow_valley_village')).toBe('rainbow_valley');
    expect(bgRegion('ex_houyi_suns_dry_village')).toBe('houyi_suns');
  });
  it('picks the longest region id when one id is part of another', () => {
    expect(bgRegion('story_big_oz_h1', ['oz', 'big_oz'])).toBe('big_oz');
  });
  it('keeps each region small enough to load when its first screen opens', () => {
    const total = Object.keys(BGS_HD).length;
    for (const r of BG_REGIONS) expect(Object.keys(BGS_HD).filter(n => bgRegion(n) === r).length).toBeLessThan(total / 3);
  });
});
