/* Which spotlight guides (ui/guide.ts) a player has seen (GDD §5.1, §3.5): every guide is shown ONCE. The list is kept
   in the save (settings.guides) and also on this device (localStorage, per player), so a server that drops the
   setting (an older build) or a save replaced by the server's copy never brings a guide back (user, 2026-11-26).
   No Phaser dependency. */
import { S, commit, type SaveData } from './save';

/** the device's own list of the guides shown to this player (localStorage; none in private mode) */
const deviceKey = () => 'yuling:guides:' + (S().profile?.playerId ?? 'local');
function deviceGuides(): string[] {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(deviceKey()) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** true once the guide `id` has been shown to this player (in the save or on this device)
 *  @example if (!guideSeen('battle')) void coach(this, steps, 'battle') */
export const guideSeen = (id: string) => (S().settings.guides ?? []).includes(id) || deviceGuides().includes(id);
/** remember that the guide `id` was shown, in the save and on this device, so it is never shown again */
export function markGuide(id: string) {
  const dev = deviceGuides();
  if (!dev.includes(id)) try { globalThis.localStorage?.setItem(deviceKey(), JSON.stringify([...dev, id].slice(-100))); } catch { /* private mode */ }
  const st = S().settings;
  if ((st.guides ??= []).includes(id)) return;
  st.guides.push(id);
  commit();
}

/* ---- 换技能 / 技能升级 guides (GDD §5): the first skill a chapter's story gives besides the starting one (圣光, from the
   village chief before the first boss) brings the child to the skills page, where a spotlight shows how to put a skill
   into battle or take it out (出战 / 拿下, the loadout's size) and how to level it up with 📖 学识积分. ---- */
/** the skill whose arrival starts the skill guides: 圣光 (story.ink › ch4 `# skill: light_beam`) */
export const SKILL_GUIDE_SKILL = 'light_beam';
/** the village's card pointing at 技能 is due: the skill is learnt and that card was never shown
 *  @example if (skillGuideDue(S(), guideSeen)) void this.skillsGuide() */
export const skillGuideDue = (save: SaveData, seen: (id: string) => boolean) =>
  !!save.skills.owned[SKILL_GUIDE_SKILL] && !seen('skills.new');
/** the skills page's guides are due: the skill is learnt and the swap or upgrade guide was never shown */
export const skillPageGuideDue = (save: SaveData, seen: (id: string) => boolean) =>
  !!save.skills.owned[SKILL_GUIDE_SKILL] && (!seen('skills.swap') || !seen('skills.upgrade'));
