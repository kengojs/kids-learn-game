/* What every answered question does, wherever it was asked (battle, trial): credit it in the learning engine,
   log it, and tell the child what moved (points, stage, review node, mastery, rank). The crediting is the server's
   learn.answer action (online-server-spec §2.2); null when it was not credited (too fast, offline…). */
import Phaser from 'phaser';
import { C, W, H } from '../ui/kit';
import { floatText, flash, knowledgeFountain } from '../ui/fx';
import { toast, tryAct } from './common';
import { noteAnswer, rankName, type AnswerResult } from '../core/learn/engine';
import type { Question } from '../core/learn/questions';
import { knowledgeItem } from '../core/data/content';
import { questionTypeName } from '../core/learn/qtypes';
import { S } from '../core/progress/save';

export async function recordAnswer(scene: Phaser.Scene, q: Question, correct: boolean, ms: number, at = { x: W - 120, y: 100 }): Promise<AnswerResult | null> {
  noteAnswer(q, correct); // 错题重出: a wrong one is asked again next, until it is right
  // learn.answer also logs the answer for the parent report on the server (one request per answer)
  const r = await tryAct<AnswerResult>(scene, 'learn.answer', { itemId: q.itemId, source: q.source, questionType: q.type, correct, ms: Math.round(ms) });
  if (!r || !scene.sys.isActive()) return r;
  const k = knowledgeItem(q.itemId)!;
  const nm = k.kind === 'word' ? k.en : k.kind === 'sentence' ? k.en : k.title;
  // 学识喷泉 (GDD §4): the first right answer to a question type shows its points as a fountain instead of the small number
  if (r.firstType) knowledgeFountain(scene, W / 2, H - 150, r.points, S().currencies.points, questionTypeName(r.firstType));
  else if (r.points) floatText(scene, at.x, at.y, `📖 +${r.points}`, C.leaf);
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
