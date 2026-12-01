export interface SubscriptionWindow {
  status: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date;
  graceEndsAt: Date | null;
  cancelAtPeriodEnd: boolean;
}

export function isSubscriptionActive(
  subscription: SubscriptionWindow,
  now = Date.now(),
): boolean {
  const periodEnd = subscription.currentPeriodEnd.getTime();
  const trialActive =
    subscription.status === 'TRIALING' &&
    subscription.trialEndsAt !== null &&
    subscription.trialEndsAt.getTime() > now;
  const paidActive =
    subscription.status === 'ACTIVE' && periodEnd > now;
  const graceActive =
    subscription.status === 'PAST_DUE' &&
    subscription.graceEndsAt !== null &&
    subscription.graceEndsAt.getTime() > now;
  const cancelledPeriodActive =
    subscription.status === 'CANCELLED' &&
    subscription.cancelAtPeriodEnd &&
    periodEnd > now;

  return trialActive || paidActive || graceActive || cancelledPeriodActive;
}
