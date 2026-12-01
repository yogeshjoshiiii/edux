ALTER TABLE `User`
  ADD COLUMN `globalRole` ENUM('SUPER_ADMIN') NULL,
  ADD COLUMN `mustChangePassword` BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX `User_globalRole_status_idx` ON `User`(`globalRole`, `status`);

CREATE TABLE `SuperAdminSession` (
  `id` VARCHAR(30) NOT NULL,
  `userId` VARCHAR(30) NOT NULL,
  `tokenHash` VARCHAR(64) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `revokedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `SuperAdminSession_tokenHash_key`(`tokenHash`),
  INDEX `SuperAdminSession_userId_expiresAt_revokedAt_idx`(`userId`, `expiresAt`, `revokedAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `SuperAdminSession_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `User`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `GlobalAuditLog` (
  `id` VARCHAR(30) NOT NULL,
  `actorId` VARCHAR(30) NULL,
  `action` VARCHAR(80) NOT NULL,
  `entityType` VARCHAR(80) NOT NULL,
  `entityId` VARCHAR(30) NULL,
  `metadata` JSON NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `GlobalAuditLog_createdAt_idx`(`createdAt`),
  INDEX `GlobalAuditLog_actorId_createdAt_idx`(`actorId`, `createdAt`),
  INDEX `GlobalAuditLog_entityType_entityId_createdAt_idx`(`entityType`, `entityId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `GlobalAuditLog_actorId_fkey`
    FOREIGN KEY (`actorId`) REFERENCES `User`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PlatformSetting` (
  `id` VARCHAR(30) NOT NULL,
  `key` VARCHAR(80) NOT NULL,
  `value` LONGTEXT NOT NULL,
  `updatedById` VARCHAR(30) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `PlatformSetting_key_key`(`key`),
  INDEX `PlatformSetting_updatedById_idx`(`updatedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `PlatformSetting_updatedById_fkey`
    FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
