/* Which spotlight guides (ui/guide.ts) a player has seen (GDD §5.1, §3.5): every guide is shown ONCE. The list is kept
   in the save (settings.guides) and also on this device (localStorage, per player), so a server that drops the
   setting (an older build) or a save replaced by the server's copy never brings a guide back (user, 2026-11-26).
   No Phaser dependency. */
import { S, commit } from './save';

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
