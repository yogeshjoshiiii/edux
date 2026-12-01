import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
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
import { UpgradeService } from './upgrade.service.js';

@Controller('schools/:schoolSlug')
@UseGuards(JwtAuthGuard, SchoolAccessGuard, PermissionsGuard)
export class UpgradeController {
  constructor(private readonly upgrade: UpgradeService) {}

  @Get('data/exports/students.xlsx')
  @UseGuards(SubscriptionGuard)
  @RequirePermissions('students:export')
  @RequirePlanFeature('data')
  async exportStudentsXlsx(
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const workbook = await this.upgrade.exportStudentsXlsx(
      request.schoolContext!.id,
      request.membershipContext!,
    );
    response
      .set({
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':
          'attachment; filename="edux-students.xlsx"',
        'Cache-Control': 'private, no-store',
      })
      .send(workbook);
  }

  @Post('data/imports/preview')
  @UseGuards(SubscriptionGuard)
  @RequirePermissions('students:write')
  @RequirePlanFeature('data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 20 * 1024 * 1024, files: 1 },
    }),
  )
  previewImport(
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query('module') module: string,
  ) {
    if (!file) {
      throw new BadRequestException('Choose an .xlsx or .csv file to preview.');
    }
    return this.upgrade.previewImport(
      request.schoolContext!.id,
      request.membershipContext!.id,
      module,
      file,
    );
  }

  @Post('data/imports/:importId/confirm')
  @UseGuards(SubscriptionGuard)
  @RequirePermissions('students:write')
  @RequirePlanFeature('data')
  confirmImport(
    @Req() request: AuthenticatedRequest,
    @Param('importId') importId: string,
    @Body() body: { rows: unknown[] },
  ) {
    return this.upgrade.confirmImport(
      request.schoolContext!.id,
      request.membershipContext!,
      importId,
      body.rows ?? [],
    );
  }

  @Get('data/imports')
  @UseGuards(SubscriptionGuard)
  @RequirePermissions('students:read')
  @RequirePlanFeature('data')
  listImports(@Req() request: AuthenticatedRequest) {
    return this.upgrade.listImports(request.schoolContext!.id);
  }

  @Get('reception/visitors')
  @RequirePermissions('reception:read')
  listVisitors(@Req() request: AuthenticatedRequest) {
    return this.upgrade.listVisitors(request.schoolContext!.id);
  }

  @Post('reception/visitors')
  @RequirePermissions('reception:write')
  registerVisitor(
    @Req() request: AuthenticatedRequest,
    @Body() body: {
      name: string;
      phone?: string;
      purpose: string;
      hostName?: string;
    },
  ) {
    return this.upgrade.registerVisitor(request.schoolContext!.id, body);
  }

  @Post('reception/visitors/:visitorId/exit')
  @RequirePermissions('reception:write')
  registerVisitorExit(
    @Req() request: AuthenticatedRequest,
    @Param('visitorId') visitorId: string,
  ) {
    return this.upgrade.registerVisitorExit(
      request.schoolContext!.id,
      visitorId,
    );
  }

  @Get('operations/tickets')
  @RequirePermissions('operations:read')
  listTickets(@Req() request: AuthenticatedRequest) {
    return this.upgrade.listTickets(request.schoolContext!.id);
  }

  @Post('operations/tickets')
  @RequirePermissions('operations:write')
  createTicket(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      category: string;
      subject: string;
      description: string;
      priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
    },
  ) {
    return this.upgrade.createTicket(request.schoolContext!.id, body);
  }

  @Get('academics/examinations')
  @RequirePermissions('grades:read')
  listExaminations(@Req() request: AuthenticatedRequest) {
    return this.upgrade.listExaminations(request.schoolContext!.id);
  }

  @Post('academics/examinations')
  @RequirePermissions('grades:write')
  createExamination(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      name: string;
      academicYear: string;
      examType: string;
      weightPercent: number;
    },
  ) {
    return this.upgrade.createExamination(request.schoolContext!.id, body);
  }

  @Get('automation')
  @RequirePermissions('automation:manage')
  listAutomations(@Req() request: AuthenticatedRequest) {
    return this.upgrade.listAutomations(request.schoolContext!.id);
  }

  @Post('automation')
  @RequirePermissions('automation:manage')
  createAutomation(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      name: string;
      triggerType: string;
      conditions?: unknown;
      actionType: string;
      target?: unknown;
      status?: 'ENABLED' | 'DISABLED';
    },
  ) {
    return this.upgrade.createAutomation(request.schoolContext!.id, body);
  }

  @Get('communications')
  @RequirePermissions('communications:manage')
  listMessages(@Req() request: AuthenticatedRequest) {
    return this.upgrade.listMessages(request.schoolContext!.id);
  }
}
