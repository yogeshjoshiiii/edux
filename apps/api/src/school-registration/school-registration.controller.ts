import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { SchoolRegistrationStatus } from '@prisma/client';
import type { Response } from 'express';
import {
  JwtAuthGuard,
  PermissionsGuard,
  SchoolAccessGuard,
  SubscriptionGuard,
} from '../auth/auth.guards.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { SuperAdminGuard } from '../super-admin/super-admin.guard.js';
import type { SuperAdminRequest } from '../super-admin/super-admin.types.js';
import {
  AcceptSchoolOwnerInvitationDto,
  AddSchoolDomainDto,
  ApproveSchoolRegistrationDto,
  CreateSchoolRegistrationDto,
  RejectSchoolRegistrationDto,
  ResendSchoolVerificationDto,
  UpdateSchoolIntegrationDto,
  VerifySchoolRegistrationDto,
} from './school-registration.dto.js';
import { SchoolIntegrationService } from './school-integration.service.js';
import { SchoolRegistrationService } from './school-registration.service.js';

@Controller('school-registrations')
export class PublicSchoolRegistrationController {
  constructor(private readonly registrations: SchoolRegistrationService) {}

  @Get('plans')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  listPlans() {
    return this.registrations.listPlans();
  }

  @Post()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  register(@Body() dto: CreateSchoolRegistrationDto) {
    return this.registrations.register(dto);
  }

  @Post('verify-email')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verifyEmail(@Body() dto: VerifySchoolRegistrationDto) {
    return this.registrations.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  resendVerification(@Body() dto: ResendSchoolVerificationDto) {
    return this.registrations.resendVerification(
      dto.registrationId,
      dto.administratorEmail,
    );
  }

  @Get(':registrationId/status')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  getStatus(@Param('registrationId') registrationId: string) {
    return this.registrations.getStatus(registrationId);
  }
}

@Controller('auth/schools')
export class SchoolOwnerInvitationController {
  constructor(private readonly registrations: SchoolRegistrationService) {}

  @Post('invitations/accept')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  accept(@Body() dto: AcceptSchoolOwnerInvitationDto) {
    return this.registrations.acceptOwnerInvitation(dto.token, dto.password);
  }
}

@Controller('super-admin/school-registrations')
@UseGuards(SuperAdminGuard)
export class SuperAdminSchoolRegistrationController {
  constructor(private readonly registrations: SchoolRegistrationService) {}

  @Get()
  list(@Query('status') status?: string) {
    if (
      status &&
      !Object.values(SchoolRegistrationStatus).includes(
        status as SchoolRegistrationStatus,
      )
    ) {
      throw new BadRequestException('Unknown school registration status.');
    }
    return this.registrations.listRegistrations(
      status as SchoolRegistrationStatus | undefined,
    );
  }

  @Post(':registrationId/approve')
  approve(
    @Req() request: SuperAdminRequest,
    @Param('registrationId') registrationId: string,
    @Body() dto: ApproveSchoolRegistrationDto,
  ) {
    return this.registrations.approve(
      registrationId,
      request.superAdmin!.id,
      dto,
    );
  }

  @Post(':registrationId/reject')
  reject(
    @Req() request: SuperAdminRequest,
    @Param('registrationId') registrationId: string,
    @Body() dto: RejectSchoolRegistrationDto,
  ) {
    return this.registrations.reject(
      registrationId,
      request.superAdmin!.id,
      dto.reason,
    );
  }

  @Post(':registrationId/resend-invitation')
  resendInvitation(@Param('registrationId') registrationId: string) {
    return this.registrations.resendOwnerInvitation(registrationId);
  }
}

@Controller('schools/:schoolSlug/website-integration')
@UseGuards(
  JwtAuthGuard,
  SchoolAccessGuard,
  PermissionsGuard,
  SubscriptionGuard,
)
@RequirePermissions('settings:manage')
export class SchoolIntegrationController {
  constructor(private readonly integrations: SchoolIntegrationService) {}

  @Get()
  getSettings(@Req() request: AuthenticatedRequest) {
    return this.integrations.getSchoolSettings(request.schoolContext!.id);
  }

  @Patch()
  updateSettings(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateSchoolIntegrationDto,
  ) {
    return this.integrations.updateSchoolSettings(
      request.schoolContext!.id,
      request.membershipContext!.id,
      dto,
    );
  }

  @Get('domains')
  listDomains(@Req() request: AuthenticatedRequest) {
    return this.integrations.listSchoolDomains(request.schoolContext!.id);
  }

  @Post('domains')
  addDomain(
    @Req() request: AuthenticatedRequest,
    @Body() dto: AddSchoolDomainDto,
  ) {
    return this.integrations.addDomain(
      request.schoolContext!.id,
      request.membershipContext!.id,
      dto.domain,
    );
  }

  @Post('domains/:domainId/verify')
  verifyDomain(
    @Req() request: AuthenticatedRequest,
    @Param('domainId') domainId: string,
  ) {
    return this.integrations.verifyDomain(
      request.schoolContext!.id,
      request.membershipContext!.id,
      domainId,
    );
  }

  @Delete('domains/:domainId')
  revokeDomain(
    @Req() request: AuthenticatedRequest,
    @Param('domainId') domainId: string,
  ) {
    return this.integrations.revokeSchoolDomain(
      request.schoolContext!.id,
      request.membershipContext!.id,
      domainId,
    );
  }
}

@Controller('integration')
export class PublicSchoolIntegrationController {
  constructor(private readonly integrations: SchoolIntegrationService) {}

  @Get('schools/:publicIdentifier')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  getSchool(@Param('publicIdentifier') publicIdentifier: string) {
    return this.integrations.getPublicSchool(publicIdentifier);
  }

  @Get('resolve-domain')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  resolveDomain(@Query('host') host?: string) {
    if (!host) {
      throw new BadRequestException('A domain host is required.');
    }
    return this.integrations.resolveDomain(host);
  }

  @Get('edux-widget.js')
  @Header('Content-Type', 'application/javascript; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  getWidget(@Res() response: Response) {
    response.send(this.integrations.getWidgetScript());
  }
}

@Controller('super-admin/school-domains')
@UseGuards(SuperAdminGuard)
export class SuperAdminSchoolDomainController {
  constructor(private readonly integrations: SchoolIntegrationService) {}

  @Get()
  list() {
    return this.integrations.listPlatformDomains();
  }

  @Patch(':domainId/approve')
  approve(
    @Req() request: SuperAdminRequest,
    @Param('domainId') domainId: string,
  ) {
    return this.integrations.setPlatformDomainStatus(
      request.superAdmin!.id,
      domainId,
      'APPROVE',
    );
  }

  @Patch(':domainId/revoke')
  revoke(
    @Req() request: SuperAdminRequest,
    @Param('domainId') domainId: string,
  ) {
    return this.integrations.setPlatformDomainStatus(
      request.superAdmin!.id,
      domainId,
      'REVOKE',
    );
  }
}
