/* Story voices (2026-11-30, tools/content/patch-voices.mjs): every speaker has an American Kokoro voice of their own
   gender, the hero's voice follows the chosen look, and each character line is recorded in its speaker's voice. */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadTestContent, freshSave } from './helpers';
import { G } from '../../src/core/data/content';
import { voiceOf } from '../../src/story/story';

beforeAll(loadTestContent);

const AMERICAN = /^a[fm]_[a-z]+$/;
const female = (v?: string) => !!v && v.startsWith('af_');
const male = (v?: string) => !!v && v.startsWith('am_');

describe('story voices', () => {
  it('uses only American voices', () => {
    for (const r of G().regions) for (const [who, v] of Object.entries(r.voices)) expect(v, `${r.id} ${who}`).toMatch(AMERICAN);
    for (const a of G().common.avatars) expect(a.voice, a.id).toMatch(AMERICAN);
  });

  it('gives women and girls a female voice, men, boys and monsters a male one', () => {
    const v = (region: string, who: string) => G().regions.find(r => r.id === region)!.voices[who];
    for (const [r, w] of [['xinxin_meadow', 'lulu'], ['xinxin_meadow', 'grandma'], ['wizard_oz', 'dorothy'], ['wizard_oz', 'witch_boss'],
      ['houyi_suns', 'change_e'], ['jack_beanstalk', 'jack_mom'], ['ali_baba', 'marjana']]) expect(female(v(r, w)), `${r} ${w}`).toBe(true);
    for (const [r, w] of [['jack_beanstalk', 'jack'], ['pinocchio', 'pinocchio'], ['pinocchio', 'geppetto'], ['billy_goats', 'goat_s'],
      ['billy_goats', 'troll'], ['jack_beanstalk', 'giant'], ['xinxin_meadow', 'wolf'], ['three_pigs', 'huff']]) expect(male(v(r, w)), `${r} ${w}`).toBe(true);
  });

  it('voices the hero by the chosen look', () => {
    // arrange
    const s = freshSave();
    // act + assert: 马尾 (avatar_02) is a girl, 小刺头 (avatar_03) a boy
    s.profile!.avatar = 'avatar_02';
    expect(female(voiceOf('xinxin_meadow', 'hero', s))).toBe(true);
    s.profile!.avatar = 'avatar_03';
    expect(male(voiceOf('xinxin_meadow', 'hero', s))).toBe(true);
    expect(voiceOf('xinxin_meadow', null, s)).toBeUndefined();
  });

  it('lists each character line in its speaker voice and each hero line in every hero voice', () => {
    const speech: { text: string; voice: string }[] = JSON.parse(readFileSync('public/content/speech.json', 'utf8')).speech;
    for (const l of speech) expect(l.voice, l.text).toMatch(AMERICAN);
    const has = (voice: string) => speech.some(l => l.voice === voice);
    for (const a of G().common.avatars) expect(has(a.voice), a.voice).toBe(true);
    const giant = G().regions.find(r => r.id === 'jack_beanstalk')!.voices.giant;
    expect(speech.filter(l => l.voice === giant).length).toBeGreaterThan(0);
  });
});
