import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ClassroomsModule } from './classrooms/classrooms.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SchoolsModule } from './schools/schools.module.js';
import { StudentsModule } from './students/students.module.js';
import { UpgradeModule } from './upgrade/upgrade.module.js';
import { SuperAdminModule } from './super-admin/super-admin.module.js';
import { SchoolRegistrationModule } from './school-registration/school-registration.module.js';

if (
  process.env.NODE_ENV !== 'production' &&
  (process.env.JWT_SECRET?.length ?? 0) < 32
) {
  delete process.env.JWT_SECRET;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    ClassroomsModule,
    SchoolsModule,
    StudentsModule,
    AttendanceModule,
    UpgradeModule,
    SuperAdminModule,
    SchoolRegistrationModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
