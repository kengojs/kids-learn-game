/* Loads the built content from public/content for rule-layer tests (run `npm run content` first). */
import { readFileSync, readdirSync } from 'node:fs';
import { setContent } from '../../src/core/data/content';
import { newSave, setSave, type SaveData } from '../../src/core/progress/save';
import { FEATURES } from '../../src/core/progress/features';

const read = (f: string) => JSON.parse(readFileSync('public/content/' + f, 'utf8'));
export function loadTestContent() {
  const regions = readdirSync('public/content/regions').map(f => read('regions/' + f));
  setContent({ common: read('common.json'), knowledge: read('knowledge.json'), regions });
}
/** open every feature that a storybook opens (GDD §2.4), as for a child who has read far enough
 *  @example const s = freshSave(); openFeatures(s); // the forge, dungeon, PK, gems are open */
export function openFeatures<T extends { features?: string[] }>(s: T): T {
  s.features = [...FEATURES];
  return s;
}
export function freshSave(): SaveData {
  const s = newSave(0);
  s.profile = { heroName: '测试', avatar: 'avatar_01', createdAt: 0, playerId: 'p_test' };
  setSave(s);
  return s;
}
