/* What every answered question does, wherever it was asked (battle, trial): credit it in the learning engine,
   log it, and tell the child what moved (points, stage, review node, mastery, rank). */
import Phaser from 'phaser';
import { C, W } from '../ui/kit';
import { floatText, flash } from '../ui/fx';
import { toast } from './common';
import { S, commit } from '../core/progress/save';
import { answer, rankName, type AnswerResult } from '../core/learn/engine';
import type { Question } from '../core/learn/questions';
import { knowledgeItem } from '../core/data/content';
import { api, day, now } from '../app';

export function recordAnswer(scene: Phaser.Scene, q: Question, correct: boolean, ms: number, at = { x: W - 120, y: 100 }): AnswerResult {
  const s = S();
  const r = answer(s, q, correct, day(), now());
  s.stats.learnMs += ms;
  const evt = { itemId: q.itemId, questionType: q.type, correct, ms, at: now() };
  s.stats.events.push(evt); if (s.stats.events.length > 300) s.stats.events.splice(0, s.stats.events.length - 300);
  void api.postLearnEvents([evt]).catch(() => undefined);
  if (!s.stats.days.includes(day())) s.stats.days.push(day());
  const k = knowledgeItem(q.itemId)!;
  const nm = k.kind === 'word' ? k.en : k.kind === 'sentence' ? k.en : k.title;
  if (r.points) floatText(scene, at.x, at.y, `📖 +${r.points}`, C.leaf);
  if (r.events.includes('known')) toast(scene, `「${nm}」你早就会了 ✔`, 'ok');
  else if (r.events.includes('mastered')) toast(scene, `🎉 「${nm}」真正掌握了！${k.core ? '（复习满 30 天）' : ''}`, 'ok');
  else if (r.events.includes('nodePassed')) toast(scene, `「${nm}」复习节点 ${r.node} 通过！`, 'ok');
  else if (r.events.includes('nodeFailed')) toast(scene, `「${nm}」有点忘了，复习节点退回到 ${r.node}`, 'info');
  else if (r.events.includes('ladderDone')) toast(scene, `「${nm}」学完了！明天开始复习`, 'ok');
  else if (r.events.includes('stageUp')) toast(scene, `「${nm}」升到第 ${r.stage} 阶`, 'ok');
  if (r.events.includes('rusty')) toast(scene, `「${nm}」有点生疏了，多复习一下`, 'info');
  if (r.events.includes('rankUp')) { flash(scene); toast(scene, `🔮 魔法阶位提升：${rankName(r.rank)}！`, 'ok'); }
  commit();
  return r;
}
