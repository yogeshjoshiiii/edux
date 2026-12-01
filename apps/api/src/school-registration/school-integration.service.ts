import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { resolveTxt } from 'node:dns/promises';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { isSubscriptionActive } from '../common/subscription-status.js';
import type { UpdateSchoolIntegrationDto } from './school-registration.dto.js';
import { normalizeDomain } from './school-registration.utils.js';

const connectionTimestampThrottleMs = 5 * 60 * 1000;

@Injectable()
export class SchoolIntegrationService {
  private readonly logger = new Logger(SchoolIntegrationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async getSchoolSettings(schoolId: string) {
    const [school, integration] = await Promise.all([
      this.prisma.school.findUnique({
        where: { id: schoolId },
        select: {
          id: true,
          name: true,
          slug: true,
          subscription: { include: { plan: true } },
        },
      }),
      this.ensureIntegration(schoolId),
    ]);
    if (!school) {
      throw new NotFoundException('School not found.');
    }

    const publicUrl = this.publicUrl();
    const widgetScriptUrl = `${this.apiUrl()}/integration/edux-widget.js`;
    const portalUrl = new URL(`/${encodeURIComponent(school.slug)}`, publicUrl).toString();
    const accentColor = this.themeString(integration.theme, 'accentColor');
    const logoUrl = this.themeString(integration.theme, 'logoUrl');

    return {
      school: { id: school.id, name: school.name, slug: school.slug },
      publicIdentifier: integration.publicIdentifier,
      widgetEnabled: integration.widgetEnabled,
      lastConnectedAt: integration.lastConnectedAt,
      accentColor,
      logoUrl,
      portalUrl,
      widgetScriptUrl,
      widgetSnippet:
        `<div id="edux-school-login"></div>\n` +
        `<script src="${widgetScriptUrl}" data-school="${integration.publicIdentifier}" defer></script>`,
      domains: await this.prisma.schoolDomain.findMany({
        where: { schoolId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          domain: true,
          verificationValue: true,
          status: true,
          verifiedAt: true,
          approvedAt: true,
          revokedAt: true,
          createdAt: true,
        },
      }),
      customDomainEnabled:
        school.subscription?.plan.customDomainEnabled ?? false,
      integrationEnabled:
        school.subscription?.plan.integrationEnabled ?? false,
    };
  }

  async updateSchoolSettings(
    schoolId: string,
    membershipId: string,
    dto: UpdateSchoolIntegrationDto,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        subscription: { select: { plan: { select: { integrationEnabled: true } } } },
      },
    });
    if (!school) {
      throw new NotFoundException('School not found.');
    }
    if (!school.subscription?.plan.integrationEnabled) {
      throw new ForbiddenException(
        'The current subscription does not include website integration.',
      );
    }

    const integration = await this.ensureIntegration(schoolId);
    const currentTheme = this.themeObject(integration.theme);
    const theme: Prisma.InputJsonObject = {
      ...currentTheme,
      ...(dto.accentColor ? { accentColor: dto.accentColor } : {}),
      ...(dto.logoUrl ? { logoUrl: dto.logoUrl } : {}),
    };
    const updated = await this.prisma.$transaction(async (transaction) => {
      const result = await transaction.schoolIntegration.update({
        where: { id: integration.id },
        data: {
          ...(dto.widgetEnabled !== undefined
            ? { widgetEnabled: dto.widgetEnabled }
            : {}),
          ...(dto.accentColor || dto.logoUrl ? { theme } : {}),
        },
      });
      await transaction.auditEvent.create({
        data: {
          schoolId,
          actorId: membershipId,
          action: 'WEBSITE_INTEGRATION_UPDATED',
          entityType: 'SchoolIntegration',
          entityId: result.id,
          metadata: {
            widgetEnabled: result.widgetEnabled,
            accentColor: dto.accentColor ?? null,
            logoChanged: dto.logoUrl !== undefined,
          },
        },
      });
      return result;
    });
    return {
      publicIdentifier: updated.publicIdentifier,
      widgetEnabled: updated.widgetEnabled,
      accentColor: this.themeString(updated.theme, 'accentColor'),
      logoUrl: this.themeString(updated.theme, 'logoUrl'),
    };
  }

  async addDomain(schoolId: string, membershipId: string, input: string) {
    const domain = normalizeDomain(input);
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        subscription: {
          select: {
            plan: {
              select: {
                customDomainEnabled: true,
                integrationEnabled: true,
              },
            },
          },
        },
      },
    });
    if (!school) {
      throw new NotFoundException('School not found.');
    }
    const subscription = school.subscription;
    if (
      !subscription ||
      (!subscription.plan.customDomainEnabled &&
        !subscription.plan.integrationEnabled)
    ) {
      throw new ForbiddenException(
        'The current subscription does not include verified website integration.',
      );
    }

    const verificationValue = `edux-verification=${randomBytes(24).toString('base64url')}`;
    try {
      const created = await this.prisma.$transaction(async (transaction) => {
        const record = await transaction.schoolDomain.create({
          data: { schoolId, domain, verificationValue },
        });
        await transaction.auditEvent.create({
          data: {
            schoolId,
            actorId: membershipId,
            action: 'SCHOOL_DOMAIN_ADDED',
            entityType: 'SchoolDomain',
            entityId: record.id,
            metadata: { domain },
          },
        });
        return record;
      });
      return this.domainInstructions(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This domain is already registered to an EDUX school.',
        );
      }
      throw error;
    }
  }

  async listSchoolDomains(schoolId: string) {
    const domains = await this.prisma.schoolDomain.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
    });
    return domains.map((domain) => this.domainInstructions(domain));
  }

  async verifyDomain(schoolId: string, membershipId: string, domainId: string) {
    const domain = await this.prisma.schoolDomain.findFirst({
      where: { id: domainId, schoolId },
    });
    if (!domain) {
      throw new NotFoundException('Domain was not found.');
    }
    if (domain.status !== 'PENDING_VERIFICATION') {
      throw new ConflictException(
        'Only domains awaiting DNS verification can be checked.',
      );
    }

    let records: string[][];
    try {
      records = await resolveTxt(`_edux-verification.${domain.domain}`);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? error.code
          : undefined;
      if (code === 'ENODATA' || code === 'ENOTFOUND') {
        throw new BadRequestException(
          'The EDUX DNS verification TXT record was not found yet.',
        );
      }
      this.logger.warn('DNS TXT verification lookup failed.');
      throw new ServiceUnavailableException(
        'DNS could not be checked right now. Retry the verification shortly.',
      );
    }

    const matches = records.some(
      (record) => record.join('') === domain.verificationValue,
    );
    if (!matches) {
      throw new BadRequestException(
        'The DNS TXT value does not match the value shown in the integration center.',
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (transaction) => {
      const result = await transaction.schoolDomain.updateMany({
        where: {
          id: domain.id,
          schoolId,
          status: 'PENDING_VERIFICATION',
        },
        data: { status: 'PENDING_APPROVAL', verifiedAt: now },
      });
      if (result.count !== 1) {
        throw new ConflictException('This domain changed while it was verified.');
      }
      await transaction.auditEvent.create({
        data: {
          schoolId,
          actorId: membershipId,
          action: 'SCHOOL_DOMAIN_DNS_VERIFIED',
          entityType: 'SchoolDomain',
          entityId: domain.id,
          metadata: { domain: domain.domain },
        },
      });
      return transaction.schoolDomain.findUniqueOrThrow({
        where: { id: domain.id },
      });
    });
    return this.domainInstructions(updated);
  }

  async revokeSchoolDomain(
    schoolId: string,
    membershipId: string,
    domainId: string,
  ) {
    const domain = await this.prisma.schoolDomain.findFirst({
      where: { id: domainId, schoolId },
      select: { id: true, domain: true, status: true },
    });
    if (!domain) {
      throw new NotFoundException('Domain was not found.');
    }
    if (domain.status === 'REVOKED') {
      return { id: domain.id, status: domain.status };
    }
    const updated = await this.prisma.$transaction(async (transaction) => {
      const result = await transaction.schoolDomain.update({
        where: { id: domain.id },
        data: { status: 'REVOKED', revokedAt: new Date() },
        select: { id: true, domain: true, status: true },
      });
      await transaction.auditEvent.create({
        data: {
          schoolId,
          actorId: membershipId,
          action: 'SCHOOL_DOMAIN_REVOKED',
          entityType: 'SchoolDomain',
          entityId: domain.id,
          metadata: { domain: domain.domain },
        },
      });
      return result;
    });
    return updated;
  }

  async listPlatformDomains() {
    return this.prisma.schoolDomain.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: {
        school: { select: { id: true, name: true, slug: true, status: true } },
      },
    });
  }

  async setPlatformDomainStatus(
    actorId: string,
    domainId: string,
    action: 'APPROVE' | 'REVOKE',
  ) {
    const domain = await this.prisma.schoolDomain.findUnique({
      where: { id: domainId },
      select: { id: true, schoolId: true, domain: true, status: true },
    });
    if (!domain) {
      throw new NotFoundException('Domain was not found.');
    }
    if (action === 'APPROVE' && domain.status !== 'PENDING_APPROVAL') {
      throw new ConflictException(
        'A domain must pass DNS verification before Super Admin approval.',
      );
    }
    if (action === 'REVOKE' && domain.status === 'REVOKED') {
      return { id: domain.id, domain: domain.domain, status: domain.status };
    }

    const status = action === 'APPROVE' ? 'ACTIVE' : 'REVOKED';
    const now = new Date();
    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.schoolDomain.update({
        where: { id: domain.id },
        data: {
          status,
          approvedAt: action === 'APPROVE' ? now : undefined,
          revokedAt: action === 'REVOKE' ? now : null,
        },
        select: { id: true, domain: true, status: true, schoolId: true },
      });
      await transaction.globalAuditLog.create({
        data: {
          actorId,
          action: action === 'APPROVE' ? 'SCHOOL_DOMAIN_APPROVED' : 'SCHOOL_DOMAIN_REVOKED',
          entityType: 'SchoolDomain',
          entityId: domain.id,
          metadata: { domain: domain.domain, schoolId: domain.schoolId },
        },
      });
      return updated;
    });
  }

  async getPublicSchool(publicIdentifier: string) {
    const integration = await this.prisma.schoolIntegration.findFirst({
      where: {
        publicIdentifier,
        widgetEnabled: true,
        school: { status: 'ACTIVE' },
      },
      select: {
        id: true,
        publicIdentifier: true,
        theme: true,
        school: {
          select: {
            name: true,
            slug: true,
            subscription: {
              select: {
                status: true,
                trialEndsAt: true,
                currentPeriodEnd: true,
                graceEndsAt: true,
                cancelAtPeriodEnd: true,
                plan: { select: { integrationEnabled: true } },
              },
            },
          },
        },
      },
    });
    if (
      !integration ||
      !integration.school.subscription?.plan.integrationEnabled ||
      !isSubscriptionActive(integration.school.subscription)
    ) {
      throw new NotFoundException('School integration was not found or is disabled.');
    }

    const now = Date.now();
    const staleBefore = new Date(now - connectionTimestampThrottleMs);
    await this.prisma.schoolIntegration.updateMany({
      where: {
        id: integration.id,
        OR: [
          { lastConnectedAt: null },
          { lastConnectedAt: { lt: staleBefore } },
        ],
      },
      data: { lastConnectedAt: new Date(now) },
    });

    return {
      name: integration.school.name,
      slug: integration.school.slug,
      portalUrl: new URL(
        `/${encodeURIComponent(integration.school.slug)}`,
        this.publicUrl(),
      ).toString(),
      theme: this.publicTheme(integration.theme),
    };
  }

  async resolveDomain(input: string) {
    const domain = normalizeDomain(input);
    const record = await this.prisma.schoolDomain.findFirst({
      where: {
        domain,
        status: 'ACTIVE',
        school: { status: 'ACTIVE' },
      },
      select: {
        school: {
          select: {
            name: true,
            slug: true,
            subscription: {
              select: {
                status: true,
                trialEndsAt: true,
                currentPeriodEnd: true,
                graceEndsAt: true,
                cancelAtPeriodEnd: true,
                plan: { select: { customDomainEnabled: true } },
              },
            },
          },
        },
      },
    });
    if (
      !record ||
      !record.school.subscription?.plan.customDomainEnabled ||
      !isSubscriptionActive(record.school.subscription)
    ) {
      throw new NotFoundException(
        'This domain is not verified and approved for an EDUX school.',
      );
    }
    return { schoolName: record.school.name, schoolSlug: record.school.slug };
  }

  getWidgetScript(): string {
    const apiUrl = JSON.stringify(this.apiUrl());
    const appUrl = JSON.stringify(this.publicUrl());
    return `(function(){\n` +
      `  var script=document.currentScript;\n` +
      `  if(!script){return;}\n` +
      `  var target=document.getElementById('edux-school-login');\n` +
      `  var identifier=script.getAttribute('data-school');\n` +
      `  if(!target||!identifier){return;}\n` +
      `  var api=${apiUrl};var app=${appUrl};\n` +
      `  target.textContent='Loading school sign-in…';\n` +
      `  fetch(api+'/integration/schools/'+encodeURIComponent(identifier),{headers:{'Accept':'application/json'}})\n` +
      `    .then(function(response){if(!response.ok){throw new Error('School connection failed ('+response.status+').');}return response.json();})\n` +
      `    .then(function(school){\n` +
      `      target.textContent='';target.setAttribute('aria-label',school.name+' sign-in');\n` +
      `      var card=document.createElement('section');card.style.cssText='max-width:420px;padding:24px;border:1px solid #e5e7eb;border-radius:18px;background:#fff;color:#1f2937;font:14px system-ui,sans-serif;box-shadow:0 12px 32px rgba(15,23,42,.08)';\n` +
      `      var color=(school.theme&&school.theme.accentColor)||'#1f2937';\n` +
      `      var logo=school.theme&&school.theme.logoUrl;\n` +
      `      if(logo){var image=document.createElement('img');image.src=logo;image.alt='';image.style.cssText='max-width:120px;max-height:48px;object-fit:contain';card.appendChild(image);}\n` +
      `      var title=document.createElement('h2');title.textContent=school.name;title.style.cssText='margin:12px 0 6px;font-size:22px';card.appendChild(title);\n` +
      `      var note=document.createElement('p');note.textContent='Sign in securely on EDUX. Your password is never entered on this website.';note.style.cssText='margin:0 0 16px;color:#6b7280;line-height:1.5';card.appendChild(note);\n` +
      `      [['Student Login','student'],['Teacher Login','teacher'],['School Admin Login','admin']].forEach(function(item){var link=document.createElement('a');link.textContent=item[0];link.href=school.portalUrl+'/login?entry='+item[1];link.rel='noopener';link.style.cssText='display:block;margin:8px 0;padding:12px 14px;border-radius:11px;background:'+color+';color:#fff;text-align:center;text-decoration:none;font-weight:600';card.appendChild(link);});\n` +
      `      target.appendChild(card);\n` +
      `    }).catch(function(){target.textContent='The EDUX school sign-in is temporarily unavailable. Please try again later.';});\n` +
      `})();\n`;
  }

  private async ensureIntegration(schoolId: string) {
    return this.prisma.schoolIntegration.upsert({
      where: { schoolId },
      create: {
        schoolId,
        publicIdentifier: randomBytes(24).toString('base64url'),
      },
      update: {},
    });
  }

  private domainInstructions<T extends {
    id: string;
    domain: string;
    verificationValue: string;
    status: string;
    verifiedAt: Date | null;
    approvedAt: Date | null;
    revokedAt: Date | null;
    createdAt: Date;
  }>(domain: T) {
    return {
      ...domain,
      dnsRecord: {
        type: 'TXT' as const,
        name: `_edux-verification.${domain.domain}`,
        value: domain.verificationValue,
      },
    };
  }

  private themeString(value: Prisma.JsonValue | null, key: string): string | null {
    const record = this.themeObject(value);
    const result = record[key];
    return typeof result === 'string' ? result : null;
  }

  private themeObject(value: Prisma.JsonValue | null): Record<string, string> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
  }

  private publicTheme(value: Prisma.JsonValue | null) {
    const theme = this.themeObject(value);
    return {
      ...(theme.accentColor ? { accentColor: theme.accentColor } : {}),
      ...(theme.logoUrl?.startsWith('https://')
        ? { logoUrl: theme.logoUrl }
        : {}),
    };
  }

  private publicUrl(): string {
    const value = this.config.get<string>('EDUX_PUBLIC_URL');
    if (!value) {
      throw new ServiceUnavailableException('EDUX_PUBLIC_URL is not configured.');
    }
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Unsupported protocol.');
      }
      return url.toString();
    } catch {
      throw new ServiceUnavailableException(
        'EDUX_PUBLIC_URL must be an absolute HTTP(S) URL.',
      );
    }
  }

  private apiUrl(): string {
    const value = this.config.get<string>('EDUX_API_PUBLIC_URL');
    if (!value) {
      throw new ServiceUnavailableException(
        'EDUX_API_PUBLIC_URL is not configured.',
      );
    }
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Unsupported protocol.');
      }
      return url.toString().replace(/\/+$/, '');
    } catch {
      throw new ServiceUnavailableException(
        'EDUX_API_PUBLIC_URL must be an absolute HTTP(S) URL.',
      );
    }
  }
}
