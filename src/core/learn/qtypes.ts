/* 学识喷泉 (GDD §4): the first right answer to each question type is celebrated once per save with a fountain of
   books and its own sound (no extra reward: the answer's usual study points fly out of the fountain). The list of types answered right lives in save.learn.types. */
import type { SaveData } from '../progress/save';
import type { Kind } from '../data/types';

const PREFIX: Record<Kind, string> = { word: 'word.', sentence: 'sent.', grammar: 'gram.' };

/** every question type the question builder makes (questions.ts), with the name the child sees */
export const QUESTION_TYPE_NAMES: Record<string, string> = {
  'word.spell_seen': '照着拼单词', 'word.meet': '认识新单词', 'word.listen_meaning': '听音选意思', 'word.pick_meaning': '看词选意思',
  'word.pick_word': '看图选单词', 'word.listen': '听音选图片', 'word.listen_spell': '听句子拼单词', 'word.spell_meaning': '看意思拼单词',
  'word.cloze': '选词填空', 'word.listen_sentence': '听句子选意思', 'word.in_context': '句中词义', 'word.sentence_meaning': '句子意思',
  'word.sentence_zh': '用单词造句', 'sent.arrange_seen': '看词义排句子', 'sent.meaning': '句意辨别', 'sent.listen_meaning': '听句意辨别',
  'sent.blank': '句子填空', 'sent.arrange_zh': '连词成句', 'gram.pick_right': '选出正确句子', 'gram.choice': '语法选择', 'gram.make': '语法造句',
  'word.listen_cloze': '听句子补全', 'word.form': '词形选择', 'sent.listen_blank': '听句子补全', 'sent.dialog': '补全对话',
};
/** the child-facing name of a question type (the id itself when it is unknown) */
export const questionTypeName = (type: string) => QUESTION_TYPE_NAMES[type] ?? type;

/** the types already answered right; an older save without the list starts from its answer log */
function typesOf(save: SaveData) {
  if (!save.learn.types) save.learn.types = [...new Set((save.stats?.events ?? []).filter(e => e.correct && e.questionType).map(e => e.questionType))];
  return save.learn.types;
}

/**
 * Records a right answer to `type` asked about an item of `kind`; true the first time this save answers that type right
 * (the caller shows the fountain). The type comes from the device, so only the known types that fit the item's kind count.
 * @example markTypeRight(save, 'word.listen', 'word') // true once, false afterwards
 */
export function markTypeRight(save: SaveData, type: string, kind: Kind): boolean {
  if (!QUESTION_TYPE_NAMES[type] || !type.startsWith(PREFIX[kind])) return false;
  const types = typesOf(save);
  if (types.includes(type)) return false;
  types.push(type);
  return true;
}
