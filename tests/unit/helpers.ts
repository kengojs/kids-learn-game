/* Loads the built content from public/content for rule-layer tests (run `npm run content` first). */
import { readFileSync, readdirSync } from 'node:fs';
import { setContent } from '../../src/core/data/content';
import { newSave, setSave, type SaveData } from '../../src/core/progress/save';

const read = (f: string) => JSON.parse(readFileSync('public/content/' + f, 'utf8'));
export function loadTestContent() {
  const regions = readdirSync('public/content/regions').map(f => read('regions/' + f));
  setContent({ common: read('common.json'), knowledge: read('knowledge.json'), regions });
}
export function freshSave(): SaveData {
  const s = newSave(0);
  s.profile = { heroName: '测试', avatar: 'avatar_01', createdAt: 0, playerId: 'p_test' };
  setSave(s);
  return s;
}
