import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EmailModule } from '../email/email.module.js';
import { SuperAdminAuthController, SuperAdminController } from './super-admin.controller.js';
import { SuperAdminGuard } from './super-admin.guard.js';
import { SuperAdminService } from './super-admin.service.js';

@Module({
  imports: [AuthModule, EmailModule],
  controllers: [SuperAdminAuthController, SuperAdminController],
  providers: [SuperAdminService, SuperAdminGuard],
  exports: [SuperAdminGuard],
})
export class SuperAdminModule {}
