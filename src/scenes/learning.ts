/* What every answered question does, wherever it was asked (battle, trial): credit it in the learning engine,
   log it, and tell the child what moved (points, stage, review node, mastery, rank). The crediting is the server's
   learn.answer action (online-server-spec §2.2); null when it was not credited (too fast, offline…). */
import Phaser from 'phaser';
import { C, W } from '../ui/kit';
import { floatText, flash } from '../ui/fx';
import { toast, tryAct } from './common';
import { rankName, type AnswerResult } from '../core/learn/engine';
import type { Question } from '../core/learn/questions';
import { knowledgeItem } from '../core/data/content';
import { api, now } from '../app';

export async function recordAnswer(scene: Phaser.Scene, q: Question, correct: boolean, ms: number, at = { x: W - 120, y: 100 }): Promise<AnswerResult | null> {
  const evt = { itemId: q.itemId, questionType: q.type, correct, ms, at: now() };
  void api.postLearnEvents([evt]).catch(() => undefined);
  const r = await tryAct<AnswerResult>(scene, 'learn.answer', { itemId: q.itemId, source: q.source, questionType: q.type, correct, ms: Math.round(ms) });
  if (!r || !scene.sys.isActive()) return r;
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
  return r;
}
