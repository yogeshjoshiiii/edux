import {
  Body,
  Controller,
  Get,
  Param,
  Post,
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
import { AssignTeacherDto } from './assign-teacher.dto.js';
import { ClassroomsService } from './classrooms.service.js';
import { CreateClassroomDto } from './create-classroom.dto.js';
import { EnrollStudentDto } from './enroll-student.dto.js';

@Controller('schools/:schoolSlug/classrooms')
@UseGuards(JwtAuthGuard, SchoolAccessGuard, PermissionsGuard, SubscriptionGuard)
@RequirePlanFeature('classrooms')
export class ClassroomsController {
  constructor(private readonly classrooms: ClassroomsService) {}

  @Get()
  @RequirePermissions('classes:read')
  list(@Req() request: AuthenticatedRequest) {
    return this.classrooms.list(
      request.schoolContext!.id,
      request.membershipContext!,
    );
  }

  @Post()
  @RequirePermissions('classes:write')
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateClassroomDto,
  ) {
    return this.classrooms.create(request.schoolContext!.id, dto);
  }

  @Get(':classroomId/roster')
  @RequirePermissions('classes:read')
  roster(
    @Req() request: AuthenticatedRequest,
    @Param('classroomId') classroomId: string,
  ) {
    return this.classrooms.roster(
      request.schoolContext!.id,
      request.membershipContext!,
      classroomId,
    );
  }

  @Post(':classroomId/enrollments')
  @RequirePermissions('students:write')
  enrollStudent(
    @Req() request: AuthenticatedRequest,
    @Param('classroomId') classroomId: string,
    @Body() dto: EnrollStudentDto,
  ) {
    return this.classrooms.enrollStudent(
      request.schoolContext!.id,
      classroomId,
      dto.studentId,
    );
  }

  @Post(':classroomId/assignments')
  @RequirePermissions('classes:write')
  assignTeacher(
    @Req() request: AuthenticatedRequest,
    @Param('classroomId') classroomId: string,
    @Body() dto: AssignTeacherDto,
  ) {
    return this.classrooms.assignTeacher(
      request.schoolContext!.id,
      classroomId,
      dto,
    );
  }
}
