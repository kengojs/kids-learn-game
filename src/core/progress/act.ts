/* act(name, args): run an action of src/core/actions on the server (online-server-spec §2.1). The play session queues it
   behind the save uploads and puts the server's save into the live one in place; this module only knows which session
   is live and words a failure for the child. No Phaser dependency. */
import { ActionError, AuthError, ClientTooOldError, ConflictError, OfflineError, type ActResult } from '../api/api';
import { SaveTooNewError } from './save';

export interface Actor { act<R = unknown>(name: string, args?: unknown): Promise<ActResult<R>> }
let actor: Actor | null = null;

/** the logged-in session's queue (Boot sets it, logout clears it) */
export function setActor(a: Actor | null) { actor = a; }

/** run one action and give back its result; throws ActionError (refused / locked), ConflictError, OfflineError, AuthError */
export async function act<R = any>(name: string, args: unknown = {}): Promise<R> {
  if (!actor) throw new OfflineError('not logged in');
  return (await actor.act<R>(name, args)).result;
}

/** what to tell the child when an action failed; null when another screen already says it (409 sync, kicked, offline) */
export function actFailText(e: unknown): string | null {
  if (e instanceof ActionError) {
    if (e.code === 'locked') return '试玩结束了，请家长开通后继续';
    return e.detail && /[\u4e00-\u9fff]/.test(e.detail) ? e.detail : '这一步没有成功';
  }
  if (e instanceof ConflictError || e instanceof AuthError || e instanceof ClientTooOldError || e instanceof SaveTooNewError) return null;
  if (e instanceof OfflineError || e instanceof TypeError) return null;
  return '这一步没有成功，请再试一次';
}
