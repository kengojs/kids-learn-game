/* Reading the main story (GDD §10.5 / §10.8, 2026-12-11 "让孩子想读"), with no Phaser in here so it can be tested:
   - the chapter-end reading summary ("这一章你读了 N 句英文", ⭐ 全读完了, 🌟 一次都没走偏);
   - the "find the missing word" tag on a line:  # word: closet, kitchen, garden ｜ 衣柜
     The line's text has a blank "___"; the child picks the right word out of three (the first one written is the
     answer; the order on screen is shuffled). A wrong pick only says 再找找 — never a fail, never a redo. */

/** what was read in one run of a chapter */
export interface ReadTally {
  /** English lines the run went through (shown or skipped) */
  total: number;
  /** English lines actually put on screen for the child */
  shown: number;
  /** 整章跳过 was used */
  skipped: boolean;
}

/** the chapter-end lines. ⭐ 全读完了 needs every English line shown and no 整章跳过; 🌟 一次都没走偏 keeps its old rule
   (made a choice, never went the wrong way). Example: ({total 20, shown 20, skipped false}, 2, 0) →
   ['这一章你读了 20 句英文', '⭐ 全读完了！', '🌟 一次都没走偏！'] */
export function readingLines(t: ReadTally, choicesMade: number, fails: number): string[] {
  const out = [`这一章你读了 ${t.shown} 句英文`];
  if (!t.skipped && t.total > 0 && t.shown >= t.total) out.push('⭐ 全读完了！');
  if (choicesMade > 0 && fails === 0) out.push('🌟 一次都没走偏！');
  return out;
}

/** a parsed # word tag */
export interface WordGap { answer: string; options: string[]; zh: string }

/** the blank a # word line leaves for the word */
export const BLANK = '___';

/** "closet, kitchen, garden ｜ 衣柜" → { answer: closet, options: [closet, kitchen, garden], zh: 衣柜 }.
   Throws on a malformed tag (the content build calls this, so a typo stops the build, not the game). */
export function parseWord(arg: string): WordGap {
  const i = arg.indexOf('｜');
  if (i < 0) throw new Error(`# word: ${arg} — needs "｜ 中文" after the words`);
  const zh = arg.slice(i + 1).trim();
  if (!zh) throw new Error(`# word: ${arg} — the 中文 after ｜ is empty`);
  const options = arg.slice(0, i).split(',').map(s => s.trim()).filter(Boolean);
  if (options.length !== 3) throw new Error(`# word: ${arg} — needs exactly 3 words (the answer first), has ${options.length}`);
  if (new Set(options.map(o => o.toLowerCase())).size !== 3) throw new Error(`# word: ${arg} — the 3 words must differ`);
  return { answer: options[0], options, zh };
}

const wordsOf = (s: string) => s.toLowerCase().replace(/[’']/g, "'").split(/[^a-z']+/).filter(Boolean);

/** The build's checks for one # word line: the tag is well formed, the line has a blank, and the answer is written
   (as a whole word) in another English line of the same chapter, so the child has somewhere to read it.
   Returns the problems (empty = fine). Example: wordProblems('closet, kitchen, garden ｜ 衣柜', 'Grandma is in the ___!',
   ['I locked her in the closet!']) → [] */
export function wordProblems(arg: string, line: string, chapterEnglish: string[]): string[] {
  let w: WordGap;
  try { w = parseWord(arg); } catch (e) { return [(e as Error).message]; }
  const out: string[] = [];
  if (!line.includes(BLANK)) out.push(`# word: the line "${line}" needs a blank ${BLANK} for the word`);
  if (!chapterEnglish.some(s => wordsOf(s).includes(w.answer.toLowerCase())))
    out.push(`# word: the answer "${w.answer}" is not in any English line of this chapter (the child must be able to read it)`);
  return out;
}

/** the three words in screen order: a fixed order from the line's text, so the same line always looks the same, and
   the answer is never first (a child tapping the first button does not get it for free).
   Example: shuffledOptions(closet/kitchen/garden, 'Grandma is in the ___!') → e.g. [kitchen, closet, garden] */
export function shuffledOptions(w: WordGap, seed: string): string[] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [answer, x, y] = w.options;
  const wrong = h % 2 ? [y, x] : [x, y];
  return (h >> 1) % 2 ? [wrong[0], answer, wrong[1]] : [wrong[0], wrong[1], answer];
}

/** the line with its blank filled in */
export const fillBlank = (line: string, word: string) => line.replace(BLANK, word);
