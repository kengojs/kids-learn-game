/* The hero always shows a drawn character: before a character is chosen it is the first one, never the emoji. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { heroAvatar } from '../../src/core/progress/save';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

describe('hero avatar', () => {
  it('uses the first character when the save has no profile yet', () => {
    const s = freshSave(); s.profile = null;
    expect(heroAvatar(s)).toBe(G().common.avatars[0].id);
  });
  it('uses the chosen character once there is one', () => {
    const s = freshSave(); s.profile = { heroName: '小勇', avatar: G().common.avatars[1].id, createdAt: 0, playerId: 'p_test' };
    expect(heroAvatar(s)).toBe(G().common.avatars[1].id);
  });
});
