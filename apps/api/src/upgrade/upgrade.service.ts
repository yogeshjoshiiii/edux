import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import type { MembershipRequestContext } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { assertStudentCapacity } from '../common/subscription-limits.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface PreviewRow {
  rowNumber: number;
  values: Record<string, unknown>;
  errors: string[];
}

function scalarText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

@Injectable()
export class UpgradeService {
  constructor(private readonly prisma: PrismaService) {}

  async exportStudentsXlsx(
    schoolId: string,
    membership: MembershipRequestContext,
  ): Promise<Buffer> {
    const canReadContacts = hasPermission(
      membership.permissions,
      'students:read:contact',
    );
    const canReadPersonal = hasPermission(
      membership.permissions,
      'students:read:personal',
    );
    const students = await this.prisma.student.findMany({
      where: { schoolId, status: 'ACTIVE' },
      select: {
        studentNumber: true,
        firstName: true,
        lastName: true,
        gradeLevel: true,
        ...(canReadPersonal ? { dateOfBirth: true, address: true } : {}),
        ...(canReadContacts
          ? {
              guardianName: true,
              guardianEmail: true,
              guardianPhone: true,
            }
          : {}),
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    const headings = [
      'Student ID',
      'First name',
      'Last name',
      'Grade',
      ...(canReadPersonal ? ['Date of birth', 'Address'] : []),
      ...(canReadContacts
        ? ['Guardian name', 'Guardian email', 'Guardian phone']
        : []),
    ];
    const rows = students.map((student) => [
      student.studentNumber,
      student.firstName,
      student.lastName,
      student.gradeLevel ?? '',
      ...(canReadPersonal
        ? [
            student.dateOfBirth?.toISOString().slice(0, 10) ?? '',
            student.address ?? '',
          ]
        : []),
      ...(canReadContacts
        ? [
            student.guardianName ?? '',
            student.guardianEmail ?? '',
            student.guardianPhone ?? '',
          ]
        : []),
    ]);

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([headings, ...rows]);
    worksheet['!autofilter'] = {
      ref: `A1:${XLSX.utils.encode_col(headings.length - 1)}${rows.length + 1}`,
    };
    worksheet['!freeze'] = { ySplit: 1 };
    worksheet['!cols'] = headings.map((heading, index) => ({
      wch: Math.max(
        heading.length + 2,
        ...rows.map((row) => String(row[index] ?? '').length + 2),
      ),
    }));
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
    const output = XLSX.write(workbook, {
      bookType: 'xlsx',
      type: 'buffer',
      compression: true,
    });
    return Buffer.isBuffer(output) ? output : Buffer.from(output);
  }

  async previewImport(
    schoolId: string,
    actorId: string,
    moduleValue: string,
    file: Express.Multer.File,
  ) {
    const moduleName = moduleValue.toUpperCase();
    const allowedModules = ['STUDENTS', 'TEACHERS', 'CLASSROOMS', 'LIBRARY'];
    if (!allowedModules.includes(moduleName)) {
      throw new BadRequestException(
        'This module is not available for imports yet.',
      );
    }
    if (!/\.(xlsx|csv)$/i.test(file.originalname)) {
      throw new BadRequestException('Use a .xlsx or .csv file.');
    }

    let records: Record<string, unknown>[];
    if (/\.csv$/i.test(file.originalname)) {
      records = parse(file.buffer.toString('utf8'), {
        columns: true,
        skip_empty_lines: true,
        bom: true,
      }) as Record<string, unknown>[];
    } else {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        throw new BadRequestException('The workbook has no worksheets.');
      }
      records = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[sheetName],
        { defval: '' },
      );
    }

    const preview: PreviewRow[] = records.map((values, index) => {
      const normalized = Object.fromEntries(
        Object.entries(values).map(([key, value]) => [
          key.trim().toLowerCase().replace(/\s+/g, '_'),
          typeof value === 'string' ? value.trim() : value,
        ]),
      );
      const errors: string[] = [];
      if (moduleName === 'STUDENTS') {
        if (!normalized.student_id && !normalized['student id']) {
          errors.push('Student ID is required.');
        }
        if (!normalized.first_name && !normalized['first name']) {
          errors.push('First name is required.');
        }
        if (!normalized.last_name && !normalized['last name']) {
          errors.push('Last name is required.');
        }
      }
      return { rowNumber: index + 2, values: normalized, errors };
    });

    const invalidRows = preview.filter((row) => row.errors.length > 0);
    const studentNumbers = preview
      .map((row) =>
        scalarText(
          row.values.student_id ??
            row.values['student id'] ??
            row.values.studentnumber ??
            '',
        ),
      )
      .filter(Boolean);
    const duplicateCount =
      studentNumbers.length -
      new Set(studentNumbers.map((value) => value.toLowerCase())).size;

    const job = await this.prisma.importJob.create({
      data: {
        schoolId,
        actorId,
        module: moduleName as
          | 'STUDENTS'
          | 'TEACHERS'
          | 'CLASSROOMS'
          | 'LIBRARY',
        fileName: file.originalname,
        status: 'PREVIEW',
        summary: {
          totalRows: preview.length,
          invalidRows: invalidRows.length,
          duplicateRows: duplicateCount,
        },
      },
      select: { id: true, status: true, module: true, summary: true },
    });

    return {
      ...job,
      preview: preview.slice(0, 25),
      canConfirm: invalidRows.length === 0 && preview.length > 0,
    };
  }

  async confirmImport(
    schoolId: string,
    membership: MembershipRequestContext,
    importId: string,
    rows: unknown[],
  ) {
    const job = await this.prisma.importJob.findFirst({
      where: { id: importId, schoolId },
    });
    if (!job) {
      throw new NotFoundException('The import job was not found.');
    }
    if (job.status !== 'PREVIEW') {
      throw new BadRequestException('This import has already been processed.');
    }

    let imported = 0;
    let skipped = 0;
    let failed = 0;
    let limitReached = false;

    if (job.module === 'STUDENTS') {
      for (const rawRow of rows) {
        if (limitReached) {
          skipped++;
          continue;
        }
        if (typeof rawRow !== 'object' || rawRow === null) {
          failed++;
          continue;
        }
        const row = rawRow as Record<string, unknown>;
        const studentNumber = scalarText(
          row.student_id ?? row['student id'] ?? '',
        );
        const firstName = scalarText(
          row.first_name ?? row['first name'] ?? '',
        );
        const lastName = scalarText(
          row.last_name ?? row['last name'] ?? '',
        );
        if (!studentNumber || !firstName || !lastName) {
          failed++;
          continue;
        }

        const existing = await this.prisma.student.findUnique({
          where: {
            schoolId_studentNumber: { schoolId, studentNumber },
          },
          select: { id: true },
        });
        if (existing) {
          skipped++;
          continue;
        }

        try {
          await this.prisma.$transaction(async (transaction) => {
            await assertStudentCapacity(transaction, schoolId);
            await transaction.student.create({
              data: {
                schoolId,
                studentNumber,
                firstName,
                lastName,
                gradeLevel:
                  typeof row.grade_level === 'string'
                    ? row.grade_level.trim() || null
                    : typeof row.grade === 'string'
                      ? row.grade.trim() || null
                      : null,
              },
            });
          });
          imported++;
        } catch (error) {
          if (error instanceof ForbiddenException) {
            const response = error.getResponse();
            if (
              typeof response === 'object' &&
              response !== null &&
              'code' in response &&
              response.code === 'PLAN_LIMIT_REACHED'
            ) {
              limitReached = true;
              failed++;
              continue;
            }
          }
          failed++;
        }
      }
    } else {
      throw new BadRequestException(
        'Confirmation is not implemented for this module yet.',
      );
    }

    await this.prisma.importJob.update({
      where: { id: job.id },
      data: {
        status: 'COMPLETED',
        summary: { imported, skipped, failed, limitReached },
      },
    });
    await this.prisma.auditEvent.create({
      data: {
        schoolId,
        actorId: membership.id,
        action: 'data.import.completed',
        entityType: 'ImportJob',
        entityId: job.id,
        metadata: { module: job.module, imported, skipped, failed },
      },
    });
    return { imported, skipped, failed };
  }

  listImports(schoolId: string) {
    return this.prisma.importJob.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        module: true,
        fileName: true,
        status: true,
        summary: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async registerVisitor(
    schoolId: string,
    body: {
      name: string;
      phone?: string;
      purpose: string;
      hostName?: string;
    },
  ) {
    if (!body.name?.trim() || !body.purpose?.trim()) {
      throw new BadRequestException('Visitor name and purpose are required.');
    }
    const passNumber = `VIS-${randomUUID().slice(0, 8).toUpperCase()}`;
    return this.prisma.visitor.create({
      data: {
        schoolId,
        name: body.name.trim(),
        phone: body.phone?.trim() || null,
        purpose: body.purpose.trim(),
        hostName: body.hostName?.trim() || null,
        passNumber,
      },
    });
  }

  listVisitors(schoolId: string) {
    return this.prisma.visitor.findMany({
      where: { schoolId },
      orderBy: { entryAt: 'desc' },
      take: 100,
    });
  }

  async registerVisitorExit(schoolId: string, visitorId: string) {
    const visitor = await this.prisma.visitor.findFirst({
      where: { id: visitorId, schoolId },
    });
    if (!visitor) {
      throw new NotFoundException('The visitor was not found.');
    }
    if (visitor.exitAt) {
      throw new BadRequestException('The visitor has already exited.');
    }
    return this.prisma.visitor.update({
      where: { id: visitor.id },
      data: { exitAt: new Date() },
    });
  }

  listTickets(schoolId: string) {
    return this.prisma.supportTicket.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createTicket(
    schoolId: string,
    body: {
      category: string;
      subject: string;
      description: string;
      priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
    },
  ) {
    if (
      !body.category?.trim() ||
      !body.subject?.trim() ||
      !body.description?.trim()
    ) {
      throw new BadRequestException(
        'Category, subject and description are required.',
      );
    }
    const ticketCode = `TKT-${randomUUID().slice(0, 8).toUpperCase()}`;
    return this.prisma.supportTicket.create({
      data: {
        schoolId,
        ticketCode,
        category: body.category.trim(),
        subject: body.subject.trim(),
        description: body.description.trim(),
        priority: body.priority ?? 'NORMAL',
      },
    });
  }

  listExaminations(schoolId: string) {
    return this.prisma.examination.findMany({
      where: { schoolId },
      orderBy: [{ academicYear: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createExamination(
    schoolId: string,
    body: {
      name: string;
      academicYear: string;
      examType: string;
      weightPercent: number;
    },
  ) {
    if (
      !body.name?.trim() ||
      !body.academicYear?.trim() ||
      !body.examType?.trim()
    ) {
      throw new BadRequestException(
        'Name, academic year and examination type are required.',
      );
    }
    if (!Number.isFinite(body.weightPercent) || body.weightPercent < 0) {
      throw new BadRequestException(
        'The examination weight must be a positive number.',
      );
    }
    return this.prisma.examination.create({
      data: {
        schoolId,
        name: body.name.trim(),
        academicYear: body.academicYear.trim(),
        examType: body.examType.trim(),
        weightPercent: body.weightPercent,
      },
    });
  }

  listAutomations(schoolId: string) {
    return this.prisma.automation.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAutomation(
    schoolId: string,
    body: {
      name: string;
      triggerType: string;
      conditions?: unknown;
      actionType: string;
      target?: unknown;
      status?: 'ENABLED' | 'DISABLED';
    },
  ) {
    if (!body.name?.trim() || !body.triggerType?.trim() || !body.actionType?.trim()) {
      throw new BadRequestException(
        'Name, trigger and action are required.',
      );
    }
    return this.prisma.automation.create({
      data: {
        schoolId,
        name: body.name.trim(),
        triggerType: body.triggerType.trim(),
        conditions: body.conditions as object | undefined,
        actionType: body.actionType.trim(),
        target: body.target as object | undefined,
        status: body.status ?? 'DISABLED',
      },
    });
  }

  listMessages(schoolId: string) {
    return this.prisma.communicationMessage.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
