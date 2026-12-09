/* 实时 PK 竞技场 HTTP routes (GDD §12.3.5). Every body field is checked here or in PvpService; refusals are
   422 { error, message, detail } (detail = what the child reads). */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fail, json, readBody } from '../http';
import type { AuthenticatedUser } from './auth';
import { PvpError, type PvpService } from '../pvp';
import type { PvpMode, PvpReportReason } from '../../src/core/api/api';

export interface PvpRouteDeps { pvp: PvpService; bodyMax: number }

const id = (v: unknown, max = 80) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : '');

export async function handlePvp(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: PvpRouteDeps): Promise<boolean> {
  if (!path.startsWith('/api/pvp')) return false;
  const { pvp, bodyMax } = deps, me = user.userId;
  try {
    if (req.method === 'GET') {
      if (path === '/api/pvp/status') { json(res, 200, pvp.status(me)); return true; }
      if (path === '/api/pvp/lobby') { json(res, 200, { players: pvp.lobby(me) }); return true; }
      if (path === '/api/pvp/current') { json(res, 200, pvp.current(me)); return true; }
      return false;
    }
    if (req.method !== 'POST') return false;
    const body = await readBody(req, bodyMax);
    switch (path) {
      case '/api/pvp/mode': json(res, 200, pvp.setMode(me, String(body.mode ?? '') as PvpMode)); return true;
      case '/api/pvp/invite': json(res, 200, pvp.invite(me, id(body.playerId))); return true;
      case '/api/pvp/invite/cancel': pvp.cancelInvite(me); json(res, 200, { ok: true }); return true;
      case '/api/pvp/invite/answer': pvp.answerInvite(me, id(body.inviteId), body.accept === true); json(res, 200, { ok: true }); return true;
      case '/api/pvp/queue': json(res, 200, pvp.setQueue(me, body.join === true)); return true;
      case '/api/pvp/ready': pvp.ready(me, id(body.matchId)); json(res, 200, { ok: true }); return true;
      case '/api/pvp/question': json(res, 200, { question: pvp.question(me, id(body.matchId), Number(body.round)) }); return true;
      case '/api/pvp/command': {
        const cmds = body.cmds && typeof body.cmds === 'object' && !Array.isArray(body.cmds) ? body.cmds as Record<string, unknown> : {};
        if (Object.keys(cmds).length > 4) throw new PvpError('bad_command', '指令不对');
        json(res, 200, pvp.command(me, id(body.matchId), Number(body.round), cmds, typeof body.choice === 'string' ? body.choice : undefined));
        return true;
      }
      case '/api/pvp/leave': pvp.leave(me, id(body.matchId)); json(res, 200, { ok: true }); return true;
      case '/api/pvp/block': json(res, 200, pvp.block(me, id(body.playerId), body.on !== false)); return true;
      case '/api/pvp/report': pvp.report(me, id(body.playerId), String(body.reason ?? '') as PvpReportReason); json(res, 200, { ok: true }); return true;
    }
    return false;
  } catch (e) {
    if (e instanceof PvpError) { fail(res, e.status, e.code, e.detail, { detail: e.detail }); return true; }
    throw e;
  }
}
