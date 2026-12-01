-- AlterTable
ALTER TABLE `School` ADD COLUMN `address` VARCHAR(500) NULL,
    ADD COLUMN `city` VARCHAR(120) NULL,
    ADD COLUMN `contactNumber` VARCHAR(32) NULL,
    ADD COLUMN `officialWebsite` VARCHAR(255) NULL,
    ADD COLUMN `provinceState` VARCHAR(120) NULL,
    ADD COLUMN `schoolEmail` VARCHAR(254) NULL,
    ADD COLUMN `schoolType` VARCHAR(64) NULL;

-- AlterTable
ALTER TABLE `SubscriptionPlan` ADD COLUMN `customDomainEnabled` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `features` JSON NULL,
    ADD COLUMN `integrationEnabled` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `maxStaff` INTEGER NOT NULL DEFAULT 20,
    ADD COLUMN `maxStudents` INTEGER NOT NULL DEFAULT 500,
    ADD COLUMN `maxTeachers` INTEGER NOT NULL DEFAULT 50,
    ADD COLUMN `storageLimitMb` INTEGER NOT NULL DEFAULT 10240;

-- CreateTable
CREATE TABLE `SchoolRegistration` (
    `id` VARCHAR(30) NOT NULL,
    `schoolName` VARCHAR(160) NOT NULL,
    `schoolType` VARCHAR(64) NOT NULL,
    `officialWebsite` VARCHAR(255) NULL,
    `schoolEmail` VARCHAR(254) NOT NULL,
    `contactNumber` VARCHAR(32) NOT NULL,
    `address` VARCHAR(500) NOT NULL,
    `country` VARCHAR(64) NOT NULL,
    `provinceState` VARCHAR(120) NOT NULL,
    `city` VARCHAR(120) NOT NULL,
    `administratorName` VARCHAR(160) NOT NULL,
    `administratorEmail` VARCHAR(254) NOT NULL,
    `administratorPhone` VARCHAR(32) NOT NULL,
    `requestedPlanCode` VARCHAR(32) NOT NULL,
    `additionalInformation` TEXT NULL,
    `deduplicationKey` VARCHAR(64) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `emailVerificationTokenHash` VARCHAR(64) NULL,
    `emailVerificationExpiresAt` DATETIME(3) NULL,
    `emailVerifiedAt` DATETIME(3) NULL,
    `processedAt` DATETIME(3) NULL,
    `processedById` VARCHAR(30) NULL,
    `rejectionReason` VARCHAR(500) NULL,
    `schoolId` VARCHAR(30) NULL,
    `administratorUserId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SchoolRegistration_deduplicationKey_key`(`deduplicationKey`),
    UNIQUE INDEX `SchoolRegistration_emailVerificationTokenHash_key`(`emailVerificationTokenHash`),
    UNIQUE INDEX `SchoolRegistration_schoolId_key`(`schoolId`),
    INDEX `SchoolRegistration_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `SchoolRegistration_administratorEmail_status_idx`(`administratorEmail`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SchoolIntegration` (
    `id` VARCHAR(30) NOT NULL,
    `schoolId` VARCHAR(30) NOT NULL,
    `publicIdentifier` VARCHAR(64) NOT NULL,
    `widgetEnabled` BOOLEAN NOT NULL DEFAULT true,
    `theme` JSON NULL,
    `lastConnectedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SchoolIntegration_schoolId_key`(`schoolId`),
    UNIQUE INDEX `SchoolIntegration_publicIdentifier_key`(`publicIdentifier`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SchoolDomain` (
    `id` VARCHAR(30) NOT NULL,
    `schoolId` VARCHAR(30) NOT NULL,
    `domain` VARCHAR(253) NOT NULL,
    `verificationValue` VARCHAR(100) NOT NULL,
    `status` ENUM('PENDING_VERIFICATION', 'PENDING_APPROVAL', 'ACTIVE', 'REVOKED') NOT NULL DEFAULT 'PENDING_VERIFICATION',
    `verifiedAt` DATETIME(3) NULL,
    `approvedAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SchoolDomain_domain_key`(`domain`),
    INDEX `SchoolDomain_schoolId_status_idx`(`schoolId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SchoolOwnerInvitation` (
    `id` VARCHAR(30) NOT NULL,
    `schoolId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `acceptedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `SchoolOwnerInvitation_tokenHash_key`(`tokenHash`),
    INDEX `SchoolOwnerInvitation_schoolId_userId_acceptedAt_idx`(`schoolId`, `userId`, `acceptedAt`),
    INDEX `SchoolOwnerInvitation_expiresAt_acceptedAt_idx`(`expiresAt`, `acceptedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `SchoolRegistration` ADD CONSTRAINT `SchoolRegistration_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SchoolIntegration` ADD CONSTRAINT `SchoolIntegration_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SchoolDomain` ADD CONSTRAINT `SchoolDomain_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SchoolOwnerInvitation` ADD CONSTRAINT `SchoolOwnerInvitation_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SchoolOwnerInvitation` ADD CONSTRAINT `SchoolOwnerInvitation_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
