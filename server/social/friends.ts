/* Friend list building + mutual notify (online-server-spec §3.2). */
import type { FriendList } from '../../src/core/api/api';
import { cfg } from '../../src/core/data/content';
import type { Store } from '../store/types';
import type { Hub } from '../hub';
import { friendIds, playerCard } from './cards';

export function buildFriendList(store: Store, hub: Hub, playerId: string): FriendList {
  const pendingMax = cfg().friendPendingMax ?? 20;
  store.trimIncomingRequests(playerId, pendingMax);
  const friends = friendIds(store, playerId).map(id => playerCard(store, hub, id));
  const incoming = store.listRequestsTo(playerId).map(r => playerCard(store, hub, r.fromId));
  const outgoing = store.listRequestsFrom(playerId).map(r => playerCard(store, hub, r.toId));
  return { friends, incoming, outgoing };
}

/** push a fresh friends list to this player (and optionally others) */
export function pushFriends(store: Store, hub: Hub, ...playerIds: string[]): void {
  const seen = new Set<string>();
  for (const id of playerIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (!hub.online(id)) continue;
    hub.push(id, { type: 'friends', list: buildFriendList(store, hub, id) });
  }
}

/** when someone goes online/offline, refresh every online friend's list */
export function notifyFriendsPresence(store: Store, hub: Hub, playerId: string): void {
  pushFriends(store, hub, playerId, ...friendIds(store, playerId));
}
