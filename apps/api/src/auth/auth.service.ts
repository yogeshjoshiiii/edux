import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './login.dto.js';
import { resolvePermissions } from './permissions.js';
import type { AccessTokenClaims } from './auth.types.js';
import { verifyPassword } from './password-hasher.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(schoolSlug: string, dto: LoginDto) {
    const membership = await this.prisma.schoolMembership.findFirst({
      where: {
        user: {
          email: dto.email.trim().toLowerCase(),
          status: 'ACTIVE',
        },
        school: {
          slug: schoolSlug,
          status: 'ACTIVE',
        },
        isActive: true,
      },
      include: {
        user: true,
        school: true,
      },
    });

    if (
      !membership ||
      !(await verifyPassword(dto.password, membership.user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const claims: AccessTokenClaims = {
      sub: membership.userId,
      schoolId: membership.schoolId,
      schoolSlug: membership.school.slug,
    };
    const accessToken = await this.jwt.signAsync(claims, {
      expiresIn: '15m',
    });

    await this.prisma.user.update({
      where: { id: membership.userId },
      data: { lastLoginAt: new Date() },
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: membership.userId,
        displayName: membership.user.displayName,
        role: membership.role,
        permissions: resolvePermissions(
          membership.role,
          membership.permissions,
        ),
      },
      school: {
        id: membership.schoolId,
        name: membership.school.name,
        slug: membership.school.slug,
      },
    };
  }
}
