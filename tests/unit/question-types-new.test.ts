/* 2026-12-12 new question types (GDD §4.2): 听句子补全 (word.listen_cloze / sent.listen_blank), 补全对话 (sent.dialog),
   词形选择 (word.form). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { G, knowledgeItem } from '../../src/core/data/content';
import { buildQuestion, formChoices } from '../../src/core/learn/questions';
import { QUESTION_TYPE_NAMES } from '../../src/core/learn/qtypes';
import type { SentenceDef, WordDef } from '../../src/core/data/types';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

/** the types a builder makes over many seeds */
function typesOf(id: string, stage: number) {
  const out = new Set<string>();
  for (let seed = 1; seed <= 120; seed++) out.add(buildQuestion(knowledgeItem(id)!, stage, 'learning', makeRng(seed)).type);
  return out;
}

describe('new question types', () => {
  it('offers the past form with only forms that cannot also fit', () => {
    const go = knowledgeItem('w:go') as WordDef;
    expect(formChoices(go, 'went')?.sort()).toEqual(['goes', 'going']);
    expect(formChoices(go, 'Going')?.sort()).toEqual(['Go', 'Goes']);
  });

  it('offers a noun with its other number', () => {
    const cat = knowledgeItem('w:cat') as WordDef;
    expect(formChoices(cat, 'cat')).toEqual(['cats']);
  });

  it('makes word.form and word.listen_cloze questions from the cloze step', () => {
    const w = G().knowledge.words.find(x => x.core && x.forms && x.example.chunks.some(c => Object.values(x.forms!).includes(c.toLowerCase().replace(/[.,?!]+$/, ''))))!;
    const types = typesOf(w.id, 4);
    expect(types.has('word.form')).toBe(true);
    expect(types.has('word.listen_cloze')).toBe(true);
    const q = [...Array(120)].map((_, i) => buildQuestion(w, 4, 'learning', makeRng(i + 1))).find(x => x.type === 'word.form')!;
    expect(q.options).toContain(q.answer);
    expect(new Set(q.options).size).toBe(q.options!.length);
  });

  it('makes a dialog question with the reply among the options', () => {
    const s = G().knowledge.sentences.find(x => x.id === 's:how_are_you') as SentenceDef;
    expect(s.reply?.en).toBeTruthy();
    const q = [...Array(60)].map((_, i) => buildQuestion(s, 2, 'learning', makeRng(i + 1))).find(x => x.type === 'sent.dialog')!;
    expect(q.answer).toBe(s.reply!.en);
    expect(q.options).toContain(s.reply!.en);
    expect(q.options!.length).toBe(3);
  });

  it('makes a listen-blank question at the sentence blank step', () => {
    expect(typesOf('s:how_are_you', 3).has('sent.listen_blank')).toBe(true);
  });

  it('names every new type for the child', () => {
    for (const t of ['word.listen_cloze', 'word.form', 'sent.listen_blank', 'sent.dialog']) expect(QUESTION_TYPE_NAMES[t]).toBeTruthy();
  });

  it('gives every question sentence a reply', () => {
    const q = G().knowledge.sentences.filter(x => /\?\s*$/.test(x.en));
    expect(q.every(x => !!x.reply)).toBe(true);
  });
});
