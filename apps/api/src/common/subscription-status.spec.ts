import { describe, expect, it } from 'vitest';
import { isSubscriptionActive } from './subscription-status.js';

const now = Date.parse('2026-06-01T00:00:00.000Z');
const future = new Date(now + 60_000);
const past = new Date(now - 60_000);

describe('subscription status', () => {
  it('accepts trials only before their trial end date', () => {
    expect(
      isSubscriptionActive(
        {
          status: 'TRIALING',
          trialEndsAt: future,
          currentPeriodEnd: future,
          graceEndsAt: null,
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toBe(true);

    expect(
      isSubscriptionActive(
        {
          status: 'TRIALING',
          trialEndsAt: past,
          currentPeriodEnd: future,
          graceEndsAt: null,
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toBe(false);
  });

  it('allows active paid periods and past-due grace periods only until expiry', () => {
    expect(
      isSubscriptionActive(
        {
          status: 'ACTIVE',
          trialEndsAt: null,
          currentPeriodEnd: future,
          graceEndsAt: null,
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toBe(true);
    expect(
      isSubscriptionActive(
        {
          status: 'PAST_DUE',
          trialEndsAt: null,
          currentPeriodEnd: past,
          graceEndsAt: future,
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toBe(true);
    expect(
      isSubscriptionActive(
        {
          status: 'PAST_DUE',
          trialEndsAt: null,
          currentPeriodEnd: future,
          graceEndsAt: past,
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toBe(false);
  });

  it('honors cancellation only through the paid period end', () => {
    expect(
      isSubscriptionActive(
        {
          status: 'CANCELLED',
          trialEndsAt: null,
          currentPeriodEnd: future,
          graceEndsAt: null,
          cancelAtPeriodEnd: true,
        },
        now,
      ),
    ).toBe(true);
    expect(
      isSubscriptionActive(
        {
          status: 'CANCELLED',
          trialEndsAt: null,
          currentPeriodEnd: future,
          graceEndsAt: null,
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toBe(false);
  });
});
