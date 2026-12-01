import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, type AccountStatus, type SchoolStatus, type SubscriptionStatus } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword, verifyPassword } from '../auth/password-hasher.js';
import { EmailService } from '../email/email.service.js';
import type {
  ChangeSuperAdminPasswordDto,
  CreateSubscriptionPlanDto,
  SuperAdminLoginDto,
  UpdatePlatformSettingDto,
  UpdateSubscriptionPlanDto,
} from './super-admin.dto.js';
import type { SuperAdminRequest } from './super-admin.types.js';

const accessTokenLifetimeSeconds = 15 * 60;

@Injectable()
export class SuperAdminService {
  private readonly logger = new Logger(SuperAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly email: EmailService,
  ) {}

  async login(dto: SuperAdminLoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });

    if (
      !user ||
      user.status !== 'ACTIVE' ||
      user.globalRole !== 'SUPER_ADMIN' ||
      !(await verifyPassword(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const jti = randomUUID();
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      scope: 'super-admin',
      jti,
    });
    const tokenHash = this.hashToken(accessToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + accessTokenLifetimeSeconds * 1000);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: { id: user.id },
        data: { lastLoginAt: now },
      });
      await transaction.superAdminSession.create({
        data: { userId: user.id, tokenHash, expiresAt },
      });
      await this.writeAudit(transaction, user.id, 'SUPER_ADMIN_LOGIN', 'User', user.id);
    });

    return {
      accessToken,
      tokenType: 'Bearer' as const,
      expiresIn: accessTokenLifetimeSeconds,
      mustChangePassword: user.mustChangePassword,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.globalRole,
      },
    };
  }

  async changePassword(
    request: SuperAdminRequest,
    dto: ChangeSuperAdminPasswordDto,
  ) {
    const actor = request.superAdmin!;
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { passwordHash: true },
    });

    if (!user || !(await verifyPassword(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('The current password is incorrect.');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Choose a new password different from the temporary password.');
    }

    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: { id: actor.id },
        data: { passwordHash, mustChangePassword: false },
      });
      await transaction.superAdminSession.updateMany({
        where: {
          userId: actor.id,
          tokenHash: { not: actor.tokenHash },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      await this.writeAudit(
        transaction,
        actor.id,
        'SUPER_ADMIN_PASSWORD_CHANGED',
        'User',
        actor.id,
      );
    });

    return { passwordChanged: true };
  }

  async logout(request: SuperAdminRequest) {
    const actor = request.superAdmin!;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.superAdminSession.updateMany({
        where: { tokenHash: actor.tokenHash, userId: actor.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.writeAudit(
        transaction,
        actor.id,
        'SUPER_ADMIN_LOGOUT',
        'User',
        actor.id,
      );
    });
    return { loggedOut: true };
  }

  async getDashboard() {
    const [
      schools,
      activeSchools,
      users,
      activeUsers,
      subscriptions,
      succeededPayments,
      pendingPayments,
    ] = await Promise.all([
      this.prisma.school.count(),
      this.prisma.school.count({ where: { status: 'ACTIVE' } }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.subscription.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.payment.aggregate({
        where: { status: 'SUCCEEDED' },
        _count: { _all: true },
        _sum: { amountPaisa: true },
      }),
      this.prisma.payment.count({ where: { status: 'PENDING' } }),
    ]);

    return {
      schools: { total: schools, active: activeSchools },
      users: { total: users, active: activeUsers },
      subscriptions: subscriptions.map((item) => ({
        status: item.status,
        count: item._count._all,
      })),
      payments: {
        succeededCount: succeededPayments._count._all,
        succeededAmountPaisa: succeededPayments._sum.amountPaisa ?? 0,
        pendingCount: pendingPayments,
      },
    };
  }

  async listSchools(query?: string) {
    const search = query?.trim();
    return this.prisma.school.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search } },
              { slug: { contains: search } },
            ],
          }
        : undefined,
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { memberships: true, students: true } },
        subscription: { include: { plan: { select: { name: true, code: true } } } },
      },
    });
  }

  async updateSchoolStatus(
    actorId: string,
    schoolId: string,
    status: SchoolStatus,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const school = await transaction.school.findUnique({
        where: { id: schoolId },
        select: { id: true, status: true },
      });
      if (!school) {
        throw new NotFoundException('School not found.');
      }

      const updated = await transaction.school.update({
        where: { id: schoolId },
        data: { status },
        select: { id: true, name: true, slug: true, status: true },
      });
      await this.writeAudit(
        transaction,
        actorId,
        'SCHOOL_STATUS_UPDATED',
        'School',
        schoolId,
        { previousStatus: school.status, status },
      );
      return updated;
    });
  }

  async listUsers(query?: string) {
    const search = query?.trim();
    return this.prisma.user.findMany({
      where: search
        ? {
            OR: [
              { email: { contains: search } },
              { displayName: { contains: search } },
            ],
          }
        : undefined,
      take: 100,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        displayName: true,
        status: true,
        globalRole: true,
        mustChangePassword: true,
        createdAt: true,
        memberships: {
          where: { isActive: true },
          select: { role: true, school: { select: { id: true, name: true, slug: true } } },
        },
      },
    });
  }

  async updateUserStatus(
    actorId: string,
    userId: string,
    status: AccountStatus,
  ) {
    if (actorId === userId && status !== 'ACTIVE') {
      throw new ForbiddenException('You cannot suspend your own Super Admin account.');
    }

    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: userId },
        select: { id: true, status: true, globalRole: true },
      });
      if (!user) {
        throw new NotFoundException('User not found.');
      }
      if (user.globalRole === 'SUPER_ADMIN' && status !== 'ACTIVE') {
        const activeAdmins = await transaction.user.count({
          where: { globalRole: 'SUPER_ADMIN', status: 'ACTIVE' },
        });
        if (activeAdmins <= 1) {
          throw new BadRequestException('At least one active Super Admin must remain.');
        }
      }

      const updated = await transaction.user.update({
        where: { id: userId },
        data: { status },
        select: { id: true, email: true, displayName: true, status: true, globalRole: true },
      });
      if (status !== 'ACTIVE') {
        await transaction.superAdminSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await this.writeAudit(
        transaction,
        actorId,
        'USER_STATUS_UPDATED',
        'User',
        userId,
        { previousStatus: user.status, status },
      );
      return updated;
    });
  }

  async listSubscriptions() {
    return this.prisma.subscription.findMany({
      take: 100,
      orderBy: { updatedAt: 'desc' },
      include: {
        school: { select: { id: true, name: true, slug: true, status: true } },
        plan: { select: { id: true, code: true, name: true, pricePaisa: true, currency: true } },
      },
    });
  }

  async listSubscriptionPlans() {
    return this.prisma.subscriptionPlan.findMany({
      orderBy: { pricePaisa: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        pricePaisa: true,
        currency: true,
        billingMonths: true,
        maxStudents: true,
        maxTeachers: true,
        maxStaff: true,
        storageLimitMb: true,
        customDomainEnabled: true,
        integrationEnabled: true,
        features: true,
        active: true,
      },
    });
  }

  async createSubscriptionPlan(
    actorId: string,
    dto: CreateSubscriptionPlanDto,
  ) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const plan = await transaction.subscriptionPlan.create({
          data: {
            code: dto.code.trim().toUpperCase(),
            name: dto.name.trim(),
            pricePaisa: dto.pricePaisa,
            currency: dto.currency.trim().toUpperCase(),
            billingMonths: dto.billingMonths,
            ...(dto.maxStudents !== undefined
              ? { maxStudents: dto.maxStudents }
              : {}),
            ...(dto.maxTeachers !== undefined
              ? { maxTeachers: dto.maxTeachers }
              : {}),
            ...(dto.maxStaff !== undefined ? { maxStaff: dto.maxStaff } : {}),
            ...(dto.storageLimitMb !== undefined
              ? { storageLimitMb: dto.storageLimitMb }
              : {}),
            ...(dto.customDomainEnabled !== undefined
              ? { customDomainEnabled: dto.customDomainEnabled }
              : {}),
            ...(dto.integrationEnabled !== undefined
              ? { integrationEnabled: dto.integrationEnabled }
              : {}),
            ...(dto.features !== undefined ? { features: dto.features } : {}),
            active: dto.active ?? false,
          },
          select: {
            id: true,
            code: true,
            name: true,
            pricePaisa: true,
            currency: true,
            billingMonths: true,
            maxStudents: true,
            maxTeachers: true,
            maxStaff: true,
            storageLimitMb: true,
            customDomainEnabled: true,
            integrationEnabled: true,
            features: true,
            active: true,
          },
        });
        await this.writeAudit(
          transaction,
          actorId,
          'SUBSCRIPTION_PLAN_CREATED',
          'SubscriptionPlan',
          plan.id,
          { code: plan.code, active: plan.active },
        );
        return plan;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A subscription package with this code already exists.',
        );
      }
      throw error;
    }
  }

  async updateSubscriptionPlan(
    actorId: string,
    planId: string,
    dto: UpdateSubscriptionPlanDto,
  ) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Provide at least one package setting to update.');
    }

    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.subscriptionPlan.findUnique({
        where: { id: planId },
        select: { id: true, code: true },
      });
      if (!current) {
        throw new NotFoundException('Subscription package was not found.');
      }

      const updated = await transaction.subscriptionPlan.update({
        where: { id: planId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.pricePaisa !== undefined
            ? { pricePaisa: dto.pricePaisa }
            : {}),
          ...(dto.currency !== undefined
            ? { currency: dto.currency.trim().toUpperCase() }
            : {}),
          ...(dto.billingMonths !== undefined
            ? { billingMonths: dto.billingMonths }
            : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
          ...(dto.maxStudents !== undefined
            ? { maxStudents: dto.maxStudents }
            : {}),
          ...(dto.maxTeachers !== undefined
            ? { maxTeachers: dto.maxTeachers }
            : {}),
          ...(dto.maxStaff !== undefined ? { maxStaff: dto.maxStaff } : {}),
          ...(dto.storageLimitMb !== undefined
            ? { storageLimitMb: dto.storageLimitMb }
            : {}),
          ...(dto.customDomainEnabled !== undefined
            ? { customDomainEnabled: dto.customDomainEnabled }
            : {}),
          ...(dto.integrationEnabled !== undefined
            ? { integrationEnabled: dto.integrationEnabled }
            : {}),
          ...(dto.features !== undefined ? { features: dto.features } : {}),
        },
        select: {
          id: true,
          code: true,
          name: true,
          pricePaisa: true,
          currency: true,
          billingMonths: true,
          maxStudents: true,
          maxTeachers: true,
          maxStaff: true,
          storageLimitMb: true,
          customDomainEnabled: true,
          integrationEnabled: true,
          features: true,
          active: true,
        },
      });
      await this.writeAudit(
        transaction,
        actorId,
        'SUBSCRIPTION_PLAN_UPDATED',
        'SubscriptionPlan',
        planId,
        { changedFields: Object.keys(dto) },
      );
      return updated;
    });
  }

  async updateSubscriptionStatus(
    actorId: string,
    subscriptionId: string,
    status: SubscriptionStatus,
  ) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const subscription = await transaction.subscription.findUnique({
        where: { id: subscriptionId },
        select: { id: true, status: true },
      });
      if (!subscription) {
        throw new NotFoundException('Subscription not found.');
      }
      const updated = await transaction.subscription.update({
        where: { id: subscriptionId },
        data: { status },
        include: {
          school: { select: { id: true, name: true, slug: true } },
          plan: { select: { code: true, name: true } },
        },
      });
      await this.writeAudit(
        transaction,
        actorId,
        'SUBSCRIPTION_STATUS_UPDATED',
        'Subscription',
        subscriptionId,
        { previousStatus: subscription.status, status },
      );
      return { updated, previousStatus: subscription.status };
    });

    if (result.previousStatus === status) {
      return { ...result.updated, emailNotificationStatus: 'NOT_REQUIRED' as const };
    }

    const owner = await this.prisma.schoolMembership.findFirst({
      where: {
        schoolId: result.updated.school.id,
        role: 'OWNER',
        isActive: true,
        user: { status: 'ACTIVE' },
      },
      select: { user: { select: { email: true } } },
    });
    if (!owner) {
      return { ...result.updated, emailNotificationStatus: 'NO_ACTIVE_OWNER' as const };
    }

    try {
      await this.email.sendSubscriptionNotification(
        owner.user.email,
        result.updated.school.name,
        status,
        'Contact your school administrator if you have questions about this change.',
      );
      return { ...result.updated, emailNotificationStatus: 'SENT' as const };
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) {
        throw error;
      }
      this.logger.warn(
        `Subscription ${subscriptionId} was updated, but its email notification failed.`,
      );
      return { ...result.updated, emailNotificationStatus: 'FAILED' as const };
    }
  }

  async listPayments() {
    return this.prisma.payment.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: {
        school: { select: { id: true, name: true, slug: true } },
        invoice: { select: { id: true, invoiceCode: true } },
      },
    });
  }

  async listSettings() {
    return this.prisma.platformSetting.findMany({
      orderBy: { key: 'asc' },
      select: { key: true, value: true, updatedAt: true },
    });
  }

  getEmailConfigurationStatus() {
    return this.email.getConfigurationStatus();
  }

  async verifyEmailConfiguration(actorId: string) {
    await this.prisma.$transaction((transaction) =>
      this.writeAudit(
        transaction,
        actorId,
        'SMTP_CONNECTION_VERIFICATION_REQUESTED',
        'EmailConfiguration',
        null,
      ),
    );
    return this.email.verifyConnection();
  }

  async sendTestEmail(actorId: string, recipient: string) {
    await this.prisma.$transaction((transaction) =>
      this.writeAudit(
        transaction,
        actorId,
        'TEST_EMAIL_REQUESTED',
        'EmailConfiguration',
        null,
      ),
    );
    return this.email.sendTestEmail(recipient.trim());
  }

  async saveSetting(actorId: string, dto: UpdatePlatformSettingDto) {
    return this.prisma.$transaction(async (transaction) => {
      const setting = await transaction.platformSetting.upsert({
        where: { key: dto.key },
        create: {
          key: dto.key,
          value: dto.value,
          updatedById: actorId,
        },
        update: {
          value: dto.value,
          updatedById: actorId,
        },
        select: { key: true, value: true, updatedAt: true },
      });
      await this.writeAudit(
        transaction,
        actorId,
        'PLATFORM_SETTING_UPDATED',
        'PlatformSetting',
        dto.key,
      );
      return setting;
    });
  }

  async listAuditLog() {
    return this.prisma.globalAuditLog.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: { select: { id: true, email: true, displayName: true } },
      },
    });
  }

  async getSystemHealth() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      database: 'connected',
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      checkedAt: new Date().toISOString(),
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async writeAudit(
    transaction: Prisma.TransactionClient,
    actorId: string | null,
    action: string,
    entityType: string,
    entityId: string | null,
    metadata?: Prisma.InputJsonObject,
  ) {
    await transaction.globalAuditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        ...(metadata ? { metadata } : {}),
      },
    });
  }
}
