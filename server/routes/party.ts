/* Party HTTP routes (online-server-spec §3.5). */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fail, json, readBody } from '../http';
import type { AuthenticatedUser } from './auth';
import { PartyError, type PartyService } from '../party';
import type { PartyTarget } from '../../src/core/api/api';

export interface PartyRouteDeps { party: PartyService; bodyMax: number }

function refuse(res: ServerResponse, e: PartyError) {
  fail(res, e.status, e.code, e.detail, { detail: e.detail });
}

export async function handleParty(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: PartyRouteDeps): Promise<boolean> {
  const { party, bodyMax } = deps;
  const me = user.userId;
  try {
    if (req.method === 'GET' && path === '/api/party/current') {
      json(res, 200, party.currentOf(me));
      return true;
    }
    if (req.method === 'POST' && path === '/api/party') {
      const body = await readBody(req, bodyMax);
      // 首领挑战 (GDD §10.1.1): a boss party names the boss battle and the tier
      if (body.kind === 'boss') {
        json(res, 200, party.createBossParty(me, String(body.battleId ?? ''), Number(body.tier)));
        return true;
      }
      if (body.kind === 'dungeon') { json(res, 200, party.createDungeonParty(me)); return true; }
      // 统一组队 (2026-12-12): any other body makes a team with no target; the host picks it with /api/party/target
      json(res, 200, party.createOpenParty(me));
      return true;
    }
    if (req.method === 'POST' && path === '/api/party/target') {
      const body = await readBody(req, bodyMax);
      const t = (body.target && typeof body.target === 'object' ? body.target : {}) as PartyTarget;
      json(res, 200, party.setPartyTarget(me, String(body.partyId ?? ''), t));
      return true;
    }
    if (req.method === 'POST' && path === '/api/party/floor') {
      const body = await readBody(req, bodyMax);
      json(res, 200, party.setPartyFloor(me, String(body.partyId ?? ''), Number(body.floor)));
      return true;
    }
    if (req.method === 'POST' && path === '/api/party/invite') {
      const body = await readBody(req, bodyMax);
      party.invite(me, String(body.partyId ?? ''), String(body.playerId ?? ''));
      json(res, 200, { ok: true });
      return true;
    }
    if (req.method === 'POST' && path === '/api/party/invite/answer') {
      const body = await readBody(req, bodyMax);
      const view = party.answerInvite(me, String(body.inviteId ?? ''), !!body.accept);
      json(res, 200, view);
      return true;
    }
    if (req.method === 'POST' && path === '/api/party/leave') {
      const body = await readBody(req, bodyMax);
      party.leave(me, String(body.partyId ?? ''));
      json(res, 200, { ok: true });
      return true;
    }
    if (req.method === 'POST' && path === '/api/party/start') {
      const body = await readBody(req, bodyMax);
      party.startParty(me, String(body.partyId ?? ''));
      json(res, 200, { ok: true });
      return true;
    }
    if (req.method === 'POST' && path === '/api/party/ready') {
      const body = await readBody(req, bodyMax);
      party.setReady(me, String(body.partyId ?? ''), !!body.ready);
      json(res, 200, { ok: true });
      return true;
    }
    if (req.method === 'POST' && path === '/api/party/command') {
      const body = await readBody(req, bodyMax);
      party.partyCommand(
        me,
        String(body.partyId ?? ''),
        Number(body.round),
        (body.cmds && typeof body.cmds === 'object') ? body.cmds as Record<string, unknown> : {},
        body.answer,
      );
      json(res, 200, { ok: true });
      return true;
    }
  } catch (e) {
    if (e instanceof PartyError) { refuse(res, e); return true; }
    throw e;
  }
  return false;
}
