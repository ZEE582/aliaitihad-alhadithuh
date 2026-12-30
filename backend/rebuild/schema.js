'use strict';

// Single schema source for DDL and Sequelize model attributes. All historical
// relationships use RESTRICT. Composite references are emitted by the migration.
const field = (type, options = {}) => ({ type, ...options });
const id = () => field('integer', { primaryKey: true, autoIncrement: true });
const int = (options) => field('integer', options);
const text = (options) => field('text', options);
const str = (length = 255, options = {}) => field('string', { length, ...options });
const date = (options) => field('date', options);
const time = (options) => field('datetime', options);
const bool = (options) => field('boolean', options);
const ref = (table, key, options = {}) => int({ references: [table, key], ...options });
const status = () => str(16, { defaultValue: 'Active' });
const stamps = () => ({ createdAt: time(), updatedAt: time() });
const table = (fields, options = {}) => ({ fields, ...options });
const activeCheck = (name = 'status') => `\`${name}\` IN ('Active','Inactive')`;

const schema = {
  schema_migrations: table({ version: int({ primaryKey: true }), appliedAt: time() }),
  write_locks: table({ lockId: int({ primaryKey: true }) }),
  persons: table({
    personId: id(), nationalId: str(40, { unique: true }), firstName: str(80),
    secondName: str(80, { defaultValue: '' }), thirdName: str(80, { defaultValue: '' }),
    lastName: str(80), phone: str(30, { nullable: true }), status: status(), ...stamps()
  }, { checks: [activeCheck()] }),
  children: table({
    personId: ref('persons', 'personId', { primaryKey: true }), birthDate: date(),
    birthplace: str(150, { nullable: true }), address: str(500, { nullable: true }),
    gender: str(16), educationStage: str(50, { nullable: true }),
    siblingsCount: int({ defaultValue: 0 }), parentsStatus: str(50, { nullable: true }),
    childOrder: int({ nullable: true }), status: status(), ...stamps()
  }, { checks: [activeCheck(), '`siblingsCount` >= 0', '`childOrder` IS NULL OR `childOrder` > 0',
    "`gender` IN ('Male','Female')"] }),
  teachers: table({
    personId: ref('persons', 'personId', { primaryKey: true }),
    specialization: str(150, { nullable: true }), qualification: str(200),
    startDate: date({ nullable: true }), teachingRole: str(80, { nullable: true }),
    status: status(), ...stamps()
  }, { checks: [activeCheck()] }),
  guardians: table({
    personId: ref('persons', 'personId', { primaryKey: true }),
    workPhone: str(30, { nullable: true }), job: str(150, { nullable: true }),
    workplace: str(200, { nullable: true }), emergencyPhone: str(30),
    status: status(), ...stamps()
  }, { checks: [activeCheck()] }),
  guardian_children: table({
    guardianId: ref('guardians', 'personId', { primaryKey: true }),
    childId: ref('children', 'personId', { primaryKey: true }),
    relationType: str(30), status: status(), ...stamps()
  }, { checks: [activeCheck(), '`guardianId` <> `childId`'] }),
  users: table({
    userId: id(), personId: ref('persons', 'personId', { unique: true }),
    username: str(180, { unique: true }), email: str(180, { unique: true }),
    passwordHash: str(255), mustChangePassword: bool({ defaultValue: true }),
    failedAttempts: int({ defaultValue: 0 }), lockedUntil: time({ nullable: true }),
    status: status(), ...stamps()
  }, { checks: [activeCheck(), '`failedAttempts` >= 0'] }),
  user_roles: table({
    userId: ref('users', 'userId', { primaryKey: true }),
    role: str(16, { primaryKey: true }), status: status()
  }, { checks: ["`role` IN ('admin','secretary','teacher','parent')", activeCheck()] }),
  auth_sessions: table({
    sessionId: id(), userId: ref('users', 'userId'), tokenHash: str(64, { unique: true }),
    activeRole: str(16), expiresAt: time(), revokedAt: time({ nullable: true }), createdAt: time()
  }, { foreignKeys: [{ columns: ['userId', 'activeRole'], table: 'user_roles', target: ['userId', 'role'] }] }),
  health_records: table({
    childId: ref('children', 'personId', { primaryKey: true }),
    declaration: str(16), generalNotes: text({ nullable: true }),
    careNotes: text({ nullable: true }), surgeryDetails: text({ nullable: true }),
    medicineDetails: text({ nullable: true }), specialNeeds: text({ nullable: true }),
    reviewedAt: time({ nullable: true }), ...stamps()
  }, { checks: ["`declaration` IN ('Provided','None','Unknown')"] }),
  allergies: table({
    allergyId: id(), childId: ref('health_records', 'childId'),
    allergyName: str(150), details: text({ nullable: true }), severity: str(30, { nullable: true }), ...stamps()
  }),
  diseases: table({
    diseaseId: id(), childId: ref('health_records', 'childId'),
    diseaseName: str(150), details: text({ nullable: true }),
    relevantToCare: bool({ defaultValue: false }), ...stamps()
  }),
  vaccinations: table({
    vaccinationId: id(), childId: ref('health_records', 'childId'),
    vaccineName: str(150), vaccinationDate: date({ nullable: true }),
    details: text({ nullable: true }), ...stamps()
  }),
  academic_years: table({
    academicYearId: id(), yearName: str(80, { unique: true }),
    startDate: date(), endDate: date(), status: status(), ...stamps()
  }, { checks: [activeCheck(), '`endDate` >= `startDate`'] }),
  academic_terms: table({
    academicYearId: ref('academic_years', 'academicYearId', { primaryKey: true }),
    semester: str(40, { primaryKey: true }), startDate: date(), endDate: date(),
    status: status(), ...stamps()
  }, { checks: [activeCheck(), '`endDate` >= `startDate`'] }),
  academic_calendar: table({
    academicYearId: ref('academic_years', 'academicYearId', { primaryKey: true }),
    calendarDate: date({ primaryKey: true }), isSchoolDay: bool(),
    reason: str(200, { nullable: true })
  }),
  classes: table({
    classId: id(), academicYearId: ref('academic_years', 'academicYearId'),
    className: str(100), level: str(40), capacity: int(), status: status(), ...stamps()
  }, { unique: [['academicYearId', 'className'], ['classId', 'academicYearId']],
    checks: [activeCheck(), '`capacity` > 0'] }),
  enrollments: table({
    enrollmentId: id(), childId: ref('children', 'personId'),
    classId: ref('classes', 'classId'), academicYearId: ref('academic_years', 'academicYearId'),
    enrollmentDate: date(), endedAt: date({ nullable: true }), status: str(16),
    activeChildId: ref('children', 'personId', { nullable: true, unique: true }), ...stamps()
  }, {
    unique: [['enrollmentId', 'childId']],
    foreignKeys: [{ columns: ['classId', 'academicYearId'], table: 'classes', target: ['classId', 'academicYearId'] }],
    checks: ["`status` IN ('Active','Ended')",
      "(`status` = 'Active' AND `activeChildId` IS NOT NULL AND `activeChildId` = `childId` AND `endedAt` IS NULL) OR (`status` = 'Ended' AND `activeChildId` IS NULL AND `endedAt` IS NOT NULL)",
      '`endedAt` IS NULL OR `endedAt` >= `enrollmentDate`']
  }),
  homeroom_assignments: table({
    assignmentId: id(), teacherId: ref('teachers', 'personId'), classId: ref('classes', 'classId'),
    assignedFrom: date(), assignedUntil: date({ nullable: true }),
    activeClassId: ref('classes', 'classId', { nullable: true, unique: true }), ...stamps()
  }, { checks: ['`assignedUntil` IS NULL OR `assignedUntil` > `assignedFrom`',
    '(`assignedUntil` IS NULL AND `activeClassId` IS NOT NULL AND `activeClassId` = `classId`) OR (`assignedUntil` IS NOT NULL AND `activeClassId` IS NULL)'] }),
  subjects: table({
    subjectName: str(100, { primaryKey: true }), level: str(40, { primaryKey: true }),
    semester: str(40, { primaryKey: true }), status: status(), ...stamps()
  }, { checks: [activeCheck()] }),
  teacher_subjects: table({
    teacherId: ref('teachers', 'personId', { primaryKey: true }),
    subjectName: str(100, { primaryKey: true }), level: str(40, { primaryKey: true }),
    semester: str(40, { primaryKey: true })
  }, { foreignKeys: [{ columns: ['subjectName', 'level', 'semester'], table: 'subjects', target: ['subjectName', 'level', 'semester'] }] }),
  class_sessions: table({
    sessionId: id(), classId: ref('classes', 'classId'), teacherId: ref('teachers', 'personId'),
    subjectName: str(100), subjectLevel: str(40), semester: str(40),
    academicYearId: ref('academic_years', 'academicYearId'), weekday: int(),
    startMinute: int(), endMinute: int(), room: str(80, { nullable: true }), status: status(),
    activeClassId: ref('classes', 'classId', { nullable: true }),
    activeTeacherId: ref('teachers', 'personId', { nullable: true }), ...stamps()
  }, {
    foreignKeys: [
      { columns: ['subjectName', 'subjectLevel', 'semester'], table: 'subjects', target: ['subjectName', 'level', 'semester'] },
      { columns: ['academicYearId', 'semester'], table: 'academic_terms', target: ['academicYearId', 'semester'] },
      { columns: ['classId', 'academicYearId'], table: 'classes', target: ['classId', 'academicYearId'] }
    ],
    unique: [
      ['academicYearId', 'semester', 'weekday', 'startMinute', 'activeClassId'],
      ['academicYearId', 'semester', 'weekday', 'startMinute', 'activeTeacherId']
    ],
    checks: [activeCheck(), '`weekday` BETWEEN 0 AND 6', '`startMinute` >= 0',
      '`endMinute` <= 1440', '`endMinute` > `startMinute`',
      "(`status` = 'Active' AND `activeClassId` IS NOT NULL AND `activeTeacherId` IS NOT NULL AND `activeClassId` = `classId` AND `activeTeacherId` = `teacherId`) OR (`status` = 'Inactive' AND `activeClassId` IS NULL AND `activeTeacherId` IS NULL)"]
  }),
  child_attendance: table({
    childId: ref('children', 'personId', { primaryKey: true }),
    attendanceDate: date({ primaryKey: true }), enrollmentId: ref('enrollments', 'enrollmentId'),
    status: str(16), isExcused: bool(), excuse: text({ nullable: true }),
    recordedByUserId: ref('users', 'userId'), ...stamps()
  }, {
    foreignKeys: [{ columns: ['enrollmentId', 'childId'], table: 'enrollments', target: ['enrollmentId', 'childId'] }],
    checks: ["`status` IN ('Present','Absent')",
      "(`status` = 'Present' AND `isExcused` = 0 AND `excuse` IS NULL) OR (`status` = 'Absent' AND (`isExcused` = 0 OR (`excuse` IS NOT NULL AND LENGTH(TRIM(`excuse`)) > 0)))"]
  }),
  teacher_attendance: table({
    teacherId: ref('teachers', 'personId', { primaryKey: true }),
    attendanceDate: date({ primaryKey: true }), status: str(16), isExcused: bool(),
    excuse: text({ nullable: true }), recordedByUserId: ref('users', 'userId'), ...stamps()
  }, { checks: ["`status` IN ('Present','Absent')",
    "(`status` = 'Present' AND `isExcused` = 0 AND `excuse` IS NULL) OR (`status` = 'Absent' AND (`isExcused` = 0 OR (`excuse` IS NOT NULL AND LENGTH(TRIM(`excuse`)) > 0)))"] }),
  absence_warnings: table({
    warningId: id(), childId: ref('children', 'personId'), streakStartDate: date(),
    fourthAbsenceDate: date(), issuedAt: time(), cancelledAt: time({ nullable: true })
  }, { unique: [['childId', 'streakStartDate']] }),
  registration_requests: table({
    requestId: id(), data: text(), trackingTokenHash: str(64, { unique: true }),
    requestedLevel: str(40), status: str(16, { defaultValue: 'Pending' }),
    submittedAt: time(), reviewedAt: time({ nullable: true }),
    reviewedByUserId: ref('users', 'userId', { nullable: true }),
    rejectionReason: text({ nullable: true }),
    approvedChildId: ref('children', 'personId', { nullable: true, unique: true }), ...stamps()
  }, { checks: ["`status` IN ('Pending','Approved','Rejected')"] }),
  notes: table({
    noteId: id(), childId: ref('children', 'personId'),
    senderUserId: ref('users', 'userId'), receiverUserId: ref('users', 'userId'),
    noteDate: time(), noteText: text(), noteCategory: str(50), ...stamps()
  }),
  messages: table({
    messageId: id(), senderUserId: ref('users', 'userId'), receiverUserId: ref('users', 'userId'),
    childId: ref('children', 'personId', { nullable: true }),
    replyToMessageId: ref('messages', 'messageId', { nullable: true }),
    subject: str(150, { nullable: true }), text: text(), messageTime: time(),
    readAt: time({ nullable: true }), ...stamps()
  }),
  notifications: table({
    notificationId: id(), recipientUserId: ref('users', 'userId'),
    type: str(50), title: str(200), body: text(), targetType: str(40, { nullable: true }),
    targetId: str(100, { nullable: true }), readAt: time({ nullable: true }), createdAt: time(),
    warningId: ref('absence_warnings', 'warningId', { nullable: true })
  }, { unique: [['warningId', 'recipientUserId']] }),
  attachments: table({
    attachmentId: id(), storageKey: str(180, { unique: true }), originalName: str(255),
    mimeType: str(120), size: int(), uploadedByUserId: ref('users', 'userId'),
    messageId: ref('messages', 'messageId', { nullable: true }),
    attendanceChildId: int({ nullable: true }), attendanceDate: date({ nullable: true }),
    createdAt: time()
  }, {
    foreignKeys: [{ columns: ['attendanceChildId', 'attendanceDate'], table: 'child_attendance', target: ['childId', 'attendanceDate'] }],
    checks: ['`size` > 0',
      '(`messageId` IS NOT NULL AND `attendanceChildId` IS NULL AND `attendanceDate` IS NULL) OR (`messageId` IS NULL AND `attendanceChildId` IS NOT NULL AND `attendanceDate` IS NOT NULL)']
  }),
  audit_logs: table({
    auditId: id(), actorUserId: ref('users', 'userId'), activeRole: str(16),
    action: str(80), entityType: str(80), entityId: str(100), occurredAt: time(),
    changedFields: text(), requestId: str(100, { nullable: true })
  }),
  settings: table({ key: str(80, { primaryKey: true }), value: text(), ...stamps() })
};

module.exports = schema;
