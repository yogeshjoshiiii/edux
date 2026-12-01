import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class SchoolsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(schoolId: string) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

    const [
      students,
      teachers,
      classrooms,
      attendanceToday,
      overdueInvoices,
      activeLoans,
    ] = await Promise.all([
      this.prisma.student.count({
        where: { schoolId, status: 'ACTIVE' },
      }),
      this.prisma.teacher.count({
        where: { schoolId, status: 'ACTIVE' },
      }),
      this.prisma.classroom.count({ where: { schoolId } }),
      this.prisma.attendanceRecord.count({
        where: {
          schoolId,
          attendanceDate: { gte: today, lt: tomorrow },
        },
      }),
      this.prisma.invoice.count({
        where: { schoolId, status: 'OVERDUE' },
      }),
      this.prisma.libraryLoan.count({
        where: { schoolId, returnedAt: null },
      }),
    ]);

    return {
      students,
      teachers,
      classrooms,
      attendanceToday,
      overdueInvoices,
      activeLibraryLoans: activeLoans,
    };
  }

  async getSubscription(schoolId: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { schoolId },
      include: { plan: true },
    });

    if (!subscription) {
      return { status: 'NOT_SUBSCRIBED' as const };
    }

    return {
      id: subscription.id,
      status: subscription.status,
      trialEndsAt: subscription.trialEndsAt,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      graceEndsAt: subscription.graceEndsAt,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      plan: {
        code: subscription.plan.code,
        name: subscription.plan.name,
        pricePaisa: subscription.plan.pricePaisa,
        currency: subscription.plan.currency,
        billingMonths: subscription.plan.billingMonths,
      },
    };
  }
}
