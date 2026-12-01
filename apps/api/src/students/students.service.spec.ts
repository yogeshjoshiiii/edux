import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { MembershipRequestContext } from '../auth/auth.types.js';
import { StudentsService } from './students.service.js';

describe('StudentsService', () => {
  it('scopes teacher lists to assigned classes and redacts protected fields', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'student-1',
        studentNumber: '2026-001',
        firstName: 'Asha',
        lastName: 'Rai',
        gradeLevel: 'Grade 8',
        status: 'ACTIVE',
        photoStorageKey: 'photo-key',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);
    const prisma = {
      student: { findMany },
    } as unknown as PrismaService;
    const service = new StudentsService(prisma, new ConfigService());
    const membership: MembershipRequestContext = {
      id: 'membership-1',
      userId: 'teacher-1',
      role: 'TEACHER',
      permissions: ['students:read'],
    };

    const result = await service.list('school-1', membership, undefined, '500');

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          schoolId: 'school-1',
          status: 'ACTIVE',
          enrollments: {
            some: {
              schoolId: 'school-1',
              endedAt: null,
              classroom: {
                assignments: {
                  some: {
                    schoolId: 'school-1',
                    teacher: { userId: 'teacher-1' },
                  },
                },
              },
            },
          },
        },
        take: 100,
      }),
    );
    const selectedFields = findMany.mock.calls[0]?.[0]?.select;
    expect(selectedFields).not.toHaveProperty('dateOfBirth');
    expect(selectedFields).not.toHaveProperty('address');
    expect(selectedFields).not.toHaveProperty('guardianEmail');
    expect(result[0]).not.toHaveProperty('photoStorageKey');
    expect(result[0]).not.toHaveProperty('guardianEmail');
    expect(result[0]?.photoAvailable).toBe(false);
  });

  it('rejects student creation when a school-required field is missing', async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValue({ studentFieldPolicy: ['dateOfBirth'] });
    const transaction = vi.fn();
    const prisma = {
      school: { findUnique },
      $transaction: transaction,
    } as unknown as PrismaService;
    const service = new StudentsService(prisma, new ConfigService());
    const membership: MembershipRequestContext = {
      id: 'membership-1',
      userId: 'admin-1',
      role: 'ADMIN',
      permissions: ['students:write:personal'],
    };

    await expect(
      service.create('school-1', membership, {
        studentNumber: '2026-002',
        firstName: 'Mina',
        lastName: 'Rai',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });
});
