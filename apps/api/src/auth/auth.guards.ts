import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service.js';
import { isSubscriptionActive } from '../common/subscription-status.js';
import {
  REQUIRED_PERMISSIONS,
  REQUIRED_PLAN_FEATURE,
} from './permissions.decorator.js';
import { hasPermission, resolvePermissions } from './permissions.js';
import type { AccessTokenClaims, AuthenticatedRequest } from './auth.types.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const [scheme, token] = authorization?.split(' ') ?? [];

    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Authentication is required.');
    }

    try {
      request.auth = await this.jwt.verifyAsync<AccessTokenClaims>(token);
    } catch {
      throw new UnauthorizedException(
        'The access token is invalid or expired.',
      );
    }

    if (
      !request.auth.sub ||
      !request.auth.schoolId ||
      !request.auth.schoolSlug
    ) {
      throw new UnauthorizedException('The access token is invalid.');
    }

    return true;
  }
}

@Injectable()
export class SchoolAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const claims = request.auth;
    const requestedSlug = request.params.schoolSlug;

    if (!claims || !requestedSlug || claims.schoolSlug !== requestedSlug) {
      throw new ForbiddenException('You do not have access to this school.');
    }

    const membership = await this.prisma.schoolMembership.findFirst({
      where: {
        userId: claims.sub,
        schoolId: claims.schoolId,
        isActive: true,
        user: { status: 'ACTIVE' },
        school: { slug: requestedSlug, status: 'ACTIVE' },
      },
      include: {
        school: { include: { subscription: { include: { plan: true } } } },
      },
    });

    if (!membership) {
      throw new ForbiddenException('You do not have access to this school.');
    }

    request.schoolContext = {
      id: membership.school.id,
      slug: membership.school.slug,
      name: membership.school.name,
      subscription: membership.school.subscription,
    };
    request.membershipContext = {
      id: membership.id,
      userId: membership.userId,
      role: membership.role,
      permissions: resolvePermissions(membership.role, membership.permissions),
    };

    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions =
      this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    if (requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const permissions = request.membershipContext?.permissions ?? [];
    if (
      !requiredPermissions.every((permission) =>
        hasPermission(permissions, permission),
      )
    ) {
      throw new ForbiddenException('You do not have permission for this action.');
    }
    return true;
  }
}

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const subscription = request.schoolContext?.subscription;

    if (!subscription) {
      throw new ForbiddenException({
        code: 'SUBSCRIPTION_REQUIRED',
        message: 'An active school subscription is required.',
      });
    }

    if (!isSubscriptionActive(subscription)) {
      throw new HttpException(
        {
          code: 'SUBSCRIPTION_INACTIVE',
          message:
            'The school subscription is inactive. Contact the school owner.',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    const requiredFeature = this.reflector.getAllAndOverride<string>(
      REQUIRED_PLAN_FEATURE,
      [context.getHandler(), context.getClass()],
    );
    if (requiredFeature && subscription.plan.features !== null) {
      const features = subscription.plan.features;
      if (
        !Array.isArray(features) ||
        !features.every((feature) => typeof feature === 'string') ||
        !features.includes(requiredFeature)
      ) {
        throw new ForbiddenException({
          code: 'PLAN_FEATURE_UNAVAILABLE',
          feature: requiredFeature,
          message:
            'This feature is not included in the school subscription package.',
        });
      }
    }

    return true;
  }
}
