import type { Request } from 'express';
import type { Prisma, SchoolRole } from '@prisma/client';

export interface AccessTokenClaims {
  sub: string;
  schoolId: string;
  schoolSlug: string;
  iat?: number;
  exp?: number;
}

export interface SchoolRequestContext {
  id: string;
  slug: string;
  name: string;
  subscription: {
    status: string;
    trialEndsAt: Date | null;
    currentPeriodEnd: Date;
    graceEndsAt: Date | null;
    cancelAtPeriodEnd: boolean;
    plan: {
      features: Prisma.JsonValue | null;
      integrationEnabled: boolean;
      customDomainEnabled: boolean;
    };
  } | null;
}

export interface MembershipRequestContext {
  id: string;
  userId: string;
  role: SchoolRole;
  permissions: string[];
}

export interface AuthenticatedRequest extends Request {
  auth?: AccessTokenClaims;
  schoolContext?: SchoolRequestContext;
  membershipContext?: MembershipRequestContext;
}
