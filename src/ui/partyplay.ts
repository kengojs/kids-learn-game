/* 统一组队 (2026-12-12, user: one team system; only the host picks where to fight; while in a team, fights start as
   team fights). Every way into a fight goes through scenes/common.go('Battle', data); while this device is in a team
   lobby, the gate below takes that tap over:
   - the host: a 野外 field battle, a 地宫 floor or a boss tier becomes the team's target and the team sets off (the
     server's first round brings every member into the fight, wherever they are);
   - a member: told that the host picks (no solo fight while in a team);
   - a story battle: story fights are never team fights — the child may leave the team to play it, or stay.
   PK (挑战榜) and the arena are not team fights and pass through. */
import Phaser from 'phaser';
import { api } from '../app';
import { ActionError, type PartyTarget, type PartyView } from '../core/api/api';
import { findBattle } from '../core/data/content';
import { getLiveSession } from '../scenes/Boot';
import { dialog, toast } from '../scenes/common';

/** what go('Battle', data) asks for, as a team target; 'story' for a story battle; null = not a team fight */
export function partyTargetOf(data: Record<string, unknown>): PartyTarget | 'story' | null {
  if (data.party || data.pvp || data.pk || data.pvpRound) return null;
  if (typeof data.battle === 'string') {
    try {
      const { battle, region } = findBattle(data.battle);
      return battle.field ? { kind: 'region', regionId: region.id, battleId: battle.id } : 'story';
    } catch { return null; }
  }
  const run = data.run as { floor?: number } | undefined;
  if (run && typeof run.floor === 'number') return { kind: 'dungeon', floor: run.floor };
  const boss = data.boss as { battle?: string; tier?: number } | undefined;
  if (boss?.battle) return { kind: 'boss', battleId: boss.battle, tier: Number(boss.tier ?? 0) };
  return null;
}

const failMsg = (e: unknown) => (e instanceof ActionError ? e.detail ?? e.code : '没成功，再试一次');

/** sets the team's target and starts it (host only); true when the team set off */
export async function partyGo(scene: Phaser.Scene, p: PartyView, target: PartyTarget): Promise<boolean> {
  const s = getLiveSession();
  try {
    await api.setPartyTarget(p.id, target);
    await api.startParty(p.id);
    s?.setPartyLocked(true);
    toast(scene, '👥 全队出发！', 'ok');
    return true;
  } catch (e) { toast(scene, failMsg(e), 'bad'); return false; }
}

/** the gate common.go calls before starting the Battle scene; true = handled here (do not start the scene) */
export function partyBattleGate(scene: Phaser.Scene, data: Record<string, unknown>, proceed: () => void): boolean {
  const s = getLiveSession(), p = s?.getParty();
  if (!s || !p || p.state !== 'lobby') return false;
  const target = partyTargetOf(data);
  if (target === null) return false;
  const host = p.hostId === s.getUserId();
  if (target === 'story') {
    void dialog(scene, '故事里的战斗只能一个人打。\n要先离开队伍再去打吗？', ['离开队伍去打', '留在队伍'], { title: '👥 你在队伍里' }).then(async k => {
      if (k !== 0) return;
      try { await api.leaveParty(p.id); proceed(); } catch (e) { toast(scene, failMsg(e), 'bad'); }
    });
    return true;
  }
  if (!host) { toast(scene, '你在队伍里：只有队长能选去哪里打，队长出发时会带上你', 'info'); return true; }
  void partyGo(scene, p, target);
  return true;
}
