import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { setContent, type Content } from '../src/core/data/content';
import { initFsrs } from '../src/core/learn/fsrs';

/** Load the built content tables (npm run content) from `dir` for the action rules, as the game does in the browser. */
export function loadServerContent(dir = 'public/content'): Content {
  const read = (file: string) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const regions = readdirSync(join(dir, 'regions')).filter(f => f.endsWith('.json')).map(f => read('regions/' + f));
  const content: Content = { common: read('common.json'), knowledge: read('knowledge.json'), regions };
  setContent(content);
  return content;
}

/** Everything the action rules need before the server takes requests: the content tables, then the long-term review
    scheduler (ts-fsrs). Without the scheduler every answer to a mastered item — and every answer that masters one —
    throws "call initFsrs() first", the answer is lost, and a won fight made of such answers is refused as "too few
    answers" (bug 2026-11-26: a won rematch showed 这次没打赢). The browser's Boot does the same two steps.
 *  @example await prepareServerRules(process.env.CONTENT_DIR ?? 'public/content') */
export async function prepareServerRules(dir = 'public/content'): Promise<Content> {
  const content = loadServerContent(dir);
  await initFsrs();
  return content;
}
