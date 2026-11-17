/* Subscription (GDD §11): VIP is the right to use the app and nothing else. New players get a 7-day
   trial; after it ends the app is locked behind the paywall, and the save is kept. */
import type { Api, SubscriptionInfo } from '../api/api';
import { S } from './save';

export async function refreshSubscription(api: Api): Promise<SubscriptionInfo> {
  const s = await api.getSubscription();
  S().subscription = { status: s.status, trialEndsAt: s.trialEndsAt, expiresAt: s.expiresAt, plan: s.plan };
  return s;
}
export const locked = () => S().subscription.status === 'expired';
export function daysLeft(nowMs: number) {
  const s = S().subscription, end = s.status === 'active' ? s.expiresAt ?? 0 : s.trialEndsAt;
  return Math.max(0, Math.ceil((end - nowMs) / 86400000));
}
export async function purchase(api: Api, plan: string, days: number) {
  const s = await api.purchase(plan, days);
  S().subscription = { status: s.status, trialEndsAt: s.trialEndsAt, expiresAt: s.expiresAt, plan: s.plan };
  return s;
}
