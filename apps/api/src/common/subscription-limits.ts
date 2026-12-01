import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export async function assertStudentCapacity(
  transaction: Prisma.TransactionClient,
  schoolId: string,
): Promise<void> {
  await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM School WHERE id = ${schoolId} FOR UPDATE
  `;
  const [subscription, studentCount] = await Promise.all([
    transaction.subscription.findUnique({
      where: { schoolId },
      select: { plan: { select: { maxStudents: true } } },
    }),
    transaction.student.count({
      where: { schoolId, status: 'ACTIVE' },
    }),
  ]);
  if (!subscription) {
    throw new ForbiddenException({
      code: 'SUBSCRIPTION_REQUIRED',
      message: 'An active school subscription is required.',
    });
  }
  if (studentCount >= subscription.plan.maxStudents) {
    throw new ForbiddenException({
      code: 'PLAN_LIMIT_REACHED',
      limit: 'students',
      maximum: subscription.plan.maxStudents,
      message:
        'The school has reached the maximum student count for its subscription package.',
    });
  }
}
