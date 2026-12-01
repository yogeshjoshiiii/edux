import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma, type SchoolRegistrationStatus } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword } from '../auth/password-hasher.js';
import { EmailService } from '../email/email.service.js';
import type {
  ApproveSchoolRegistrationDto,
  CreateSchoolRegistrationDto,
} from './school-registration.dto.js';
import {
  createSchoolSlug,
  createVerificationToken,
  hashToken,
  makeRegistrationKey,
  normalizeEmail,
} from './school-registration.utils.js';

const verificationLifetimeMs = 24 * 60 * 60 * 1000;
const ownerInvitationLifetimeMs = 48 * 60 * 60 * 1000;
const trialLifetimeMs = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class SchoolRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: EmailService,
  ) {}

  listPlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { active: true },
      orderBy: { pricePaisa: 'asc' },
      select: {
        code: true,
        name: true,
        pricePaisa: true,
        currency: true,
        billingMonths: true,
      },
    });
  }

  async register(dto: CreateSchoolRegistrationDto) {
    const schoolEmail = normalizeEmail(dto.schoolEmail);
    const administratorEmail = normalizeEmail(dto.administratorEmail);
    const requestedPlanCode = dto.requestedPlanCode.trim().toUpperCase();
    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { code: requestedPlanCode, active: true },
      select: { code: true },
    });
    if (!plan) {
      throw new BadRequestException('Choose an active subscription package.');
    }

    const token = createVerificationToken();
    const now = new Date();
    const key = makeRegistrationKey(
      schoolEmail,
      administratorEmail,
      dto.officialWebsite,
    );
    const registrationData = {
      schoolName: dto.schoolName.trim(),
      schoolType: dto.schoolType,
      officialWebsite: dto.officialWebsite?.trim() || null,
      schoolEmail,
      contactNumber: dto.contactNumber.trim(),
      address: dto.address.trim(),
      country: dto.country.trim(),
      provinceState: dto.provinceState.trim(),
      city: dto.city.trim(),
      administratorName: dto.administratorName.trim(),
      administratorEmail,
      administratorPhone: dto.administratorPhone.trim(),
      requestedPlanCode: plan.code,
      additionalInformation: dto.additionalInformation?.trim() || null,
    };

    const existing = await this.prisma.schoolRegistration.findUnique({
      where: { deduplicationKey: key },
      select: { id: true, status: true },
    });
    if (existing && existing.status !== 'REJECTED') {
      throw new ConflictException(
        'A registration with these school and administrator details already exists.',
      );
    }

    let registration: {
      id: string;
      schoolName: string;
      administratorEmail: string;
    };
    try {
      registration = existing
        ? await this.prisma.schoolRegistration.update({
            where: { id: existing.id },
            data: {
              ...registrationData,
              status: 'PENDING',
              deduplicationKey: key,
              emailVerificationTokenHash: hashToken(token),
              emailVerificationExpiresAt: new Date(
                now.getTime() + verificationLifetimeMs,
              ),
              emailVerifiedAt: null,
              processedAt: null,
              processedById: null,
              rejectionReason: null,
              schoolId: null,
              administratorUserId: null,
            },
            select: { id: true, schoolName: true, administratorEmail: true },
          })
        : await this.prisma.schoolRegistration.create({
            data: {
              ...registrationData,
              deduplicationKey: key,
              emailVerificationTokenHash: hashToken(token),
              emailVerificationExpiresAt: new Date(
                now.getTime() + verificationLifetimeMs,
              ),
            },
            select: { id: true, schoolName: true, administratorEmail: true },
          });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A registration with these school and administrator details already exists.',
        );
      }
      throw error;
    }

    await this.sendRegistrationEmails(registration, token);
    return {
      registrationId: registration.id,
      status: 'PENDING' as const,
      verificationEmailSent: true as const,
    };
  }

  async resendVerification(
    registrationId: string,
    administratorEmail: string,
  ) {
    const registration = await this.prisma.schoolRegistration.findFirst({
      where: {
        id: registrationId,
        administratorEmail: normalizeEmail(administratorEmail),
        status: 'PENDING',
        emailVerifiedAt: null,
      },
      select: { id: true, schoolName: true, administratorEmail: true },
    });
    if (!registration) {
      throw new NotFoundException('Pending registration was not found.');
    }

    const token = createVerificationToken();
    await this.prisma.schoolRegistration.update({
      where: { id: registration.id },
      data: {
        emailVerificationTokenHash: hashToken(token),
        emailVerificationExpiresAt: new Date(
          Date.now() + verificationLifetimeMs,
        ),
      },
    });
    await this.mailer.sendVerificationEmail(
      registration.administratorEmail,
      registration.schoolName,
      token,
    );

    return { registrationId: registration.id, verificationEmailSent: true };
  }

  async getStatus(registrationId: string) {
    const registration = await this.prisma.schoolRegistration.findUnique({
      where: { id: registrationId },
      select: {
        id: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
        school: { select: { slug: true } },
      },
    });
    if (!registration) {
      throw new NotFoundException('Registration was not found.');
    }
    return {
      registrationId: registration.id,
      status: registration.status,
      emailVerified: registration.emailVerifiedAt !== null,
      submittedAt: registration.createdAt,
      schoolSlug: registration.school?.slug ?? null,
    };
  }

  async verifyEmail(token: string) {
    const now = new Date();
    const tokenHash = hashToken(token);
    const registration = await this.prisma.schoolRegistration.findUnique({
      where: { emailVerificationTokenHash: tokenHash },
      select: { id: true, emailVerificationExpiresAt: true },
    });
    if (
      !registration ||
      !registration.emailVerificationExpiresAt ||
      registration.emailVerificationExpiresAt <= now
    ) {
      throw new BadRequestException(
        'The verification link is invalid or expired. Request a new link.',
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.schoolRegistration.updateMany({
        where: {
          id: registration.id,
          emailVerificationTokenHash: tokenHash,
          emailVerificationExpiresAt: { gt: now },
          emailVerifiedAt: null,
          status: 'PENDING',
        },
        data: {
          emailVerificationTokenHash: null,
          emailVerificationExpiresAt: null,
          emailVerifiedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException(
          'This verification link has already been used or expired.',
        );
      }
      await this.writeGlobalAudit(
        transaction,
        null,
        'SCHOOL_REGISTRATION_EMAIL_VERIFIED',
        'SchoolRegistration',
        registration.id,
      );
    });

    if (!(await this.isAutomaticApprovalEnabled())) {
      return { registrationId: registration.id, status: 'PENDING' as const };
    }
    return this.approve(registration.id, null);
  }

  async listRegistrations(status?: SchoolRegistrationStatus) {
    return this.prisma.schoolRegistration.findMany({
      where: status ? { status } : undefined,
      take: 100,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        schoolName: true,
        schoolType: true,
        officialWebsite: true,
        schoolEmail: true,
        contactNumber: true,
        address: true,
        country: true,
        provinceState: true,
        city: true,
        administratorName: true,
        administratorEmail: true,
        administratorPhone: true,
        requestedPlanCode: true,
        additionalInformation: true,
        status: true,
        emailVerifiedAt: true,
        processedAt: true,
        processedById: true,
        rejectionReason: true,
        schoolId: true,
        administratorUserId: true,
        createdAt: true,
      },
    });
  }

  async approve(
    registrationId: string,
    actorId: string | null,
    dto?: ApproveSchoolRegistrationDto,
  ) {
    const result = await this.provisionRegistration(
      registrationId,
      actorId,
      dto?.note,
    );
    if (result.invitationToken) {
      try {
        await this.mailer.sendOwnerInvitation(
          result.administratorEmail,
          result.schoolName,
          result.invitationToken,
        );
      } catch {
        throw new ServiceUnavailableException(
          `School ${result.slug} was provisioned, but the owner invitation email failed. Retry the invitation from Super Admin.`,
        );
      }
    } else {
      try {
        await this.mailer.sendSchoolApprovalEmail(
          result.administratorEmail,
          result.schoolName,
          result.slug,
        );
      } catch {
        throw new ServiceUnavailableException(
          `School ${result.slug} was provisioned, but the approval email failed.`,
        );
      }
    }

    return {
      registrationId,
      status: 'APPROVED' as const,
      school: {
        id: result.schoolId,
        name: result.schoolName,
        slug: result.slug,
      },
      ownerInvitationSent: Boolean(result.invitationToken),
      approvalEmailSent: true,
      ownerAlreadyHadAnAccount: !result.invitationToken,
    };
  }

  async reject(
    registrationId: string,
    actorId: string,
    reason: string,
  ) {
    const registration = await this.prisma.$transaction(async (transaction) => {
      const current = await transaction.schoolRegistration.findUnique({
        where: { id: registrationId },
        select: {
          id: true,
          schoolName: true,
          administratorEmail: true,
          status: true,
        },
      });
      if (!current) {
        throw new NotFoundException('Registration was not found.');
      }
      if (current.status !== 'PENDING') {
        throw new ConflictException('Only pending registrations can be rejected.');
      }

      await transaction.schoolRegistration.update({
        where: { id: registrationId },
        data: {
          status: 'REJECTED',
          rejectionReason: reason.trim(),
          emailVerificationTokenHash: null,
          emailVerificationExpiresAt: null,
          processedAt: new Date(),
          processedById: actorId,
        },
      });
      await this.writeGlobalAudit(
        transaction,
        actorId,
        'SCHOOL_REGISTRATION_REJECTED',
        'SchoolRegistration',
        registrationId,
        { reason: reason.trim() },
      );
      return current;
    });

    await this.mailer.sendRejection(
      registration.administratorEmail,
      registration.schoolName,
      reason.trim(),
    );
    return { registrationId, status: 'REJECTED' as const };
  }

  async resendOwnerInvitation(registrationId: string) {
    const registration = await this.prisma.schoolRegistration.findUnique({
      where: { id: registrationId },
      select: {
        status: true,
        schoolName: true,
        administratorEmail: true,
        administratorUserId: true,
        schoolId: true,
      },
    });
    if (
      !registration ||
      registration.status !== 'APPROVED' ||
      !registration.administratorUserId ||
      !registration.schoolId
    ) {
      throw new NotFoundException('An owner invitation is not available.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: registration.administratorUserId },
      select: { status: true, globalRole: true },
    });
    if (!user || user.status !== 'INVITED' || user.globalRole) {
      throw new ConflictException('The owner account no longer needs an invitation.');
    }

    const token = createVerificationToken();
    const now = new Date();
    await this.prisma.$transaction(async (transaction) => {
      await transaction.schoolOwnerInvitation.updateMany({
        where: {
          schoolId: registration.schoolId!,
          userId: registration.administratorUserId!,
          acceptedAt: null,
          expiresAt: { gt: now },
        },
        data: { expiresAt: now },
      });
      await transaction.schoolOwnerInvitation.create({
        data: {
          schoolId: registration.schoolId!,
          userId: registration.administratorUserId!,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + ownerInvitationLifetimeMs),
        },
      });
    });
    await this.mailer.sendOwnerInvitation(
      registration.administratorEmail,
      registration.schoolName,
      token,
    );
    return { invitationEmailSent: true };
  }

  async acceptOwnerInvitation(token: string, password: string) {
    const tokenHash = hashToken(token);
    const now = new Date();
    const passwordHash = await hashPassword(password);

    const schoolSlug = await this.prisma.$transaction(async (transaction) => {
      const invitation = await transaction.schoolOwnerInvitation.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          schoolId: true,
          expiresAt: true,
          acceptedAt: true,
          user: { select: { status: true, globalRole: true } },
        },
      });
      if (
        !invitation ||
        invitation.acceptedAt ||
        invitation.expiresAt <= now ||
        invitation.user.status !== 'INVITED' ||
        invitation.user.globalRole
      ) {
        throw new BadRequestException(
          'The owner invitation is invalid, expired or already used.',
        );
      }

      const accepted = await transaction.schoolOwnerInvitation.updateMany({
        where: {
          id: invitation.id,
          acceptedAt: null,
          expiresAt: { gt: now },
        },
        data: { acceptedAt: now },
      });
      if (accepted.count !== 1) {
        throw new ConflictException('This owner invitation has already been used.');
      }

      await transaction.user.update({
        where: { id: invitation.userId },
        data: {
          passwordHash,
          status: 'ACTIVE',
          emailVerifiedAt: now,
        },
      });
      await this.writeGlobalAudit(
        transaction,
        invitation.userId,
        'SCHOOL_OWNER_INVITATION_ACCEPTED',
        'School',
        invitation.schoolId,
      );
      const school = await transaction.school.findUniqueOrThrow({
        where: { id: invitation.schoolId },
        select: { slug: true },
      });
      return school.slug;
    });
    return { accountActivated: true, schoolSlug };
  }

  private async provisionRegistration(
    registrationId: string,
    actorId: string | null,
    note?: string,
  ) {
    const generatedPasswordHash = await hashPassword(
      randomBytes(32).toString('hex'),
    );
    const invitationToken = createVerificationToken();
    const now = new Date();

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM SchoolRegistration WHERE id = ${registrationId} FOR UPDATE
      `;
      const registration = await transaction.schoolRegistration.findUnique({
        where: { id: registrationId },
      });
      if (!registration) {
        throw new NotFoundException('Registration was not found.');
      }
      if (registration.status === 'APPROVED' && registration.schoolId) {
        const school = await transaction.school.findUniqueOrThrow({
          where: { id: registration.schoolId },
          select: { id: true, name: true, slug: true },
        });
        return {
          schoolId: school.id,
          schoolName: school.name,
          slug: school.slug,
          administratorEmail: registration.administratorEmail,
          invitationToken: null,
        };
      }
      if (registration.status !== 'PENDING') {
        throw new ConflictException('Only pending registrations can be approved.');
      }
      if (!registration.emailVerifiedAt) {
        throw new BadRequestException(
          'The administrator email must be verified before approval.',
        );
      }

      const plan = await transaction.subscriptionPlan.findFirst({
        where: { code: registration.requestedPlanCode, active: true },
        select: { id: true },
      });
      if (!plan) {
        throw new BadRequestException(
          'The requested subscription package is no longer available.',
        );
      }

      const email = normalizeEmail(registration.administratorEmail);
      const existingUser = await transaction.user.findUnique({
        where: { email },
        select: { id: true, status: true, globalRole: true },
      });
      if (
        existingUser &&
        (existingUser.status !== 'ACTIVE' || existingUser.globalRole !== null)
      ) {
        throw new ConflictException(
          'The administrator email is already assigned to an inactive or global account.',
        );
      }

      const school = await transaction.school.create({
        data: {
          name: registration.schoolName,
          slug: createSchoolSlug(registration.schoolName),
          schoolType: registration.schoolType,
          officialWebsite: registration.officialWebsite,
          schoolEmail: registration.schoolEmail,
          contactNumber: registration.contactNumber,
          address: registration.address,
          country: registration.country,
          provinceState: registration.provinceState,
          city: registration.city,
          status: 'ACTIVE',
        },
        select: { id: true, name: true, slug: true },
      });
      const user = existingUser
        ? existingUser
        : await transaction.user.create({
            data: {
              email,
              passwordHash: generatedPasswordHash,
              displayName: registration.administratorName,
              status: 'INVITED',
              emailVerifiedAt: registration.emailVerifiedAt,
            },
            select: { id: true, status: true, globalRole: true },
          });

      await transaction.schoolMembership.create({
        data: {
          schoolId: school.id,
          userId: user.id,
          role: 'OWNER',
          isActive: true,
        },
      });

      const trialEnd = new Date(now.getTime() + trialLifetimeMs);
      await transaction.subscription.create({
        data: {
          schoolId: school.id,
          planId: plan.id,
          status: 'TRIALING',
          trialEndsAt: trialEnd,
          currentPeriodStart: now,
          currentPeriodEnd: trialEnd,
        },
      });

      await transaction.schoolIntegration.create({
        data: {
          schoolId: school.id,
          publicIdentifier: randomBytes(24).toString('base64url'),
        },
      });

      const ownerToken = existingUser ? null : invitationToken;
      if (ownerToken) {
        await transaction.schoolOwnerInvitation.create({
          data: {
            schoolId: school.id,
            userId: user.id,
            tokenHash: hashToken(ownerToken),
            expiresAt: new Date(now.getTime() + ownerInvitationLifetimeMs),
          },
        });
      }

      await transaction.schoolRegistration.update({
        where: { id: registration.id },
        data: {
          status: 'APPROVED',
          schoolId: school.id,
          administratorUserId: user.id,
          processedAt: now,
          processedById: actorId,
          rejectionReason: null,
        },
      });
      await this.writeGlobalAudit(
        transaction,
        actorId,
        'SCHOOL_REGISTRATION_APPROVED',
        'School',
        school.id,
        {
          registrationId: registration.id,
          planCode: registration.requestedPlanCode,
          note: note?.trim() || null,
        },
      );

      return {
        schoolId: school.id,
        schoolName: school.name,
        slug: school.slug,
        administratorEmail: registration.administratorEmail,
        invitationToken: ownerToken,
      };
    });
  }

  private async sendRegistrationEmails(
    registration: {
      id: string;
      schoolName: string;
      administratorEmail: string;
    },
    token: string,
  ) {
    const admins = await this.prisma.user.findMany({
      where: { globalRole: 'SUPER_ADMIN', status: 'ACTIVE' },
      select: { email: true },
    });
    if (admins.length === 0) {
      throw new ServiceUnavailableException({
        code: 'REGISTRATION_NOTIFICATION_UNAVAILABLE',
        message:
          'The registration was saved, but no active Super Admin is available to receive its notification.',
        registrationId: registration.id,
      });
    }

    try {
      await this.mailer.sendVerificationEmail(
        registration.administratorEmail,
        registration.schoolName,
        token,
      );
      await Promise.all(
        admins.map((admin) =>
          this.mailer.sendAdminNotification(
            admin.email,
            registration.schoolName,
            registration.id,
          ),
        ),
      );
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw new ServiceUnavailableException({
          code: 'REGISTRATION_EMAIL_FAILED',
          message:
            'The registration was saved, but email delivery did not complete. You can retry verification from the status page.',
          registrationId: registration.id,
        });
      }
      throw error;
    }
  }

  private async isAutomaticApprovalEnabled(): Promise<boolean> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: 'schools.autoApproval.enabled' },
      select: { value: true },
    });
    return setting?.value.toLowerCase() === 'true';
  }

  private async writeGlobalAudit(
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
