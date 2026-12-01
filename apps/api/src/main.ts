import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { PrismaService } from './prisma/prisma.service.js';
import { isSubscriptionActive } from './common/subscription-status.js';
import { domainToASCII } from 'node:url';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const prisma = app.get(PrismaService);

  app.setGlobalPrefix('api/v1');
  app.use(helmet());
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      const allowedOrigins = (process.env.CORS_ORIGINS ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);

      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      let url: URL;
      try {
        url = new URL(origin);
      } catch {
        callback(new Error('Origin is not allowed by CORS'), false);
        return;
      }
      if (url.protocol !== 'https:' || url.port) {
        callback(new Error('Origin is not allowed by CORS'), false);
        return;
      }

      const domain = domainToASCII(url.hostname.toLowerCase());
      void prisma.schoolDomain
        .findFirst({
          where: {
            domain,
            status: 'ACTIVE',
            school: { status: 'ACTIVE' },
          },
          select: {
            school: {
              select: {
                subscription: {
                  select: {
                    status: true,
                    trialEndsAt: true,
                    currentPeriodEnd: true,
                    graceEndsAt: true,
                    cancelAtPeriodEnd: true,
                    plan: {
                      select: {
                        integrationEnabled: true,
                        customDomainEnabled: true,
                      },
                    },
                  },
                },
              },
            },
          },
        })
        .then((verifiedDomain) => {
          const subscription = verifiedDomain?.school.subscription;
          callback(
            null,
            Boolean(
              subscription &&
                (subscription.plan.integrationEnabled ||
                  subscription.plan.customDomainEnabled) &&
                isSubscriptionActive(subscription),
            ),
          );
        })
        .catch((error: unknown) =>
          callback(
            error instanceof Error
              ? error
              : new Error('Unable to verify the request origin.'),
            false,
          ),
        );
    },
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

await bootstrap();
