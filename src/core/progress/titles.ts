/* 称谓 titles from 故事屋 books (GDD §10.17), kept apart from progress/tales.ts so battle code can read the bonus without
   importing the reward rules. Only the worn title counts: its hero skill power bonus is titleBase + titlePerLevel ×
   (book level − 1), with no cap. */
import { G, cfg } from '../data/content';
import type { SaveData } from './save';

/** a title's bonus by its book's level
 *  @example titleBonusOf(3) // 0.02 + 0.01 × 2 = 0.04 */
export const titleBonusOf = (level: number) => cfg().tales.titleBase + cfg().tales.titlePerLevel * (level - 1);
export const regionTitles = () => G().regions.flatMap(r => r.titleReward
  ? [{ regionId: r.id, titleZh: r.name, titleReward: r.titleReward, level: r.titleReward.level }] : []);

/** the book a title comes from */
export const titleBook = (id: string | null | undefined) => (id ? (G().common.tales ?? []).find(t => t.titleReward.id === id) ?? regionTitles().find(t => t.titleReward.id === id) : undefined);
/** the worn title's hero skill power bonus (0 = none) */
export function titleBonus(s: SaveData): number {
  const t = titleBook(s.tales?.title);
  return t ? titleBonusOf(t.level) : 0;
}
/** a title's name, or '' */
export const titleName = (id: string | null | undefined) => titleBook(id)?.titleReward.name ?? '';
