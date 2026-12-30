-- KMS MySQL 8 schema. Run only against a NEW server/database; never against a legacy database.

CREATE DATABASE `kms` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE `kms`;

CREATE TABLE `schema_migrations` (
  `version` INTEGER NOT NULL,
  `appliedAt` DATETIME NOT NULL,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `write_locks` (
  `lockId` INTEGER NOT NULL,
  PRIMARY KEY (`lockId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `persons` (
  `personId` INTEGER NOT NULL AUTO_INCREMENT,
  `nationalId` VARCHAR(40) NOT NULL UNIQUE,
  `firstName` VARCHAR(80) NOT NULL,
  `secondName` VARCHAR(80) NOT NULL DEFAULT '',
  `thirdName` VARCHAR(80) NOT NULL DEFAULT '',
  `lastName` VARCHAR(80) NOT NULL,
  `phone` VARCHAR(30),
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`personId`),
  CHECK (`status` IN ('Active','Inactive'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `children` (
  `personId` INTEGER NOT NULL,
  `birthDate` DATE NOT NULL,
  `birthplace` VARCHAR(150),
  `address` VARCHAR(500),
  `gender` VARCHAR(16) NOT NULL,
  `educationStage` VARCHAR(50),
  `siblingsCount` INTEGER NOT NULL DEFAULT 0,
  `parentsStatus` VARCHAR(50),
  `childOrder` INTEGER,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`personId`) REFERENCES `persons` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`personId`),
  CHECK (`status` IN ('Active','Inactive')),
  CHECK (`siblingsCount` >= 0),
  CHECK (`childOrder` IS NULL OR `childOrder` > 0),
  CHECK (`gender` IN ('Male','Female'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `teachers` (
  `personId` INTEGER NOT NULL,
  `specialization` VARCHAR(150),
  `qualification` VARCHAR(200) NOT NULL,
  `startDate` DATE,
  `teachingRole` VARCHAR(80),
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`personId`) REFERENCES `persons` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`personId`),
  CHECK (`status` IN ('Active','Inactive'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `guardians` (
  `personId` INTEGER NOT NULL,
  `workPhone` VARCHAR(30),
  `job` VARCHAR(150),
  `workplace` VARCHAR(200),
  `emergencyPhone` VARCHAR(30) NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`personId`) REFERENCES `persons` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`personId`),
  CHECK (`status` IN ('Active','Inactive'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `guardian_children` (
  `guardianId` INTEGER NOT NULL,
  `childId` INTEGER NOT NULL,
  `relationType` VARCHAR(30) NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`guardianId`) REFERENCES `guardians` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`childId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`guardianId`, `childId`),
  CHECK (`status` IN ('Active','Inactive')),
  CHECK (`guardianId` <> `childId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `users` (
  `userId` INTEGER NOT NULL AUTO_INCREMENT,
  `personId` INTEGER NOT NULL UNIQUE,
  `username` VARCHAR(180) NOT NULL UNIQUE,
  `email` VARCHAR(180) NOT NULL UNIQUE,
  `passwordHash` VARCHAR(255) NOT NULL,
  `mustChangePassword` BOOLEAN NOT NULL DEFAULT true,
  `failedAttempts` INTEGER NOT NULL DEFAULT 0,
  `lockedUntil` DATETIME,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`personId`) REFERENCES `persons` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`userId`),
  CHECK (`status` IN ('Active','Inactive')),
  CHECK (`failedAttempts` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_roles` (
  `userId` INTEGER NOT NULL,
  `role` VARCHAR(16) NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`userId`, `role`),
  CHECK (`role` IN ('admin','secretary','teacher','parent')),
  CHECK (`status` IN ('Active','Inactive'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `auth_sessions` (
  `sessionId` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `tokenHash` VARCHAR(64) NOT NULL UNIQUE,
  `activeRole` VARCHAR(16) NOT NULL,
  `expiresAt` DATETIME NOT NULL,
  `revokedAt` DATETIME,
  `createdAt` DATETIME NOT NULL,
  FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`sessionId`),
  FOREIGN KEY (`userId`, `activeRole`) REFERENCES `user_roles` (`userId`, `role`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `health_records` (
  `childId` INTEGER NOT NULL,
  `declaration` VARCHAR(16) NOT NULL,
  `generalNotes` TEXT,
  `careNotes` TEXT,
  `surgeryDetails` TEXT,
  `medicineDetails` TEXT,
  `specialNeeds` TEXT,
  `reviewedAt` DATETIME,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`childId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`childId`),
  CHECK (`declaration` IN ('Provided','None','Unknown'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `allergies` (
  `allergyId` INTEGER NOT NULL AUTO_INCREMENT,
  `childId` INTEGER NOT NULL,
  `allergyName` VARCHAR(150) NOT NULL,
  `details` TEXT,
  `severity` VARCHAR(30),
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`childId`) REFERENCES `health_records` (`childId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`allergyId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `diseases` (
  `diseaseId` INTEGER NOT NULL AUTO_INCREMENT,
  `childId` INTEGER NOT NULL,
  `diseaseName` VARCHAR(150) NOT NULL,
  `details` TEXT,
  `relevantToCare` BOOLEAN NOT NULL DEFAULT false,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`childId`) REFERENCES `health_records` (`childId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`diseaseId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `vaccinations` (
  `vaccinationId` INTEGER NOT NULL AUTO_INCREMENT,
  `childId` INTEGER NOT NULL,
  `vaccineName` VARCHAR(150) NOT NULL,
  `vaccinationDate` DATE,
  `details` TEXT,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`childId`) REFERENCES `health_records` (`childId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`vaccinationId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `academic_years` (
  `academicYearId` INTEGER NOT NULL AUTO_INCREMENT,
  `yearName` VARCHAR(80) NOT NULL UNIQUE,
  `startDate` DATE NOT NULL,
  `endDate` DATE NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`academicYearId`),
  CHECK (`status` IN ('Active','Inactive')),
  CHECK (`endDate` >= `startDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `academic_terms` (
  `academicYearId` INTEGER NOT NULL,
  `semester` VARCHAR(40) NOT NULL,
  `startDate` DATE NOT NULL,
  `endDate` DATE NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`academicYearId`) REFERENCES `academic_years` (`academicYearId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`academicYearId`, `semester`),
  CHECK (`status` IN ('Active','Inactive')),
  CHECK (`endDate` >= `startDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `academic_calendar` (
  `academicYearId` INTEGER NOT NULL,
  `calendarDate` DATE NOT NULL,
  `isSchoolDay` BOOLEAN NOT NULL,
  `reason` VARCHAR(200),
  FOREIGN KEY (`academicYearId`) REFERENCES `academic_years` (`academicYearId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`academicYearId`, `calendarDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `classes` (
  `classId` INTEGER NOT NULL AUTO_INCREMENT,
  `academicYearId` INTEGER NOT NULL,
  `className` VARCHAR(100) NOT NULL,
  `level` VARCHAR(40) NOT NULL,
  `capacity` INTEGER NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`academicYearId`) REFERENCES `academic_years` (`academicYearId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`classId`),
  UNIQUE (`academicYearId`, `className`),
  UNIQUE (`classId`, `academicYearId`),
  CHECK (`status` IN ('Active','Inactive')),
  CHECK (`capacity` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `enrollments` (
  `enrollmentId` INTEGER NOT NULL AUTO_INCREMENT,
  `childId` INTEGER NOT NULL,
  `classId` INTEGER NOT NULL,
  `academicYearId` INTEGER NOT NULL,
  `enrollmentDate` DATE NOT NULL,
  `endedAt` DATE,
  `status` VARCHAR(16) NOT NULL,
  `activeChildId` INTEGER UNIQUE,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`childId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`classId`) REFERENCES `classes` (`classId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`academicYearId`) REFERENCES `academic_years` (`academicYearId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`activeChildId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`enrollmentId`),
  UNIQUE (`enrollmentId`, `childId`),
  FOREIGN KEY (`classId`, `academicYearId`) REFERENCES `classes` (`classId`, `academicYearId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK (`status` IN ('Active','Ended')),
  CHECK ((`status` = 'Active' AND `activeChildId` IS NOT NULL AND `activeChildId` = `childId` AND `endedAt` IS NULL) OR (`status` = 'Ended' AND `activeChildId` IS NULL AND `endedAt` IS NOT NULL)),
  CHECK (`endedAt` IS NULL OR `endedAt` >= `enrollmentDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `homeroom_assignments` (
  `assignmentId` INTEGER NOT NULL AUTO_INCREMENT,
  `teacherId` INTEGER NOT NULL,
  `classId` INTEGER NOT NULL,
  `assignedFrom` DATE NOT NULL,
  `assignedUntil` DATE,
  `activeClassId` INTEGER UNIQUE,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`teacherId`) REFERENCES `teachers` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`classId`) REFERENCES `classes` (`classId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`activeClassId`) REFERENCES `classes` (`classId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`assignmentId`),
  CHECK (`assignedUntil` IS NULL OR `assignedUntil` > `assignedFrom`),
  CHECK ((`assignedUntil` IS NULL AND `activeClassId` IS NOT NULL AND `activeClassId` = `classId`) OR (`assignedUntil` IS NOT NULL AND `activeClassId` IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `subjects` (
  `subjectName` VARCHAR(100) NOT NULL,
  `level` VARCHAR(40) NOT NULL,
  `semester` VARCHAR(40) NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`subjectName`, `level`, `semester`),
  CHECK (`status` IN ('Active','Inactive'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `teacher_subjects` (
  `teacherId` INTEGER NOT NULL,
  `subjectName` VARCHAR(100) NOT NULL,
  `level` VARCHAR(40) NOT NULL,
  `semester` VARCHAR(40) NOT NULL,
  FOREIGN KEY (`teacherId`) REFERENCES `teachers` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`teacherId`, `subjectName`, `level`, `semester`),
  FOREIGN KEY (`subjectName`, `level`, `semester`) REFERENCES `subjects` (`subjectName`, `level`, `semester`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `class_sessions` (
  `sessionId` INTEGER NOT NULL AUTO_INCREMENT,
  `classId` INTEGER NOT NULL,
  `teacherId` INTEGER NOT NULL,
  `subjectName` VARCHAR(100) NOT NULL,
  `subjectLevel` VARCHAR(40) NOT NULL,
  `semester` VARCHAR(40) NOT NULL,
  `academicYearId` INTEGER NOT NULL,
  `weekday` INTEGER NOT NULL,
  `startMinute` INTEGER NOT NULL,
  `endMinute` INTEGER NOT NULL,
  `room` VARCHAR(80),
  `status` VARCHAR(16) NOT NULL DEFAULT 'Active',
  `activeClassId` INTEGER,
  `activeTeacherId` INTEGER,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`classId`) REFERENCES `classes` (`classId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`teacherId`) REFERENCES `teachers` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`academicYearId`) REFERENCES `academic_years` (`academicYearId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`activeClassId`) REFERENCES `classes` (`classId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`activeTeacherId`) REFERENCES `teachers` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`sessionId`),
  UNIQUE (`academicYearId`, `semester`, `weekday`, `startMinute`, `activeClassId`),
  UNIQUE (`academicYearId`, `semester`, `weekday`, `startMinute`, `activeTeacherId`),
  FOREIGN KEY (`subjectName`, `subjectLevel`, `semester`) REFERENCES `subjects` (`subjectName`, `level`, `semester`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`academicYearId`, `semester`) REFERENCES `academic_terms` (`academicYearId`, `semester`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`classId`, `academicYearId`) REFERENCES `classes` (`classId`, `academicYearId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK (`status` IN ('Active','Inactive')),
  CHECK (`weekday` BETWEEN 0 AND 6),
  CHECK (`startMinute` >= 0),
  CHECK (`endMinute` <= 1440),
  CHECK (`endMinute` > `startMinute`),
  CHECK ((`status` = 'Active' AND `activeClassId` IS NOT NULL AND `activeTeacherId` IS NOT NULL AND `activeClassId` = `classId` AND `activeTeacherId` = `teacherId`) OR (`status` = 'Inactive' AND `activeClassId` IS NULL AND `activeTeacherId` IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `child_attendance` (
  `childId` INTEGER NOT NULL,
  `attendanceDate` DATE NOT NULL,
  `enrollmentId` INTEGER NOT NULL,
  `status` VARCHAR(16) NOT NULL,
  `isExcused` BOOLEAN NOT NULL,
  `excuse` TEXT,
  `recordedByUserId` INTEGER NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`childId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`enrollmentId`) REFERENCES `enrollments` (`enrollmentId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`recordedByUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`childId`, `attendanceDate`),
  FOREIGN KEY (`enrollmentId`, `childId`) REFERENCES `enrollments` (`enrollmentId`, `childId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK (`status` IN ('Present','Absent')),
  CHECK ((`status` = 'Present' AND `isExcused` = 0 AND `excuse` IS NULL) OR (`status` = 'Absent' AND (`isExcused` = 0 OR (`excuse` IS NOT NULL AND LENGTH(TRIM(`excuse`)) > 0))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `teacher_attendance` (
  `teacherId` INTEGER NOT NULL,
  `attendanceDate` DATE NOT NULL,
  `status` VARCHAR(16) NOT NULL,
  `isExcused` BOOLEAN NOT NULL,
  `excuse` TEXT,
  `recordedByUserId` INTEGER NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`teacherId`) REFERENCES `teachers` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`recordedByUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`teacherId`, `attendanceDate`),
  CHECK (`status` IN ('Present','Absent')),
  CHECK ((`status` = 'Present' AND `isExcused` = 0 AND `excuse` IS NULL) OR (`status` = 'Absent' AND (`isExcused` = 0 OR (`excuse` IS NOT NULL AND LENGTH(TRIM(`excuse`)) > 0))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `absence_warnings` (
  `warningId` INTEGER NOT NULL AUTO_INCREMENT,
  `childId` INTEGER NOT NULL,
  `streakStartDate` DATE NOT NULL,
  `fourthAbsenceDate` DATE NOT NULL,
  `issuedAt` DATETIME NOT NULL,
  `cancelledAt` DATETIME,
  FOREIGN KEY (`childId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`warningId`),
  UNIQUE (`childId`, `streakStartDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `registration_requests` (
  `requestId` INTEGER NOT NULL AUTO_INCREMENT,
  `data` TEXT NOT NULL,
  `trackingTokenHash` VARCHAR(64) NOT NULL UNIQUE,
  `requestedLevel` VARCHAR(40) NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'Pending',
  `submittedAt` DATETIME NOT NULL,
  `reviewedAt` DATETIME,
  `reviewedByUserId` INTEGER,
  `rejectionReason` TEXT,
  `approvedChildId` INTEGER UNIQUE,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`reviewedByUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`approvedChildId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`requestId`),
  CHECK (`status` IN ('Pending','Approved','Rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `notes` (
  `noteId` INTEGER NOT NULL AUTO_INCREMENT,
  `childId` INTEGER NOT NULL,
  `senderUserId` INTEGER NOT NULL,
  `receiverUserId` INTEGER NOT NULL,
  `noteDate` DATETIME NOT NULL,
  `noteText` TEXT NOT NULL,
  `noteCategory` VARCHAR(50) NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`childId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`senderUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`receiverUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`noteId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `messages` (
  `messageId` INTEGER NOT NULL AUTO_INCREMENT,
  `senderUserId` INTEGER NOT NULL,
  `receiverUserId` INTEGER NOT NULL,
  `childId` INTEGER,
  `replyToMessageId` INTEGER,
  `subject` VARCHAR(150),
  `text` TEXT NOT NULL,
  `messageTime` DATETIME NOT NULL,
  `readAt` DATETIME,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  FOREIGN KEY (`senderUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`receiverUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`childId`) REFERENCES `children` (`personId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`replyToMessageId`) REFERENCES `messages` (`messageId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`messageId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `notifications` (
  `notificationId` INTEGER NOT NULL AUTO_INCREMENT,
  `recipientUserId` INTEGER NOT NULL,
  `type` VARCHAR(50) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `body` TEXT NOT NULL,
  `targetType` VARCHAR(40),
  `targetId` VARCHAR(100),
  `readAt` DATETIME,
  `createdAt` DATETIME NOT NULL,
  `warningId` INTEGER,
  FOREIGN KEY (`recipientUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`warningId`) REFERENCES `absence_warnings` (`warningId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`notificationId`),
  UNIQUE (`warningId`, `recipientUserId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `attachments` (
  `attachmentId` INTEGER NOT NULL AUTO_INCREMENT,
  `storageKey` VARCHAR(180) NOT NULL UNIQUE,
  `originalName` VARCHAR(255) NOT NULL,
  `mimeType` VARCHAR(120) NOT NULL,
  `size` INTEGER NOT NULL,
  `uploadedByUserId` INTEGER NOT NULL,
  `messageId` INTEGER,
  `attendanceChildId` INTEGER,
  `attendanceDate` DATE,
  `createdAt` DATETIME NOT NULL,
  FOREIGN KEY (`uploadedByUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (`messageId`) REFERENCES `messages` (`messageId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`attachmentId`),
  FOREIGN KEY (`attendanceChildId`, `attendanceDate`) REFERENCES `child_attendance` (`childId`, `attendanceDate`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK (`size` > 0),
  CHECK ((`messageId` IS NOT NULL AND `attendanceChildId` IS NULL AND `attendanceDate` IS NULL) OR (`messageId` IS NULL AND `attendanceChildId` IS NOT NULL AND `attendanceDate` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `audit_logs` (
  `auditId` INTEGER NOT NULL AUTO_INCREMENT,
  `actorUserId` INTEGER NOT NULL,
  `activeRole` VARCHAR(16) NOT NULL,
  `action` VARCHAR(80) NOT NULL,
  `entityType` VARCHAR(80) NOT NULL,
  `entityId` VARCHAR(100) NOT NULL,
  `occurredAt` DATETIME NOT NULL,
  `changedFields` TEXT NOT NULL,
  `requestId` VARCHAR(100),
  FOREIGN KEY (`actorUserId`) REFERENCES `users` (`userId`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY (`auditId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `settings` (
  `key` VARCHAR(80) NOT NULL,
  `value` TEXT NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `write_locks` (`lockId`) VALUES (1);

INSERT INTO `schema_migrations` (`version`, `appliedAt`) VALUES (1, CURRENT_TIMESTAMP);
