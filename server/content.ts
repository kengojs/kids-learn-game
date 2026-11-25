import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { setContent, type Content } from '../src/core/data/content';

/** Load the built content tables (npm run content) from `dir` for the action rules, as the game does in the browser. */
export function loadServerContent(dir = 'public/content'): Content {
  const read = (file: string) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const regions = readdirSync(join(dir, 'regions')).filter(f => f.endsWith('.json')).map(f => read('regions/' + f));
  const content: Content = { common: read('common.json'), knowledge: read('knowledge.json'), regions };
  setContent(content);
  return content;
}
