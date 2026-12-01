import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EmailModule } from '../email/email.module.js';
import { SuperAdminModule } from '../super-admin/super-admin.module.js';
import {
  PublicSchoolIntegrationController,
  PublicSchoolRegistrationController,
  SchoolIntegrationController,
  SchoolOwnerInvitationController,
  SuperAdminSchoolDomainController,
  SuperAdminSchoolRegistrationController,
} from './school-registration.controller.js';
import { SchoolIntegrationService } from './school-integration.service.js';
import { SchoolRegistrationService } from './school-registration.service.js';

@Module({
  imports: [AuthModule, EmailModule, SuperAdminModule],
  controllers: [
    PublicSchoolRegistrationController,
    SchoolOwnerInvitationController,
    SuperAdminSchoolRegistrationController,
    SchoolIntegrationController,
    PublicSchoolIntegrationController,
    SuperAdminSchoolDomainController,
  ],
  providers: [
    SchoolRegistrationService,
    SchoolIntegrationService,
  ],
})
export class SchoolRegistrationModule {}
