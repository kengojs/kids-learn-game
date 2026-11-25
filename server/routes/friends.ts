/* Friend routes (online-server-spec §3.2). */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { cfg } from '../../src/core/data/content';
import { dayOf } from '../../src/core/progress/save';
import { cleanName } from '../../src/core/progress/names';
import type { Store } from '../store/types';
import type { Hub } from '../hub';
import { fail, json, readBody } from '../http';
import type { AuthenticatedUser } from './auth';
import { buildFriendList, pushFriends } from '../social/friends';
import { userIdByHeroName } from '../social/cards';

export interface FriendsDeps { store: Store; hub: Hub; clock: () => number; bodyMax: number }

function socialFail(res: ServerResponse, status: number, code: string, detail: string) {
  fail(res, status, code, detail, { detail });
}

export async function handleFriends(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: FriendsDeps): Promise<boolean> {
  const { store, hub, clock, bodyMax } = deps;
  const me = user.userId;

  if (req.method === 'GET' && path === '/api/friends') {
    json(res, 200, buildFriendList(store, hub, me));
    return true;
  }

  if (req.method === 'POST' && path === '/api/friends/request') {
    const body = await readBody(req, bodyMax);
    const raw = typeof body.name === 'string' ? body.name : '';
    const name = cleanName(raw);
    if (!name) { socialFail(res, 422, 'no_player', '没有叫这个名字的勇者'); return true; }
    const targetId = userIdByHeroName(store, name);
    if (!targetId) { socialFail(res, 404, 'no_player', '没有叫这个名字的勇者'); return true; }
    if (targetId === me) { socialFail(res, 422, 'self', '不能加自己为好友'); return true; }
    if (store.areFriends(me, targetId)) { socialFail(res, 409, 'already_friends', '你们已经是好友了'); return true; }
    if (store.getRequest(me, targetId)) { socialFail(res, 409, 'already_sent', '已经发过申请了'); return true; }
    const friendMax = cfg().friendMax ?? 50;
    if (store.friendCount(me) >= friendMax || store.friendCount(targetId) >= friendMax) {
      socialFail(res, 422, 'friend_full', '好友位满了'); return true;
    }
    const now = clock();
    const day = dayOf(now);
    const fromToday = store.listRequestsFrom(me).filter(r => dayOf(r.at) === day).length;
    if (fromToday >= (cfg().friendReqPerDay ?? 20)) {
      socialFail(res, 422, 'too_many_requests', '今天发出的申请太多了，明天再试吧'); return true;
    }
    // reciprocal request → become friends at once
    if (store.getRequest(targetId, me)) {
      store.addFriend(me, targetId, now);
      pushFriends(store, hub, me, targetId);
      json(res, 200, { ok: true });
      return true;
    }
    store.putRequest(me, targetId, now);
    store.trimIncomingRequests(targetId, cfg().friendPendingMax ?? 20);
    pushFriends(store, hub, me, targetId);
    json(res, 200, { ok: true });
    return true;
  }

  if (req.method === 'POST' && path === '/api/friends/respond') {
    const body = await readBody(req, bodyMax);
    const playerId = typeof body.playerId === 'string' ? body.playerId : '';
    const accept = !!body.accept;
    if (!playerId) { socialFail(res, 422, 'bad_args', '缺少玩家'); return true; }
    const reqRow = store.getRequest(playerId, me);
    if (!reqRow) { socialFail(res, 404, 'no_request', '没有这条申请'); return true; }
    if (accept) {
      const friendMax = cfg().friendMax ?? 50;
      if (store.friendCount(me) >= friendMax || store.friendCount(playerId) >= friendMax) {
        socialFail(res, 422, 'friend_full', '好友位满了'); return true;
      }
      store.deleteRequest(playerId, me);
      store.addFriend(me, playerId, clock());
    } else {
      // reject: quietly drop from the sender's outgoing
      store.deleteRequest(playerId, me);
    }
    pushFriends(store, hub, me, playerId);
    json(res, 200, { ok: true });
    return true;
  }

  const del = /^\/api\/friends\/([^/]+)$/.exec(path);
  if (req.method === 'DELETE' && del) {
    const other = decodeURIComponent(del[1]);
    if (!store.areFriends(me, other)) { socialFail(res, 404, 'not_friends', '你们还不是好友'); return true; }
    store.removeFriend(me, other);
    pushFriends(store, hub, me, other);
    json(res, 200, { ok: true });
    return true;
  }

  return false;
}
