import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  SuperAdminClaims,
  SuperAdminRequest,
} from './super-admin.types.js';

export const ALLOW_FORCED_PASSWORD_CHANGE = 'allowForcedPasswordChange';
export const AllowForcedPasswordChange = () =>
  SetMetadata(ALLOW_FORCED_PASSWORD_CHANGE, true);

@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SuperAdminRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Super Admin authentication is required.');
    }

    let claims: SuperAdminClaims;
    try {
      claims = await this.jwt.verifyAsync<SuperAdminClaims>(token);
    } catch {
      throw new UnauthorizedException('The access token is invalid or expired.');
    }

    if (
      !claims.sub ||
      !claims.jti ||
      claims.scope !== 'super-admin'
    ) {
      throw new UnauthorizedException('The access token is invalid.');
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const session = await this.prisma.superAdminSession.findFirst({
      where: {
        tokenHash,
        userId: claims.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: {
          status: 'ACTIVE',
          globalRole: 'SUPER_ADMIN',
        },
      },
      include: { user: true },
    });

    if (!session) {
      throw new UnauthorizedException('The Super Admin session is no longer active.');
    }

    request.superAdmin = {
      id: session.user.id,
      email: session.user.email,
      displayName: session.user.displayName,
      mustChangePassword: session.user.mustChangePassword,
      tokenHash,
    };

    const allowedDuringForcedChange = this.reflector.getAllAndOverride<boolean>(
      ALLOW_FORCED_PASSWORD_CHANGE,
      [context.getHandler(), context.getClass()],
    );
    if (session.user.mustChangePassword && !allowedDuringForcedChange) {
      throw new ForbiddenException({
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'Change your temporary password before continuing.',
      });
    }

    return true;
  }
}
