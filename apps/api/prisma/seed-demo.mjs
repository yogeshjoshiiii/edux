import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../dist/auth/password-hasher.js';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(resolve(scriptDirectory, '..', '.env'));

const password = process.env.DEMO_ADMIN_PASSWORD;
if (!password || password.length < 12 || password.length > 128) {
  throw new Error(
    'Set DEMO_ADMIN_PASSWORD to a password between 12 and 128 characters.',
  );
}

const prisma = new PrismaClient();

try {
  const passwordHash = await hashPassword(password);
  const now = new Date();
  const trialEndsAt = new Date(now);
  trialEndsAt.setDate(trialEndsAt.getDate() + 30);

  const result = await prisma.$transaction(async (transaction) => {
    const school = await transaction.school.upsert({
      where: { slug: 'sunrise-international' },
      create: {
        name: 'Sunrise International School',
        slug: 'sunrise-international',
        country: 'Nepal',
        timezone: 'Asia/Kathmandu',
        currency: 'NPR',
        status: 'ACTIVE',
      },
      update: {
        name: 'Sunrise International School',
        country: 'Nepal',
        timezone: 'Asia/Kathmandu',
        currency: 'NPR',
        status: 'ACTIVE',
      },
      select: { id: true, name: true, slug: true },
    });

    const user = await transaction.user.upsert({
      where: { email: 'admin@sunrise.edu.np' },
      create: {
        email: 'admin@sunrise.edu.np',
        passwordHash,
        displayName: 'Demo Administrator',
        status: 'ACTIVE',
        emailVerifiedAt: now,
      },
      update: {
        passwordHash,
        displayName: 'Demo Administrator',
        status: 'ACTIVE',
        emailVerifiedAt: now,
      },
      select: { id: true, email: true, displayName: true, status: true },
    });

    const membership = await transaction.schoolMembership.upsert({
      where: {
        schoolId_userId: { schoolId: school.id, userId: user.id },
      },
      create: {
        schoolId: school.id,
        userId: user.id,
        role: 'OWNER',
        permissions: null,
        isActive: true,
      },
      update: {
        role: 'OWNER',
        permissions: null,
        isActive: true,
      },
      select: { id: true, role: true, isActive: true },
    });

    const plan = await transaction.subscriptionPlan.upsert({
      where: { code: 'EDUX_DEMO' },
      create: {
        code: 'EDUX_DEMO',
        name: 'EDUX Demo Trial',
        pricePaisa: 0,
        currency: 'NPR',
        billingMonths: 1,
        active: true,
      },
      update: {
        name: 'EDUX Demo Trial',
        pricePaisa: 0,
        currency: 'NPR',
        billingMonths: 1,
        active: true,
      },
      select: { id: true },
    });

    await transaction.subscription.upsert({
      where: { schoolId: school.id },
      create: {
        schoolId: school.id,
        planId: plan.id,
        status: 'TRIALING',
        trialEndsAt,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndsAt,
        cancelAtPeriodEnd: false,
      },
      update: {
        planId: plan.id,
        status: 'TRIALING',
        trialEndsAt,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndsAt,
        graceEndsAt: null,
        cancelAtPeriodEnd: false,
      },
    });

    return { school, user, membership };
  });

  console.log(
    JSON.stringify(
      {
        school: result.school,
        user: result.user,
        membership: result.membership,
        subscription: '30-day demo trial',
      },
      null,
      2,
    ),
  );
} finally {
  await prisma.$disconnect();
}
