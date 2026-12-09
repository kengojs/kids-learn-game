/* 荣誉商店 actions (GDD §12.3.5): pvp.buy (honor → an orange PvP piece) and pvp.upgrade (honor → that piece red).
   The server checks the series' level, the CURRENT 段位, the wins and the honor with the same rule functions the shop
   page shows (battle/pvp.ts). Honor itself is only ever given by the server's fight settlement. */
import type { SaveData } from '../progress/save';
import { pvpBuy, pvpBuyProblem, pvpOf, pvpUpgrade, pvpUpgradeProblem } from '../battle/pvp';
import { featureOpen, featureLockText } from '../progress/features';
import { argsOf, need, str } from './core';

/** `{ id }`: a 荣誉商店 row (an equipment base id) */
export function pvpBuyAction(s: SaveData, raw: unknown) {
  const a = argsOf(raw), id = str(a.id, 'id', 60);
  need(featureOpen(s, 'pk'), 'pk_locked', featureLockText('pk'));
  const why = pvpBuyProblem(s, id);
  need(!why, 'refused', why ?? '');
  const item = pvpBuy(s, id);
  return { item, honor: pvpOf(s).honor };
}
/** `{ uid }`: an owned PvP piece of a series that can turn red */
export function pvpUpgradeAction(s: SaveData, raw: unknown) {
  const a = argsOf(raw), uid = str(a.uid, 'uid', 60);
  const why = pvpUpgradeProblem(s, uid);
  need(!why, 'refused', why ?? '');
  const item = pvpUpgrade(s, uid);
  return { item, honor: pvpOf(s).honor };
}
