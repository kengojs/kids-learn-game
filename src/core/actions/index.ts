/* The action table (online-server-spec §2): every operation that makes or spends something, run by the server (and by
   the mock backend) with the same rule functions the game uses. runAction is the only way to run one. */
import { cfg } from '../data/content';
import { S, setSave, withClock, type SaveData } from '../progress/save';
import { rollCommissions } from '../progress/quests';
import { ActError, type Action, type ActCtx } from './core';
import { battleStart, battleFinish, battleNext } from './battle';
import { learnAnswer } from './learn';
import { taleFinish, titleWear } from './tales';
import { pvpBuyAction, pvpUpgradeAction } from './pvp';
import {
  storyTags, storyFinish, storyMoment, villageRest, storyPetClaim, exploreChest, exploreFinish, questAccept, questTurnIn, commissionClaim, checkinClaim, checkinMakeup, checkinChest,
} from './story';
import {
  favoriteGear, bulkGear, chooseRoll, shopBuy, shopSell, itemSell, itemUse, equipWear, equipRemove, forgeEnhance, forgeReroll, forgeSalvage,
  forgeLock, gemSocket, gemRemove, gemMerge, eggHatch, petEvolve, petRename, petRelease, petReroll, petSetActive, pointsAlloc,
  pointsReset, heroRebirth, skillLearn, skillUpgrade, vitalsDrink, vitalsFillAll, profileCreate, profileEdit,
  debugGrant, profileFace,
} from './items';

export { ActError, type Action, type ActCtx } from './core';

export const ACTIONS: Record<string, Action> = {
  'battle.start': battleStart,
  'battle.finish': battleFinish,
  'battle.next': battleNext,
  'learn.answer': learnAnswer,
  'explore.chest': exploreChest,
  'explore.finish': exploreFinish,
  'story.tags': storyTags,
  'story.finish': storyFinish,
  'story.moment': storyMoment,
  'village.rest': villageRest,
  'storyPet.claim': storyPetClaim,
  'checkin.claim': checkinClaim,
  'checkin.makeup': checkinMakeup,
  'checkin.chest': checkinChest,
  'quest.accept': questAccept,
  'quest.turnIn': questTurnIn,
  'commission.claim': commissionClaim,
  'shop.buy': shopBuy,
  'shop.sell': shopSell,
  'item.sell': itemSell,
  'item.use': itemUse,
  'equip.favorite': favoriteGear,
  'equip.bulk': bulkGear,
  'forge.choose': chooseRoll,
  'equip.wear': equipWear,
  'equip.remove': equipRemove,
  'forge.enhance': forgeEnhance,
  'forge.reroll': forgeReroll,
  'forge.salvage': forgeSalvage,
  'forge.lock': forgeLock,
  'gem.socket': gemSocket,
  'gem.remove': gemRemove,
  'gem.merge': gemMerge,
  'egg.hatch': eggHatch,
  'pet.evolve': petEvolve,
  'pet.rename': petRename,
  'pet.release': petRelease,
  'pet.reroll': petReroll,
  'pet.setActive': petSetActive,
  'points.alloc': pointsAlloc,
  'points.reset': pointsReset,
  'hero.rebirth': heroRebirth,
  'skill.learn': skillLearn,
  'skill.upgrade': skillUpgrade,
  'vitals.drink': vitalsDrink,
  'vitals.fillAll': vitalsFillAll,
  'profile.create': profileCreate,
  'profile.edit': profileEdit,
  'profile.face': profileFace,
  'tale.finish': taleFinish,
  'title.wear': titleWear,
  'pvp.buy': pvpBuyAction,
  'pvp.upgrade': pvpUpgradeAction,
  'debug.grant': debugGrant,
};

/** run one action on a copy of `save`: the copy (changed) and the action's result, or ActError with `save` untouched.
   The rule functions work on the live save (S()), so the copy is made live while the action runs, under ctx's clock. */
export function runAction(save: SaveData, name: string, args: unknown, ctx: ActCtx): { save: SaveData; result: unknown } {
  const fn = Object.prototype.hasOwnProperty.call(ACTIONS, name) ? ACTIONS[name] : undefined;
  if (!fn) throw new ActError('unknown_action', name);
  const copy = structuredClone(save), live = S();
  setSave(copy);
  try {
    const result = withClock({ now: ctx.now, day: ctx.day }, () => fn(copy, args, ctx));
    return { save: copy, result: result === undefined ? null : structuredClone(result) };
  } finally {
    setSave(live);
  }
}

/** the daily upkeep before every action and on every save load (§2.4): today's commissions by the given day, and a
   battle ticket that has run out is dropped */
export function tidySave(save: SaveData, ctx: Pick<ActCtx, 'now' | 'day'>) {
  const live = S();
  setSave(save);
  try {
    withClock(ctx, () => rollCommissions(save, ctx.day));
    const t = save.online?.ticket;
    if (t && ctx.now - t.startedAt > cfg().ticketMaxMinutes * 60000) delete save.online!.ticket;
  } finally {
    setSave(live);
  }
  return save;
}
