import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { SuperAdminGuard } from './super-admin.guard.js';

function createContext(request: object): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}

describe('SuperAdminGuard', () => {
  it('rejects a school access token that has no global scope', async () => {
    const jwt = {
      verifyAsync: vi.fn().mockResolvedValue({
        sub: 'school-user',
        schoolId: 'school-1',
        schoolSlug: 'school-one',
      }),
    };
    const prisma = { superAdminSession: { findFirst: vi.fn() } };
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(false) };
    const guard = new SuperAdminGuard(
      jwt as never,
      prisma as never,
      reflector as never,
    );

    await expect(
      guard.canActivate(
        createContext({
          headers: { authorization: 'Bearer school-token' },
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.superAdminSession.findFirst).not.toHaveBeenCalled();
  });

  it('blocks protected routes until the forced password change is complete', async () => {
    const jwt = {
      verifyAsync: vi.fn().mockResolvedValue({
        sub: 'admin-1',
        jti: 'session-id',
        scope: 'super-admin',
      }),
    };
    const prisma = {
      superAdminSession: {
        findFirst: vi.fn().mockResolvedValue({
          user: {
            id: 'admin-1',
            email: 'admin@example.com',
            displayName: 'Yogesh',
            mustChangePassword: true,
          },
        }),
      },
    };
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(false) };
    const guard = new SuperAdminGuard(
      jwt as never,
      prisma as never,
      reflector as never,
    );

    await expect(
      guard.canActivate(
        createContext({
          headers: { authorization: 'Bearer global-token' },
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
