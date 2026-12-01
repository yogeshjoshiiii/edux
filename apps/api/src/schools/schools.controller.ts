import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import {
  JwtAuthGuard,
  PermissionsGuard,
  SchoolAccessGuard,
  SubscriptionGuard,
} from '../auth/auth.guards.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { SchoolsService } from './schools.service.js';

@Controller('schools/:schoolSlug')
@UseGuards(JwtAuthGuard, SchoolAccessGuard, PermissionsGuard)
export class SchoolsController {
  constructor(private readonly schools: SchoolsService) {}

  @Get('dashboard')
  @UseGuards(SubscriptionGuard)
  @RequirePermissions('dashboard:read')
  getDashboard(@Req() request: AuthenticatedRequest) {
    return this.schools.getDashboard(request.schoolContext!.id);
  }

  @Get('billing/subscription')
  @RequirePermissions('billing:manage')
  getSubscription(@Req() request: AuthenticatedRequest) {
    return this.schools.getSubscription(request.schoolContext!.id);
  }
}
