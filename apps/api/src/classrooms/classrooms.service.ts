import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { MembershipRequestContext } from '../auth/auth.types.js';
import { getSchoolDate, schoolDateAsUtcDate } from '../common/school-date.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AssignTeacherDto } from './assign-teacher.dto.js';
import { CreateClassroomDto } from './create-classroom.dto.js';

@Injectable()
export class ClassroomsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(schoolId: string, membership: MembershipRequestContext) {
    return this.prisma.classroom.findMany({
      where: {
        schoolId,
        ...(membership.role === 'TEACHER'
          ? {
              assignments: {
                some: {
                  schoolId,
                  teacher: { userId: membership.userId, status: 'ACTIVE' },
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        gradeLevel: true,
        academicYear: true,
        _count: {
          select: {
            enrollments: { where: { endedAt: null } },
          },
        },
      },
      orderBy: [
        { academicYear: 'desc' },
        { gradeLevel: 'asc' },
        { name: 'asc' },
      ],
    });
  }

  async create(schoolId: string, dto: CreateClassroomDto) {
    try {
      return await this.prisma.classroom.create({
        data: {
          schoolId,
          name: dto.name.trim(),
          gradeLevel: dto.gradeLevel.trim(),
          academicYear: dto.academicYear,
        },
        select: {
          id: true,
          name: true,
          gradeLevel: true,
          academicYear: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A class with this name already exists for the academic year.',
        );
      }

      throw error;
    }
  }

  async roster(
    schoolId: string,
    membership: MembershipRequestContext,
    classroomId: string,
  ) {
    const [school, classroom] = await Promise.all([
      this.prisma.school.findUnique({
        where: { id: schoolId },
        select: { timezone: true },
      }),
      this.prisma.classroom.findFirst({
        where: { id: classroomId, schoolId },
        select: {
          id: true,
          name: true,
          gradeLevel: true,
          academicYear: true,
        },
      }),
    ]);

    if (!school || !classroom) {
      throw new NotFoundException('The class was not found.');
    }

    if (membership.role === 'TEACHER') {
      const assignment = await this.prisma.teacherAssignment.findFirst({
        where: {
          schoolId,
          classroomId,
          teacher: { userId: membership.userId, status: 'ACTIVE' },
        },
        select: { id: true },
      });

      if (!assignment) {
        throw new ForbiddenException(
          'You can only view the roster of your assigned classes.',
        );
      }
    }

    const schoolDate = getSchoolDate(school.timezone);
    const attendanceDate = schoolDateAsUtcDate(schoolDate);
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: {
        schoolId,
        classroomId,
        endedAt: null,
        student: { status: 'ACTIVE' },
      },
      select: {
        student: {
          select: {
            id: true,
            studentNumber: true,
            firstName: true,
            lastName: true,
            gradeLevel: true,
          },
        },
      },
      orderBy: [
        { student: { lastName: 'asc' } },
        { student: { firstName: 'asc' } },
      ],
    });
    const records = await this.prisma.attendanceRecord.findMany({
      where: {
        schoolId,
        classroomId,
        attendanceDate,
      },
      select: { studentId: true, status: true },
    });
    const attendanceByStudent = new Map(
      records.map((record) => [record.studentId, record.status]),
    );

    return {
      classroom,
      attendanceDate: schoolDate,
      roster: enrollments.map(({ student }) => ({
        ...student,
        attendanceStatus: attendanceByStudent.get(student.id) ?? null,
      })),
    };
  }

  async enrollStudent(
    schoolId: string,
    classroomId: string,
    studentId: string,
  ) {
    const [classroom, student] = await Promise.all([
      this.prisma.classroom.findFirst({
        where: { id: classroomId, schoolId },
        select: { id: true },
      }),
      this.prisma.student.findFirst({
        where: { id: studentId, schoolId, status: 'ACTIVE' },
        select: { id: true },
      }),
    ]);

    if (!classroom || !student) {
      throw new NotFoundException('The student or class was not found.');
    }

    const existing = await this.prisma.studentEnrollment.findUnique({
      where: {
        schoolId_studentId_classroomId: {
          schoolId,
          studentId: student.id,
          classroomId: classroom.id,
        },
      },
      select: { id: true, endedAt: true },
    });

    if (existing?.endedAt === null) {
      throw new ConflictException(
        'The student is already enrolled in this class.',
      );
    }

    if (existing) {
      return this.prisma.studentEnrollment.update({
        where: { id: existing.id },
        data: { startedAt: new Date(), endedAt: null },
        select: {
          id: true,
          classroomId: true,
          studentId: true,
          startedAt: true,
        },
      });
    }

    try {
      return await this.prisma.studentEnrollment.create({
        data: { schoolId, classroomId, studentId },
        select: {
          id: true,
          classroomId: true,
          studentId: true,
          startedAt: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'The student is already enrolled in this class.',
        );
      }

      throw error;
    }
  }

  async assignTeacher(
    schoolId: string,
    classroomId: string,
    dto: AssignTeacherDto,
  ) {
    const [classroom, teacher] = await Promise.all([
      this.prisma.classroom.findFirst({
        where: { id: classroomId, schoolId },
        select: { id: true },
      }),
      this.prisma.teacher.findFirst({
        where: {
          id: dto.teacherId,
          schoolId,
          status: 'ACTIVE',
        },
        select: { id: true },
      }),
    ]);

    if (!classroom || !teacher) {
      throw new NotFoundException('The teacher or class was not found.');
    }

    try {
      return await this.prisma.teacherAssignment.create({
        data: {
          schoolId,
          classroomId,
          teacherId: teacher.id,
          subject: dto.subject?.trim(),
        },
        select: { id: true, teacherId: true, classroomId: true, subject: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This teacher is already assigned to the class.',
        );
      }

      throw error;
    }
  }
}
