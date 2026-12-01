-- EDUX V2 incremental migration
-- These tables are additive. Existing EDUX tables are intentionally not recreated or altered.

ALTER TABLE `School` ADD COLUMN `country` VARCHAR(64) NULL;

CREATE TABLE IF NOT EXISTS `ImportJob` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `actorId` VARCHAR(30) NOT NULL,
  `module` ENUM('STUDENTS','TEACHERS','STAFF','GUARDIANS','CLASSROOMS','FEES','LIBRARY','INVENTORY') NOT NULL,
  `fileName` VARCHAR(255) NOT NULL,
  `status` ENUM('PREVIEW','VALIDATING','PROCESSING','COMPLETED','FAILED','CANCELLED') NOT NULL DEFAULT 'PREVIEW',
  `mapping` JSON NULL,
  `summary` JSON NULL,
  `errorReportKey` VARCHAR(255) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `ImportJob_schoolId_status_createdAt_idx`(`schoolId`,`status`,`createdAt`),
  INDEX `ImportJob_schoolId_module_createdAt_idx`(`schoolId`,`module`,`createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `DocumentTemplate` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `code` VARCHAR(64) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `kind` VARCHAR(64) NOT NULL,
  `html` LONGTEXT NOT NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `DocumentTemplate_schoolId_kind_active_idx`(`schoolId`,`kind`,`active`),
  UNIQUE INDEX `DocumentTemplate_schoolId_code_version_key`(`schoolId`,`code`,`version`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `BackupJob` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `kind` VARCHAR(32) NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `storageKey` VARCHAR(255) NULL,
  `checksum` VARCHAR(128) NULL,
  `scheduledAt` DATETIME(3) NULL,
  `completedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `BackupJob_schoolId_status_createdAt_idx`(`schoolId`,`status`,`createdAt`),
  INDEX `BackupJob_schoolId_scheduledAt_idx`(`schoolId`,`scheduledAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Visitor` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `phone` VARCHAR(32) NULL,
  `purpose` VARCHAR(240) NOT NULL,
  `hostName` VARCHAR(160) NULL,
  `photoKey` VARCHAR(255) NULL,
  `entryAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `exitAt` DATETIME(3) NULL,
  `passNumber` VARCHAR(40) NOT NULL,
  UNIQUE INDEX `Visitor_schoolId_passNumber_key`(`schoolId`,`passNumber`),
  INDEX `Visitor_schoolId_entryAt_idx`(`schoolId`,`entryAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AdmissionEnquiry` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `phone` VARCHAR(32) NULL,
  `email` VARCHAR(254) NULL,
  `gradeLevel` VARCHAR(32) NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'NEW',
  `notes` TEXT NULL,
  `followUpAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `AdmissionEnquiry_schoolId_status_followUpAt_idx`(`schoolId`,`status`,`followUpAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SupportTicket` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `ticketCode` VARCHAR(40) NOT NULL,
  `category` VARCHAR(64) NOT NULL,
  `subject` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `priority` ENUM('LOW','NORMAL','HIGH','URGENT') NOT NULL DEFAULT 'NORMAL',
  `status` ENUM('OPEN','ASSIGNED','IN_PROGRESS','RESOLVED','CLOSED') NOT NULL DEFAULT 'OPEN',
  `requesterId` VARCHAR(30) NULL,
  `assigneeId` VARCHAR(30) NULL,
  `resolvedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `SupportTicket_schoolId_ticketCode_key`(`schoolId`,`ticketCode`),
  INDEX `SupportTicket_schoolId_status_priority_createdAt_idx`(`schoolId`,`status`,`priority`,`createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `LostFoundItem` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `itemName` VARCHAR(160) NOT NULL,
  `description` TEXT NOT NULL,
  `location` VARCHAR(160) NOT NULL,
  `foundAt` DATETIME(3) NOT NULL,
  `claimantName` VARCHAR(160) NULL,
  `returnedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `LostFoundItem_schoolId_returnedAt_foundAt_idx`(`schoolId`,`returnedAt`,`foundAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Facility` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `type` VARCHAR(64) NOT NULL,
  `location` VARCHAR(160) NULL,
  `capacity` INTEGER NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `Facility_schoolId_name_key`(`schoolId`,`name`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `FacilityBooking` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `facilityId` VARCHAR(30) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `startsAt` DATETIME(3) NOT NULL,
  `endsAt` DATETIME(3) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'CONFIRMED',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `FacilityBooking_schoolId_startsAt_endsAt_idx`(`schoolId`,`startsAt`,`endsAt`),
  INDEX `FacilityBooking_facilityId_startsAt_endsAt_idx`(`facilityId`,`startsAt`,`endsAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SafetyIncident` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `incidentCode` VARCHAR(40) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `severity` VARCHAR(32) NOT NULL,
  `occurredAt` DATETIME(3) NOT NULL,
  `followUp` TEXT NULL,
  `restricted` BOOLEAN NOT NULL DEFAULT true,
  `resolvedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `SafetyIncident_schoolId_incidentCode_key`(`schoolId`,`incidentCode`),
  INDEX `SafetyIncident_schoolId_occurredAt_severity_idx`(`schoolId`,`occurredAt`,`severity`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Examination` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `academicYear` VARCHAR(16) NOT NULL,
  `examType` VARCHAR(64) NOT NULL,
  `weightPercent` DECIMAL(5,2) NOT NULL,
  `startsAt` DATETIME(3) NULL,
  `endsAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `Examination_schoolId_academicYear_idx`(`schoolId`,`academicYear`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `QuestionCategory` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `subject` VARCHAR(100) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `QuestionCategory_schoolId_subject_name_key`(`schoolId`,`subject`,`name`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Question` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `categoryId` VARCHAR(30) NOT NULL,
  `prompt` TEXT NOT NULL,
  `options` JSON NULL,
  `answer` TEXT NOT NULL,
  `difficulty` VARCHAR(16) NOT NULL DEFAULT 'MEDIUM',
  `points` DECIMAL(7,2) NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `Question_schoolId_categoryId_difficulty_idx`(`schoolId`,`categoryId`,`difficulty`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Automation` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `triggerType` VARCHAR(64) NOT NULL,
  `conditions` JSON NULL,
  `actionType` VARCHAR(64) NOT NULL,
  `target` JSON NULL,
  `status` ENUM('ENABLED','DISABLED') NOT NULL DEFAULT 'DISABLED',
  `retryCount` INTEGER NOT NULL DEFAULT 3,
  `lastRunAt` DATETIME(3) NULL,
  `lastError` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `Automation_schoolId_status_triggerType_idx`(`schoolId`,`status`,`triggerType`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CommunicationTemplate` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `code` VARCHAR(64) NOT NULL,
  `channel` ENUM('EMAIL','SMS','WHATSAPP','PUSH') NOT NULL,
  `subject` VARCHAR(200) NULL,
  `body` TEXT NOT NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `CommunicationTemplate_schoolId_code_channel_key`(`schoolId`,`code`,`channel`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CommunicationMessage` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `channel` ENUM('EMAIL','SMS','WHATSAPP','PUSH') NOT NULL,
  `recipient` VARCHAR(254) NOT NULL,
  `subject` VARCHAR(200) NULL,
  `body` TEXT NOT NULL,
  `status` ENUM('QUEUED','SENT','FAILED','CANCELLED','OPTED_OUT') NOT NULL DEFAULT 'QUEUED',
  `providerName` VARCHAR(64) NULL,
  `providerId` VARCHAR(128) NULL,
  `errorMessage` TEXT NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `sentAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `CommunicationMessage_schoolId_status_createdAt_idx`(`schoolId`,`status`,`createdAt`),
  INDEX `CommunicationMessage_schoolId_channel_createdAt_idx`(`schoolId`,`channel`,`createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `PaymentAllocation` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `paymentId` VARCHAR(30) NOT NULL,
  `invoiceId` VARCHAR(30) NOT NULL,
  `amountPaisa` INTEGER NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `PaymentAllocation_paymentId_invoiceId_key`(`paymentId`,`invoiceId`),
  INDEX `PaymentAllocation_schoolId_invoiceId_idx`(`schoolId`,`invoiceId`),
  INDEX `PaymentAllocation_schoolId_paymentId_idx`(`schoolId`,`paymentId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CashierSession` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `cashierId` VARCHAR(30) NOT NULL,
  `openedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `closingAt` DATETIME(3) NULL,
  `openingBalancePaisa` INTEGER NOT NULL,
  `cashCollectionsPaisa` INTEGER NOT NULL DEFAULT 0,
  `cashRefundsPaisa` INTEGER NOT NULL DEFAULT 0,
  `adjustmentsPaisa` INTEGER NOT NULL DEFAULT 0,
  `expectedClosingPaisa` INTEGER NULL,
  `actualClosingPaisa` INTEGER NULL,
  `differencePaisa` INTEGER NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'OPEN',
  `approvedById` VARCHAR(30) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `CashierSession_schoolId_status_openedAt_idx`(`schoolId`,`status`,`openedAt`),
  INDEX `CashierSession_schoolId_cashierId_openedAt_idx`(`schoolId`,`cashierId`,`openedAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `PaymentReversal` (
  `id` VARCHAR(30) NOT NULL,
  `schoolId` VARCHAR(30) NOT NULL,
  `paymentId` VARCHAR(30) NOT NULL,
  `reversedById` VARCHAR(30) NOT NULL,
  `approvedById` VARCHAR(30) NULL,
  `reason` TEXT NOT NULL,
  `amountPaisa` INTEGER NOT NULL,
  `reversedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `PaymentReversal_schoolId_paymentId_reversedAt_idx`(`schoolId`,`paymentId`,`reversedAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
