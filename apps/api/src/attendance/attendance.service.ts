import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { MembershipRequestContext } from '../auth/auth.types.js';
import { getSchoolDate, schoolDateAsUtcDate } from '../common/school-date.js';
import { MarkAttendanceDto } from './mark-attendance.dto.js';

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  async listToday(
    schoolId: string,
    membership: MembershipRequestContext,
    classroomId?: string,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { timezone: true },
    });
    if (!school) {
      throw new NotFoundException('The school was not found.');
    }

    const today = schoolDateAsUtcDate(getSchoolDate(school.timezone));

    if (membership.role === 'TEACHER') {
      const teacher = await this.prisma.teacher.findFirst({
        where: {
          schoolId,
          userId: membership.userId,
          status: 'ACTIVE',
          assignments: {
            some: {
              schoolId,
              ...(classroomId ? { classroomId } : {}),
            },
          },
        },
        select: {
          assignments: {
            select: { classroomId: true },
          },
        },
      });

      if (!teacher) {
        return [];
      }

      const assignedClassroomIds = teacher.assignments.map(
        (assignment) => assignment.classroomId,
      );

      return this.prisma.attendanceRecord.findMany({
        where: {
          schoolId,
          attendanceDate: today,
          classroomId: { in: assignedClassroomIds },
        },
        select: {
          id: true,
          studentId: true,
          classroomId: true,
          attendanceDate: true,
          status: true,
          student: {
            select: {
              studentNumber: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: [{ classroomId: 'asc' }, { student: { lastName: 'asc' } }],
      });
    }

    return this.prisma.attendanceRecord.findMany({
      where: {
        schoolId,
        attendanceDate: today,
        ...(classroomId ? { classroomId } : {}),
      },
      select: {
        id: true,
        studentId: true,
        classroomId: true,
        attendanceDate: true,
        status: true,
        student: {
          select: {
            studentNumber: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [{ classroomId: 'asc' }, { student: { lastName: 'asc' } }],
    });
  }

  async mark(
    schoolId: string,
    membership: MembershipRequestContext,
    dto: MarkAttendanceDto,
  ) {
    const attendanceDate = new Date(`${dto.attendanceDate}T00:00:00.000Z`);
    if (
      Number.isNaN(attendanceDate.getTime()) ||
      attendanceDate.toISOString().slice(0, 10) !== dto.attendanceDate
    ) {
      throw new BadRequestException('The attendance date is invalid.');
    }

    const [student, classroom] = await Promise.all([
      this.prisma.student.findFirst({
        where: { id: dto.studentId, schoolId, status: 'ACTIVE' },
        select: { id: true },
      }),
      this.prisma.classroom.findFirst({
        where: { id: dto.classroomId, schoolId },
        select: { id: true },
      }),
    ]);

    if (!student || !classroom) {
      throw new NotFoundException('The student or class was not found.');
    }

    const enrollment = await this.prisma.studentEnrollment.findFirst({
      where: {
        schoolId,
        studentId: student.id,
        classroomId: classroom.id,
        endedAt: null,
      },
      select: { id: true },
    });

    if (!enrollment) {
      throw new BadRequestException(
        'The student is not currently enrolled in this class.',
      );
    }

    if (membership.role === 'TEACHER') {
      const teacher = await this.prisma.teacher.findFirst({
        where: {
          schoolId,
          userId: membership.userId,
          status: 'ACTIVE',
          assignments: { some: { classroomId: classroom.id, schoolId } },
        },
        select: { id: true },
      });

      if (!teacher) {
        throw new ForbiddenException(
          'Teachers can only take attendance for their assigned classes.',
        );
      }
    }

    try {
      return await this.prisma.attendanceRecord.upsert({
        where: {
          schoolId_studentId_classroomId_attendanceDate: {
            schoolId,
            studentId: student.id,
            classroomId: classroom.id,
            attendanceDate,
          },
        },
        create: {
          schoolId,
          studentId: student.id,
          classroomId: classroom.id,
          recordedById: membership.id,
          attendanceDate,
          status: dto.status,
        },
        update: {
          recordedById: membership.id,
          status: dto.status,
        },
        select: {
          id: true,
          studentId: true,
          classroomId: true,
          attendanceDate: true,
          status: true,
          updatedAt: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new BadRequestException(
          'The attendance record references invalid school data.',
        );
      }

      throw error;
    }
  }
}
