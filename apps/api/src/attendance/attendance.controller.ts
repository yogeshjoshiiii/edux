import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  JwtAuthGuard,
  PermissionsGuard,
  SchoolAccessGuard,
  SubscriptionGuard,
} from '../auth/auth.guards.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import {
  RequirePermissions,
  RequirePlanFeature,
} from '../auth/permissions.decorator.js';
import { AttendanceService } from './attendance.service.js';
import { MarkAttendanceDto } from './mark-attendance.dto.js';

@Controller('schools/:schoolSlug/attendance')
@UseGuards(JwtAuthGuard, SchoolAccessGuard, PermissionsGuard, SubscriptionGuard)
@RequirePlanFeature('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get()
  @RequirePermissions('attendance:read')
  listToday(
    @Req() request: AuthenticatedRequest,
    @Query('classroomId') classroomId?: string,
  ) {
    return this.attendance.listToday(
      request.schoolContext!.id,
      request.membershipContext!,
      classroomId,
    );
  }

  @Post()
  @RequirePermissions('attendance:write')
  mark(@Req() request: AuthenticatedRequest, @Body() dto: MarkAttendanceDto) {
    return this.attendance.mark(
      request.schoolContext!.id,
      request.membershipContext!,
      dto,
    );
  }
}
