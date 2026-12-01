import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Patch,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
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
import { CreateStudentDto } from './create-student.dto.js';
import { StudentFieldPolicyDto } from './student-field-policy.dto.js';
import { StudentsService } from './students.service.js';
import { UpdateStudentDto } from './update-student.dto.js';

@Controller('schools/:schoolSlug/students')
@UseGuards(JwtAuthGuard, SchoolAccessGuard, PermissionsGuard, SubscriptionGuard)
@RequirePlanFeature('students')
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  @Get('me/portal')
  @RequirePermissions('profile:self:read')
  getMyPortal(@Req() request: AuthenticatedRequest) {
    return this.students.getMyPortal(
      request.schoolContext!.id,
      request.membershipContext!.userId,
    );
  }

  @Get('me/photo')
  @RequirePermissions('profile:self:read')
  async getMyPhoto(
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const photo = await this.students.readPhoto(
      request.schoolContext!.id,
      request.membershipContext!,
    );
    response
      .set({
        'Content-Type': photo.contentType,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(photo.buffer);
  }

  @Get('field-policy')
  @RequirePermissions('students:read')
  getFieldPolicy(@Req() request: AuthenticatedRequest) {
    return this.students.getStudentFieldPolicy(request.schoolContext!.id);
  }

  @Put('field-policy')
  @RequirePermissions('students:fields:manage')
  updateFieldPolicy(
    @Req() request: AuthenticatedRequest,
    @Body() dto: StudentFieldPolicyDto,
  ) {
    return this.students.updateStudentFieldPolicy(
      request.schoolContext!.id,
      request.membershipContext!.id,
      dto,
    );
  }

  @Get('export.csv')
  @RequirePermissions('students:export')
  async exportCsv(
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const csv = await this.students.exportCsv(
      request.schoolContext!.id,
      request.membershipContext!,
    );
    response
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="edux-students.csv"',
        'Cache-Control': 'private, no-store',
      })
      .send(`\uFEFF${csv}`);
  }

  @Get()
  @RequirePermissions('students:read')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.students.list(
      request.schoolContext!.id,
      request.membershipContext!,
      search,
      limit,
    );
  }

  @Post()
  @RequirePermissions('students:write')
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateStudentDto) {
    return this.students.create(
      request.schoolContext!.id,
      request.membershipContext!,
      dto,
    );
  }

  @Patch(':studentId')
  @RequirePermissions('students:write')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('studentId') studentId: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.students.update(
      request.schoolContext!.id,
      request.membershipContext!,
      studentId,
      dto,
    );
  }

  @Post(':studentId/photo')
  @RequirePermissions('students:write:photo')
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  uploadPhoto(
    @Req() request: AuthenticatedRequest,
    @Param('studentId') studentId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Choose a student photo to upload.');
    }

    return this.students.uploadPhoto(
      request.schoolContext!.id,
      studentId,
      file.buffer,
      request.membershipContext!.id,
    );
  }

  @Get(':studentId/photo')
  @RequirePermissions('students:read:photo')
  async getPhoto(
    @Req() request: AuthenticatedRequest,
    @Param('studentId') studentId: string,
    @Res() response: Response,
  ) {
    const photo = await this.students.readPhoto(
      request.schoolContext!.id,
      request.membershipContext!,
      studentId,
    );
    response
      .set({
        'Content-Type': photo.contentType,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(photo.buffer);
  }
}
