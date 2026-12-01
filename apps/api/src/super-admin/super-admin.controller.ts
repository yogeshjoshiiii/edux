import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { SuperAdminGuard, AllowForcedPasswordChange } from './super-admin.guard.js';
import {
  ChangeSuperAdminPasswordDto,
  CreateSubscriptionPlanDto,
  SuperAdminLoginDto,
  TestEmailDto,
  UpdatePlatformSettingDto,
  UpdateSchoolStatusDto,
  UpdateSubscriptionPlanDto,
  UpdateSubscriptionStatusDto,
  UpdateUserStatusDto,
} from './super-admin.dto.js';
import { SuperAdminService } from './super-admin.service.js';
import type { SuperAdminRequest } from './super-admin.types.js';

@Controller('super-admin/auth')
export class SuperAdminAuthController {
  constructor(private readonly superAdmin: SuperAdminService) {}

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body() dto: SuperAdminLoginDto) {
    return this.superAdmin.login(dto);
  }

  @Post('change-password')
  @UseGuards(SuperAdminGuard)
  @AllowForcedPasswordChange()
  changePassword(
    @Req() request: SuperAdminRequest,
    @Body() dto: ChangeSuperAdminPasswordDto,
  ) {
    return this.superAdmin.changePassword(request, dto);
  }

  @Post('logout')
  @UseGuards(SuperAdminGuard)
  @AllowForcedPasswordChange()
  logout(@Req() request: SuperAdminRequest) {
    return this.superAdmin.logout(request);
  }
}

@Controller('super-admin')
@UseGuards(SuperAdminGuard)
export class SuperAdminController {
  constructor(private readonly superAdmin: SuperAdminService) {}

  @Get('dashboard')
  getDashboard() {
    return this.superAdmin.getDashboard();
  }

  @Get('schools')
  listSchools(@Query('q') query?: string) {
    return this.superAdmin.listSchools(query);
  }

  @Patch('schools/:schoolId/status')
  updateSchoolStatus(
    @Req() request: SuperAdminRequest,
    @Param('schoolId') schoolId: string,
    @Body() dto: UpdateSchoolStatusDto,
  ) {
    return this.superAdmin.updateSchoolStatus(
      request.superAdmin!.id,
      schoolId,
      dto.status,
    );
  }

  @Get('users')
  listUsers(@Query('q') query?: string) {
    return this.superAdmin.listUsers(query);
  }

  @Patch('users/:userId/status')
  updateUserStatus(
    @Req() request: SuperAdminRequest,
    @Param('userId') userId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.superAdmin.updateUserStatus(
      request.superAdmin!.id,
      userId,
      dto.status,
    );
  }

  @Get('subscriptions')
  listSubscriptions() {
    return this.superAdmin.listSubscriptions();
  }

  @Patch('subscriptions/:subscriptionId/status')
  updateSubscriptionStatus(
    @Req() request: SuperAdminRequest,
    @Param('subscriptionId') subscriptionId: string,
    @Body() dto: UpdateSubscriptionStatusDto,
  ) {
    return this.superAdmin.updateSubscriptionStatus(
      request.superAdmin!.id,
      subscriptionId,
      dto.status,
    );
  }

  @Get('subscription-plans')
  listSubscriptionPlans() {
    return this.superAdmin.listSubscriptionPlans();
  }

  @Post('subscription-plans')
  createSubscriptionPlan(
    @Req() request: SuperAdminRequest,
    @Body() dto: CreateSubscriptionPlanDto,
  ) {
    return this.superAdmin.createSubscriptionPlan(
      request.superAdmin!.id,
      dto,
    );
  }

  @Patch('subscription-plans/:planId')
  updateSubscriptionPlan(
    @Req() request: SuperAdminRequest,
    @Param('planId') planId: string,
    @Body() dto: UpdateSubscriptionPlanDto,
  ) {
    return this.superAdmin.updateSubscriptionPlan(
      request.superAdmin!.id,
      planId,
      dto,
    );
  }

  @Get('payments')
  listPayments() {
    return this.superAdmin.listPayments();
  }

  @Get('settings')
  listSettings() {
    return this.superAdmin.listSettings();
  }

  @Get('email/status')
  getEmailConfigurationStatus() {
    return this.superAdmin.getEmailConfigurationStatus();
  }

  @Post('email/verify')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  verifyEmailConfiguration(@Req() request: SuperAdminRequest) {
    return this.superAdmin.verifyEmailConfiguration(
      request.superAdmin!.id,
    );
  }

  @Post('email/test')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  sendTestEmail(
    @Req() request: SuperAdminRequest,
    @Body() dto: TestEmailDto,
  ) {
    return this.superAdmin.sendTestEmail(
      request.superAdmin!.id,
      dto.recipient,
    );
  }

  @Put('settings')
  saveSetting(
    @Req() request: SuperAdminRequest,
    @Body() dto: UpdatePlatformSettingDto,
  ) {
    return this.superAdmin.saveSetting(request.superAdmin!.id, dto);
  }

  @Get('audit')
  listAuditLog() {
    return this.superAdmin.listAuditLog();
  }

  @Get('health')
  getSystemHealth() {
    return this.superAdmin.getSystemHealth();
  }
}
