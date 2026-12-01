import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { SubscriptionStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { hashPassword } from '../auth/password-hasher.js';
import { SuperAdminService } from './super-admin.service.js';

describe('SuperAdminService authentication', () => {
  it('creates a membership-independent forced-change session for the global role', async () => {
    const user = {
      id: 'user-1',
      email: 'admin@example.com',
      displayName: 'Yogesh',
      passwordHash: await hashPassword('Temporary-Password-123!'),
      status: 'ACTIVE',
      globalRole: 'SUPER_ADMIN',
      mustChangePassword: true,
    };
    const transaction = {
      user: { update: vi.fn() },
      superAdminSession: { create: vi.fn() },
      globalAuditLog: { create: vi.fn() },
    };
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue(user) },
      $transaction: vi.fn((work: (tx: typeof transaction) => unknown) =>
        work(transaction),
      ),
    };
    const jwt = { signAsync: vi.fn().mockResolvedValue('signed-token') };
    const service = new SuperAdminService(
      prisma as never,
      jwt as never,
      {} as never,
    );

    const session = await service.login({
      email: ' ADMIN@example.com ',
      password: 'Temporary-Password-123!',
    });

    expect(session.user.role).toBe('SUPER_ADMIN');
    expect(session.mustChangePassword).toBe(true);
    expect(session.accessToken).toBe('signed-token');
    expect(transaction.superAdminSession.create).toHaveBeenCalledOnce();
    expect(transaction.globalAuditLog.create).toHaveBeenCalledOnce();
  });

  it('keeps a subscription update committed when its owner email cannot be delivered', async () => {
    const updated = {
      id: 'subscription-1',
      status: 'ACTIVE',
      school: { id: 'school-1', name: 'Sunrise', slug: 'sunrise' },
      plan: { code: 'STARTER', name: 'Starter' },
    };
    const transaction = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({
          id: updated.id,
          status: 'TRIAL',
        }),
        update: vi.fn().mockResolvedValue(updated),
      },
      globalAuditLog: { create: vi.fn() },
    };
    const prisma = {
      $transaction: vi.fn((work: (tx: typeof transaction) => unknown) =>
        work(transaction),
      ),
      schoolMembership: {
        findFirst: vi.fn().mockResolvedValue({
          user: { email: 'owner@example.test' },
        }),
      },
    };
    const email = {
      sendSubscriptionNotification: vi
        .fn()
        .mockRejectedValue(new ServiceUnavailableException('SMTP unavailable')),
    };
    const service = new SuperAdminService(
      prisma as never,
      {} as never,
      email as never,
    );

    const result = await service.updateSubscriptionStatus(
      'admin-1',
      updated.id,
      SubscriptionStatus.ACTIVE,
    );

    expect(transaction.subscription.update).toHaveBeenCalledOnce();
    expect(result.status).toBe('ACTIVE');
    expect(result.emailNotificationStatus).toBe('FAILED');
  });

  it('does not accept an active school-only user as a global administrator', async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'school-owner',
          passwordHash: 'not-checked',
          status: 'ACTIVE',
          globalRole: null,
        }),
      },
    };
    const service = new SuperAdminService(
      prisma as never,
      {} as never,
      {} as never,
    );

    await expect(
      service.login({ email: 'owner@example.com', password: 'some-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('creates packages inactive by default and records an audit event', async () => {
    const plan = {
      id: 'plan-1',
      code: 'STARTER',
      name: 'Starter',
      pricePaisa: 0,
      currency: 'NPR',
      billingMonths: 1,
      maxStudents: 500,
      maxTeachers: 50,
      maxStaff: 20,
      storageLimitMb: 10240,
      customDomainEnabled: false,
      integrationEnabled: true,
      features: null,
      active: false,
    };
    const transaction = {
      subscriptionPlan: { create: vi.fn().mockResolvedValue(plan) },
      globalAuditLog: { create: vi.fn() },
    };
    const prisma = {
      $transaction: vi.fn((work: (tx: typeof transaction) => unknown) =>
        work(transaction),
      ),
    };
    const service = new SuperAdminService(
      prisma as never,
      {} as never,
      {} as never,
    );

    const result = await service.createSubscriptionPlan('admin-1', {
      code: ' starter ',
      name: ' Starter ',
      pricePaisa: 0,
      currency: 'npr',
      billingMonths: 1,
    });

    expect(result.active).toBe(false);
    expect(transaction.subscriptionPlan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          code: 'STARTER',
          name: 'Starter',
          currency: 'NPR',
          active: false,
        }),
      }),
    );
    expect(transaction.globalAuditLog.create).toHaveBeenCalledOnce();
  });
});
