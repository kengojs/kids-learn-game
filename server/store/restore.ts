import type { SaveEnvelope } from '../../src/core/api/api';
import type { Store } from './types';

export function restoreRevision(store: Store, userId: string, revision: number, now = Date.now()): SaveEnvelope {
  const target=store.saveHistory(userId).find(s=>s.rev===revision);
  if(!target)throw new Error('history revision not found');
  const current=store.getSave(userId), next={...target,rev:(current?.rev??0)+1,updatedAt:Math.max(now,(current?.updatedAt??0)+1)};
  if(current)store.addSaveHistory(userId,current,now);
  store.putSave(userId,next);
  return next;
}

