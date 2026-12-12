/* Build a child's public PlayerCard from a save (online-server-spec §3.0). */
import type { PlayerCard } from '../../src/core/api/api';
import { migrate, type SaveData } from '../../src/core/progress/save';
import { cleanName, nameKey } from '../../src/core/progress/names';
import type { Store } from '../store/types';
import type { Hub } from '../hub';

export function cardFromSave(playerId: string, data: unknown, online: boolean): PlayerCard {
  let save: SaveData | null = null;
  try { save = migrate(data); } catch { /* ignore bad save */ }
  return {
    playerId,
    name: save?.profile?.heroName ?? '勇者',
    avatar: save?.profile?.avatar ?? 'boy1',
    level: save?.adventure?.level ?? 1,
    online,
    ...(save?.profile?.face ? { face: save.profile.face } : {}),
  };
}

export function playerCard(store: Store, hub: Hub, playerId: string): PlayerCard {
  const env = store.getSave(playerId);
  return cardFromSave(playerId, env?.data, hub.online(playerId));
}

export function friendIds(store: Store, playerId: string): string[] {
  return store.listFriends(playerId).map(f => (f.a === playerId ? f.b : f.a));
}

/** resolve a hero name to the account userId (names table may still hold profile.playerId) */
export function userIdByHeroName(store: Store, rawName: string): string | undefined {
  const name = cleanName(rawName);
  if (!name) return undefined;
  const key = nameKey(name);
  const named = store.nameOwner(key);
  if (named?.startsWith('u_')) return named;
  for (const id of store.allUserIds()) {
    const env = store.getSave(id);
    if (!env) continue;
    try {
      const s = migrate(env.data);
      if (!s.profile) continue;
      if (named && s.profile.playerId === named) return id;
      if (nameKey(s.profile.heroName) === key) return id;
    } catch { /* skip */ }
  }
  return named; // last resort
}
