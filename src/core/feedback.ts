/* 意见反馈 (GDD §12.3.4): the window's own checks, kept apart from Phaser so they can be tested. The server checks again
   (server/feedback.ts); these only give the child a friendly message before sending. */
import { FEEDBACK_LIMITS, type FeedbackInput } from './api/api';

/** bytes a base64 data URL decodes to */
export function base64Bytes(url: string): number {
  const b = url.slice(url.indexOf(',') + 1);
  return Math.floor(b.length * 3 / 4) - (b.endsWith('==') ? 2 : b.endsWith('=') ? 1 : 0);
}

/** what the window would send, or the reason it cannot yet (shown to the child) */
export function feedbackProblem(f: Pick<FeedbackInput, 'text' | 'images'>): string | null {
  const n = [...f.text.trim()].length;
  if (n < FEEDBACK_LIMITS.textMin) return '先写几个字，说说发生了什么吧';
  if (n > FEEDBACK_LIMITS.textMax) return `最多 ${FEEDBACK_LIMITS.textMax} 个字`;
  if (f.images.length > FEEDBACK_LIMITS.maxImages) return `最多 ${FEEDBACK_LIMITS.maxImages} 张图片`;
  return null;
}

