import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { UpgradeController } from './upgrade.controller.js';
import { UpgradeService } from './upgrade.service.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [UpgradeController],
  providers: [UpgradeService],
  exports: [UpgradeService],
})
export class UpgradeModule {}
