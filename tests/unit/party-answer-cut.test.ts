/* 2026-12-12: in a co-op fight a member who keeps answering wrong keeps only a share of the reward (answerRewardMul). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { answerRewardMul } from '../../src/core/progress/adventure';

beforeAll(loadTestContent);

describe('answerRewardMul', () => {
  it('keeps the whole reward under the minimum number of questions', () => {
    expect(answerRewardMul(2, 0)).toBe(1);
  });
  it('keeps the whole reward at 60% right or better', () => {
    expect(answerRewardMul(5, 3)).toBe(1);
  });
  it('cuts to 0.6 between 30% and 60% right', () => {
    expect(answerRewardMul(5, 2)).toBe(0.6);
  });
  it('cuts to 0.3 below 30% right', () => {
    expect(answerRewardMul(5, 1)).toBe(0.3);
    expect(answerRewardMul(4, 0)).toBe(0.3);
  });
});
