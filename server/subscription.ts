import type { SubscriptionInfo } from '../src/core/api/api';
import type { Store } from './store/types';

const DAY = 86_400_000;

/** The account's subscription now (a new account starts its trial here). */
export function currentSubscription(store: Store, userId: string, time: number, trialDays = 7): SubscriptionInfo {
  const subscription = store.getSubscription(userId) ?? { status: 'trial' as const, trialEndsAt: time + trialDays * DAY, expiresAt: null, plan: null };
  store.initSubscription(userId, subscription);
  const status = subscription.expiresAt && subscription.expiresAt > time ? 'active' : subscription.status === 'trial' && time < subscription.trialEndsAt ? 'trial' : 'expired';
  return { ...subscription, status };
}
