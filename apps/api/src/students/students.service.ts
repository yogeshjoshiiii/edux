import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Prisma } from '@prisma/client';
import type { MembershipRequestContext } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { getSchoolDate, schoolDateAsUtcDate } from '../common/school-date.js';
import { assertStudentCapacity } from '../common/subscription-limits.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateStudentDto } from './create-student.dto.js';
import { UpdateStudentDto } from './update-student.dto.js';
import {
  optionalStudentFieldKeys,
  type OptionalStudentFieldKey,
  type StudentFieldPolicyDto,
} from './student-field-policy.dto.js';
import { detectStudentImageType, escapeCsvCell } from './student-file-utils.js';

const logger = new Logger('StudentsService');
const studentPhotoKeyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

function isOptionalStudentFieldKey(
  value: string,
): value is OptionalStudentFieldKey {
  return optionalStudentFieldKeys.some((key) => key === value);
}

function isNodeErrorWithCode(
  error: unknown,
  code: string,
): error is NodeJS.ErrnoException {
  return (
    error instanceof Error &&
    'code' in error &&
    typeof error.code === 'string' &&
    error.code === code
  );
}

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private get privateFilesDirectory(): string {
    return resolve(
      this.config.get<string>('EDUX_PRIVATE_FILES_DIR') ?? 'private-files',
    );
  }

  async list(
    schoolId: string,
    membership: MembershipRequestContext,
    search?: string,
    limitValue?: string,
  ) {
    const parsedLimit = Number(limitValue);
    const take =
      Number.isInteger(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 50;
    const normalizedSearch = search?.trim();

    const canReadContacts = hasPermission(
      membership.permissions,
      'students:read:contact',
    );
    const canReadPersonal = hasPermission(
      membership.permissions,
      'students:read:personal',
    );
    const canReadPhoto = hasPermission(
      membership.permissions,
      'students:read:photo',
    );
    const students = await this.prisma.student.findMany({
      where: {
        schoolId,
        status: 'ACTIVE',
        ...(membership.role === 'TEACHER'
          ? {
              enrollments: {
                some: {
                  schoolId,
                  endedAt: null,
                  classroom: {
                    assignments: {
                      some: {
                        schoolId,
                        teacher: { userId: membership.userId },
                      },
                    },
                  },
                },
              },
            }
          : {}),
        ...(normalizedSearch
          ? {
              OR: [
                { studentNumber: { contains: normalizedSearch } },
                { firstName: { contains: normalizedSearch } },
                { lastName: { contains: normalizedSearch } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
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
        status: true,
        photoStorageKey: true,
        createdAt: true,
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take,
    });

    return students.map(({ photoStorageKey, ...student }) => ({
      ...student,
      photoAvailable: canReadPhoto && photoStorageKey !== null,
    }));
  }

  async create(
    schoolId: string,
    membership: MembershipRequestContext,
    dto: CreateStudentDto,
  ) {
    if (
      !dto.studentNumber.trim() ||
      !dto.firstName.trim() ||
      !dto.lastName.trim()
    ) {
      throw new BadRequestException(
        'Student ID, first name and last name cannot be blank.',
      );
    }

    if (
      (dto.dateOfBirth !== undefined || dto.address !== undefined) &&
      !hasPermission(membership.permissions, 'students:write:personal')
    ) {
      throw new ForbiddenException(
        'You do not have permission to save personal student details.',
      );
    }
    if (
      (dto.guardianName !== undefined ||
        dto.guardianEmail !== undefined ||
        dto.guardianPhone !== undefined) &&
      !hasPermission(membership.permissions, 'students:write:contact')
    ) {
      throw new ForbiddenException(
        'You do not have permission to save guardian contact details.',
      );
    }

    const requiredFields = await this.getStudentFieldPolicy(schoolId);
    const fieldValues: Record<OptionalStudentFieldKey, string | undefined> = {
      dateOfBirth: dto.dateOfBirth,
      gradeLevel: dto.gradeLevel,
      address: dto.address,
      guardianName: dto.guardianName,
      guardianEmail: dto.guardianEmail,
      guardianPhone: dto.guardianPhone,
    };
    const missingFields = requiredFields.filter(
      (field) => !fieldValues[field]?.trim(),
    );
    if (missingFields.length > 0) {
      throw new BadRequestException(
        `Required student fields are missing: ${missingFields.join(', ')}.`,
      );
    }

    if (dto.dateOfBirth) {
      const dateOfBirth = new Date(`${dto.dateOfBirth}T00:00:00.000Z`);
      if (
        Number.isNaN(dateOfBirth.getTime()) ||
        dateOfBirth.toISOString().slice(0, 10) !== dto.dateOfBirth
      ) {
        throw new BadRequestException('The date of birth is not a valid date.');
      }
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        await assertStudentCapacity(transaction, schoolId);
        const student = await transaction.student.create({
          data: {
            schoolId,
            studentNumber: dto.studentNumber.trim(),
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            gradeLevel: dto.gradeLevel?.trim(),
            dateOfBirth: dto.dateOfBirth
              ? new Date(`${dto.dateOfBirth}T00:00:00.000Z`)
              : undefined,
            address: dto.address?.trim(),
            guardianName: dto.guardianName?.trim(),
            guardianEmail: dto.guardianEmail?.trim().toLowerCase(),
            guardianPhone: dto.guardianPhone?.trim(),
          },
          select: {
            id: true,
            studentNumber: true,
            firstName: true,
            lastName: true,
            gradeLevel: true,
            dateOfBirth: true,
            address: true,
            guardianName: true,
            guardianEmail: true,
            guardianPhone: true,
            status: true,
            createdAt: true,
          },
        });
        await transaction.auditEvent.create({
          data: {
            schoolId,
            actorId: membership.id,
            action: 'student.created',
            entityType: 'Student',
            entityId: student.id,
            metadata: { fieldsSaved: Object.keys(dto).length },
          },
        });

        return student;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A student with this ID already exists in this school.',
        );
      }

      throw error;
    }
  }

  async update(
    schoolId: string,
    membership: MembershipRequestContext,
    studentId: string,
    dto: UpdateStudentDto,
  ) {
    const changedFields = Object.keys(dto);
    if (changedFields.length === 0) {
      throw new BadRequestException('Provide at least one field to update.');
    }
    if (
      (dto.studentNumber !== undefined && !dto.studentNumber.trim()) ||
      (dto.firstName !== undefined && !dto.firstName.trim()) ||
      (dto.lastName !== undefined && !dto.lastName.trim())
    ) {
      throw new BadRequestException(
        'Student ID, first name and last name cannot be blank.',
      );
    }

    const personalFields = ['dateOfBirth', 'address'];
    const contactFields = ['guardianName', 'guardianEmail', 'guardianPhone'];
    if (
      changedFields.some((field) => personalFields.includes(field)) &&
      !hasPermission(membership.permissions, 'students:write:personal')
    ) {
      throw new ForbiddenException(
        'You do not have permission to change personal student details.',
      );
    }
    if (
      changedFields.some((field) => contactFields.includes(field)) &&
      !hasPermission(membership.permissions, 'students:write:contact')
    ) {
      throw new ForbiddenException(
        'You do not have permission to change guardian contact details.',
      );
    }

    const current = await this.prisma.student.findFirst({
      where: { id: studentId, schoolId, status: 'ACTIVE' },
      select: {
        studentNumber: true,
        firstName: true,
        lastName: true,
        dateOfBirth: true,
        gradeLevel: true,
        address: true,
        guardianName: true,
        guardianEmail: true,
        guardianPhone: true,
      },
    });
    if (!current) {
      throw new NotFoundException('The student was not found.');
    }

    const data: Prisma.StudentUpdateInput = {};
    if (dto.studentNumber !== undefined) {
      data.studentNumber = dto.studentNumber.trim();
    }
    if (dto.firstName !== undefined) data.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) data.lastName = dto.lastName.trim();
    if (dto.dateOfBirth !== undefined) {
      if (dto.dateOfBirth === null) {
        data.dateOfBirth = null;
      } else {
        const parsedDate = new Date(`${dto.dateOfBirth}T00:00:00.000Z`);
        if (
          Number.isNaN(parsedDate.getTime()) ||
          parsedDate.toISOString().slice(0, 10) !== dto.dateOfBirth
        ) {
          throw new BadRequestException(
            'The date of birth is not a valid date.',
          );
        }
        data.dateOfBirth = parsedDate;
      }
    }
    if (dto.gradeLevel !== undefined) {
      data.gradeLevel = dto.gradeLevel?.trim() || null;
    }
    if (dto.address !== undefined) data.address = dto.address?.trim() || null;
    if (dto.guardianName !== undefined) {
      data.guardianName = dto.guardianName?.trim() || null;
    }
    if (dto.guardianEmail !== undefined) {
      data.guardianEmail = dto.guardianEmail?.trim().toLowerCase() || null;
    }
    if (dto.guardianPhone !== undefined) {
      data.guardianPhone = dto.guardianPhone?.trim() || null;
    }

    const requiredFields = await this.getStudentFieldPolicy(schoolId);
    const nextValues: Record<OptionalStudentFieldKey, string | null> = {
      dateOfBirth:
        dto.dateOfBirth === undefined
          ? (current.dateOfBirth?.toISOString().slice(0, 10) ?? null)
          : dto.dateOfBirth,
      gradeLevel:
        dto.gradeLevel === undefined
          ? current.gradeLevel
          : dto.gradeLevel?.trim() || null,
      address:
        dto.address === undefined
          ? current.address
          : dto.address?.trim() || null,
      guardianName:
        dto.guardianName === undefined
          ? current.guardianName
          : dto.guardianName?.trim() || null,
      guardianEmail:
        dto.guardianEmail === undefined
          ? current.guardianEmail
          : dto.guardianEmail?.trim() || null,
      guardianPhone:
        dto.guardianPhone === undefined
          ? current.guardianPhone
          : dto.guardianPhone?.trim() || null,
    };
    const missingFields = requiredFields.filter(
      (field) => !nextValues[field]?.trim(),
    );
    if (missingFields.length > 0) {
      throw new BadRequestException(
        `Required student fields cannot be cleared: ${missingFields.join(', ')}.`,
      );
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const student = await transaction.student.update({
          where: { id: studentId },
          data,
          select: {
            id: true,
            studentNumber: true,
            firstName: true,
            lastName: true,
            dateOfBirth: true,
            gradeLevel: true,
            address: true,
            guardianName: true,
            guardianEmail: true,
            guardianPhone: true,
            updatedAt: true,
          },
        });
        await transaction.auditEvent.create({
          data: {
            schoolId,
            actorId: membership.id,
            action: 'student.updated',
            entityType: 'Student',
            entityId: student.id,
            metadata: { changedFields },
          },
        });
        return student;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A student with this ID already exists in this school.',
        );
      }
      throw error;
    }
  }

  async getStudentFieldPolicy(
    schoolId: string,
  ): Promise<OptionalStudentFieldKey[]> {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { studentFieldPolicy: true },
    });
    if (!school || !Array.isArray(school.studentFieldPolicy)) {
      return [];
    }

    const values = school.studentFieldPolicy.filter(
      (value): value is string => typeof value === 'string',
    );
    return optionalStudentFieldKeys.filter((key) => values.includes(key));
  }

  async updateStudentFieldPolicy(
    schoolId: string,
    actorId: string,
    dto: StudentFieldPolicyDto,
  ) {
    const requiredFields = [...new Set(dto.requiredFields)].filter(
      isOptionalStudentFieldKey,
    );
    await this.prisma.$transaction(async (transaction) => {
      await transaction.school.update({
        where: { id: schoolId },
        data: { studentFieldPolicy: requiredFields },
      });
      await transaction.auditEvent.create({
        data: {
          schoolId,
          actorId,
          action: 'student.field_policy.updated',
          entityType: 'School',
          entityId: schoolId,
          metadata: { requiredFields },
        },
      });
    });

    return { requiredFields };
  }

  async getMyPortal(schoolId: string, userId: string) {
    const student = await this.prisma.student.findFirst({
      where: { schoolId, userId, status: 'ACTIVE' },
      select: {
        id: true,
        studentNumber: true,
        firstName: true,
        lastName: true,
        dateOfBirth: true,
        gradeLevel: true,
        address: true,
        guardianName: true,
        guardianEmail: true,
        guardianPhone: true,
        photoStorageKey: true,
        enrollments: {
          where: { schoolId, endedAt: null },
          select: {
            classroom: {
              select: {
                name: true,
                assignments: {
                  where: {
                    schoolId,
                    teacher: { status: 'ACTIVE' },
                  },
                  select: {
                    subject: true,
                    teacher: {
                      select: {
                        jobTitle: true,
                        qualification: true,
                        user: { select: { displayName: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!student) {
      throw new NotFoundException(
        'There is no active student profile linked to this account.',
      );
    }

    const today = schoolDateAsUtcDate(
      getSchoolDate(
        (
          await this.prisma.school.findUniqueOrThrow({
            where: { id: schoolId },
            select: { timezone: true },
          })
        ).timezone,
      ),
    );
    const startDate = new Date(today);
    startDate.setUTCDate(startDate.getUTCDate() - 29);
    const [attendance, grades] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: {
          schoolId,
          studentId: student.id,
          attendanceDate: { gte: startDate, lte: today },
        },
        select: { attendanceDate: true, status: true },
        orderBy: { attendanceDate: 'asc' },
      }),
      this.prisma.gradeRecord.findMany({
        where: { schoolId, studentId: student.id, publishedAt: { not: null } },
        select: {
          subject: true,
          assessmentName: true,
          score: true,
          maximumScore: true,
          publishedAt: true,
        },
        orderBy: { publishedAt: 'desc' },
        take: 30,
      }),
    ]);
    const teacherClasses = student.enrollments.flatMap((enrollment) =>
      enrollment.classroom.assignments.map((assignment) => ({
        classroomName: enrollment.classroom.name,
        subject: assignment.subject,
        name: assignment.teacher.user?.displayName ?? 'School staff',
        jobTitle: assignment.teacher.jobTitle,
        qualification: assignment.teacher.qualification,
      })),
    );
    const uniqueTeachers = [
      ...new Map(
        teacherClasses.map((teacher) => [
          `${teacher.classroomName}:${teacher.name}:${teacher.subject ?? ''}`,
          teacher,
        ]),
      ).values(),
    ];
    const { photoStorageKey, enrollments, ...profile } = student;
    return {
      profile: {
        ...profile,
        photoAvailable: photoStorageKey !== null,
      },
      classes: enrollments.map(({ classroom }) => ({
        name: classroom.name,
      })),
      teachers: uniqueTeachers,
      attendance: attendance.map((record) => ({
        date: record.attendanceDate.toISOString().slice(0, 10),
        status: record.status,
      })),
      grades: grades.map((grade) => ({
        ...grade,
        score: Number(grade.score),
        maximumScore: Number(grade.maximumScore),
      })),
    };
  }

  async exportCsv(
    schoolId: string,
    membership: MembershipRequestContext,
  ): Promise<string> {
    const canReadContacts = hasPermission(
      membership.permissions,
      'students:read:contact',
    );
    const canReadPersonal = hasPermission(
      membership.permissions,
      'students:read:personal',
    );
    const students = await this.prisma.student.findMany({
      where: {
        schoolId,
        status: 'ACTIVE',
        ...(membership.role === 'TEACHER'
          ? {
              enrollments: {
                some: {
                  schoolId,
                  endedAt: null,
                  classroom: {
                    assignments: {
                      some: {
                        schoolId,
                        teacher: { userId: membership.userId },
                      },
                    },
                  },
                },
              },
            }
          : {}),
      },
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
    const columns = [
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

    const csv = [columns, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\r\n');
    await this.prisma.auditEvent.create({
      data: {
        schoolId,
        actorId: membership.id,
        action: 'students.exported',
        entityType: 'Student',
        metadata: {
          rowCount: students.length,
          includesPersonal: canReadPersonal,
          includesContact: canReadContacts,
        },
      },
    });
    return csv;
  }

  async uploadPhoto(
    schoolId: string,
    studentId: string,
    buffer: Buffer,
    actorId: string,
  ) {
    const imageType = detectStudentImageType(buffer);
    if (!imageType) {
      throw new BadRequestException('Upload a valid JPEG, PNG, or WebP image.');
    }
    const student = await this.prisma.student.findFirst({
      where: { id: studentId, schoolId, status: 'ACTIVE' },
      select: { id: true, photoStorageKey: true },
    });
    if (!student) {
      throw new NotFoundException('The student was not found.');
    }

    await mkdir(this.privateFilesDirectory, { recursive: true });
    const storageKey = `${randomUUID()}${imageType.extension}`;
    const filePath = resolve(this.privateFilesDirectory, storageKey);
    await writeFile(filePath, buffer, { flag: 'wx', mode: 0o600 });
    try {
      await this.prisma.$transaction(async (transaction) => {
        await transaction.student.update({
          where: { id: student.id },
          data: { photoStorageKey: storageKey },
        });
        await transaction.auditEvent.create({
          data: {
            schoolId,
            actorId,
            action: 'student.photo.updated',
            entityType: 'Student',
            entityId: student.id,
          },
        });
      });
    } catch (error) {
      try {
        await unlink(filePath);
      } catch (cleanupError) {
        logger.error(
          `Unable to remove a failed student photo upload (${student.id}).`,
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
      }
      throw error;
    }

    if (student.photoStorageKey) {
      if (!studentPhotoKeyPattern.test(student.photoStorageKey)) {
        logger.error(
          `Unable to remove a replaced private student photo with an invalid key (${student.id}).`,
        );
        return { photoAvailable: true, contentType: imageType.contentType };
      }
      const oldPath = resolve(
        this.privateFilesDirectory,
        student.photoStorageKey,
      );
      try {
        await unlink(oldPath);
      } catch (error) {
        logger.error(
          `Unable to remove a replaced private student photo (${student.id}).`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    return { photoAvailable: true, contentType: imageType.contentType };
  }

  async readPhoto(
    schoolId: string,
    membership: MembershipRequestContext,
    studentId?: string,
  ) {
    const student = await this.prisma.student.findFirst({
      where: {
        schoolId,
        status: 'ACTIVE',
        ...(studentId ? { id: studentId } : {}),
        ...(membership.role === 'STUDENT' ? { userId: membership.userId } : {}),
      },
      select: { photoStorageKey: true },
    });
    if (!student?.photoStorageKey) {
      throw new NotFoundException('The student photo was not found.');
    }

    const storageKey = student.photoStorageKey;
    if (!studentPhotoKeyPattern.test(storageKey)) {
      throw new NotFoundException('The student photo was not found.');
    }

    const filePath = resolve(this.privateFilesDirectory, storageKey);
    let buffer: Buffer;
    try {
      buffer = await readFile(filePath);
    } catch (error) {
      if (isNodeErrorWithCode(error, 'ENOENT')) {
        throw new NotFoundException('The student photo was not found.');
      }
      throw error;
    }
    const imageType = detectStudentImageType(buffer);
    if (!imageType) {
      throw new NotFoundException('The student photo was not found.');
    }

    return { buffer, contentType: imageType.contentType };
  }
}
