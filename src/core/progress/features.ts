/* Village features that open with the storybooks (GDD §2.4 功能按书开放, 2026-12-04). A feature is open once the story of
   its book (config `features`: feature → region id) is finished, or when the save already had it before this rule
   (save.features, filled by save migration 10 → 11). A closed feature is not shown at all; the first time the village
   sees one open, it says so once (guide id `feature:<id>`, ui side). Shared by the client and the server's actions.
   No Phaser dependency. */
import { cfg, G } from '../data/content';
import type { SaveData } from './save';

/** the features that open with a book: 伙伴, 地宫 (and 组队), PK, 锻造, 宝石镶嵌 */
export type FeatureId = 'social' | 'dungeon' | 'pk' | 'forge' | 'socket';
/** in the order they open (and the order the village announces them) */
export const FEATURES: FeatureId[] = ['social', 'dungeon', 'pk', 'forge', 'socket'];

/** how each feature is named to the child: emoji, name, one line on what it is */
export const FEATURE_INFO: Record<FeatureId, { emoji: string; name: string; say: string }> = {
  social: { emoji: '👥', name: '伙伴', say: '加好友、看排行榜，看看别的勇者走到哪里了。' },
  dungeon: { emoji: '🏰', name: '地宫挑战', say: '一层一层往下闯，连赢几场就能打开下一层；还能和好友组队一起闯。' },
  pk: { emoji: '⚔️', name: 'PK 挑战榜', say: '在「伙伴 › 排行榜」里挑战别的勇者，赢了涨积分。' },
  forge: { emoji: '🔨', name: '锻造', say: '强化、洗练、合成、分解，让装备变得更强。' },
  socket: { emoji: '💎', name: '宝石镶嵌', say: '在「锻造 › 镶嵌」里把宝石镶到装备上，随时可以拆下来。' },
};

/** the book (region id) whose story opens `id` (config `features`; missing = open from the start) */
export function featureBook(id: FeatureId): string {
  return (cfg().features ?? {})[id] ?? '';
}

/** true when `id` is open for this save: its book is finished, or the save had it before books opened features
 *  @example featureOpen(newSave(), 'forge') // false until 《杰克与魔豆》 is finished */
export function featureOpen(s: SaveData, id: FeatureId): boolean {
  const book = featureBook(id);
  return !book || !!s.regions[book]?.cleared || (s.features ?? []).includes(id);
}

/** what a closed feature tells the child: 「读完第 3 本《杰克与魔豆》就能用锻造了」 */
export function featureLockText(id: FeatureId): string {
  const book = featureBook(id), r = G().regions.find(x => x.id === book);
  const f = FEATURE_INFO[id];
  // no-break spaces keep 「第 3 本」 on one line when the text wraps
  return r ? `读完第 ${r.order} 本《${r.name}》的故事，就能用${f.name}了` : `${f.name}还没有开放`;
}

/** the open features the village has not announced yet (`seen` = guide ids already shown), in opening order */
export function featuresToAnnounce(s: SaveData, seen: (guideId: string) => boolean): FeatureId[] {
  return FEATURES.filter(id => featureBook(id) && featureOpen(s, id) && !seen('feature:' + id));
}
