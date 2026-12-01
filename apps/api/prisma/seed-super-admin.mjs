import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../dist/auth/password-hasher.js';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(scriptDirectory, '..', '.env');
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const email = 'yogeshjoshii093@gmail.com';
const password = process.env.SUPER_ADMIN_INITIAL_PASSWORD;
if (!password || password.length < 12 || password.length > 128) {
  throw new Error(
    'Set SUPER_ADMIN_INITIAL_PASSWORD to a password between 12 and 128 characters.',
  );
}

const prisma = new PrismaClient();
try {
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      passwordHash,
      displayName: 'Yogesh',
      status: 'ACTIVE',
      globalRole: 'SUPER_ADMIN',
      mustChangePassword: true,
      emailVerifiedAt: new Date(),
    },
    update: {},
    select: {
      id: true,
      email: true,
      displayName: true,
      status: true,
      globalRole: true,
      mustChangePassword: true,
    },
  });

  if (
    user.globalRole !== 'SUPER_ADMIN' ||
    user.status !== 'ACTIVE'
  ) {
    throw new Error(
      'The email already belongs to an incompatible account. No account data was changed; review it manually.',
    );
  }

  console.log(
    JSON.stringify(
      {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        status: user.status,
        globalRole: user.globalRole,
        mustChangePassword: user.mustChangePassword,
      },
      null,
      2,
    ),
  );
} finally {
  await prisma.$disconnect();
}
