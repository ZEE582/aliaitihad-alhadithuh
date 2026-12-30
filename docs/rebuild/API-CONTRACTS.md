# عقود واجهة برمجة التطبيقات (KMS Rebuild API Contracts)

هذا المستند يغلق **`ISSUE-041`** ويوثق جميع المسارات الفعلية المنفذة في [`backend/rebuild/app.js`](../../backend/rebuild/app.js) و[`backend/rebuild/attachments.js`](../../backend/rebuild/attachments.js).

## قواعد عامة

- **عنوان التشغيل الافتراضي:** `http://localhost:26043/api`
- **قاعدة التشغيل:** Oracle MySQL Server 8 (`kms`) فقط. SQLite محصور بالاختبارات المعزولة.
- **المصادقة:** `Authorization: Bearer <opaque-token>` (جلسات مخزنة مجزأة بـSHA-256 في `auth_sessions`). لا يُستخدم JWT.
- **بوابة كلمة المرور المؤقتة:** عند `mustChangePassword=true` تُرفض جميع المسارات المحمية بـ`403` ورمز `PASSWORD_CHANGE_REQUIRED` باستثناء `GET /auth/me` و`POST /auth/password` و`POST /auth/logout`.
- **تنسيق الأخطاء الموحد:** `{ "code": "<error_code>", "message": "<human_message>" }`.
- **أكواد الحالة الشائعة:** `400` (تحقق/حقول غير مسموحة `forbidden_fields`)، `401` (جلسة غير صالحة/منتهية/ملغاة)، `403` (منع صلاحيات أو نطاق صف/طفل)، `404` (سجل غير موجود)، `409` (تعارض سعة/جدول/قيد/طلب سبق مراجعته)، `413` (حجم مرفق أكبر من الحد)، `423` (قفل 15 دقيقة بعد 10 محاولات دخول فاشلة).
- **مراقبة الحقول (Mass Assignment):** تستخدم المسارات الحساسة `allowedFields()` وترفض أي حقل غير مدرج صراحةً بـ`400 forbidden_fields`.

## 1. الصحة والمصادقة والجلسات

| الطريقة | المسار | الصلاحية | المدخلات الأساسية | المخرجات |
|---|---|---|---|---|
| `GET` | `/api/health` | عام | — | `{ status:"OK", schemaVersion:1, application:"kms-rebuild" }` |
| `POST` | `/auth/login` | عام (محدد معدلًا) | `{ username, password }` | `{ token, user }` (أو `401`/`423`) |
| `GET` | `/auth/me` | موثق | — | `{ user }` (يشمل `activeRole`, `roles`, `mustChangePassword`) |
| `POST` | `/auth/password` | موثق | `{ currentPassword, newPassword }` | `{ ...user }` (يلغي بقية جلسات الحساب) |
| `POST` | `/auth/role` | موثق (بعد تغيير كلمة المرور) | `{ role }` | `{ ...user }` بعد التحقق من `user_roles` وفعالية الملف الوظيفي |
| `POST` | `/auth/logout` | موثق | — | `{ success: true }` (يلغي الجلسة في قاعدة البيانات) |

## 2. طلبات التسجيل العامة وإدارة التسجيل

| الطريقة | المسار | الصلاحية | المدخلات الأساسية | المخرجات / القواعد |
|---|---|---|---|---|
| `POST` | `/registration-requests` | عام (5/ساعة) | `{ requestedLevel, child, guardian, additionalChildren? }` | `{ requestId, status:"Pending", trackingToken }`. يتحقق من العمر (44–60 شهرًا) والإقرار الصحي وعدم تكرار الهوية |
| `POST` | `/registration-requests/:id/track` | عام (برمز خاص) | `{ trackingToken }` | `{ requestId, status, reviewedAt, rejectionReason }` |
| `GET` | `/registration-requests` | المدير/السكرتير | — | قائمة الطلبات دون `trackingTokenHash` |
| `PUT` | `/registration-requests/:id` | المدير/السكرتير | `{ status:"Approved"|"Rejected", identityVerified?, rejectionReason?, classId?, enrollmentDate?, classIdsByChild?, additionalClassIds? }` | قبول ذري مع `rollback`؛ التوائم/الإضافيون يلزم لكل منهم صف صريح. الرفض لا يُشعر ولي أمر قائم إلا إذا `identityVerified:true` |

## 3. المستخدمون والأدوار والملف الشخصي

| الطريقة | المسار | الصلاحية | المدخلات الأساسية | المخرجات / القواعد |
|---|---|---|---|---|
| `GET` | `/users` | المدير فقط | — | قائمة المستخدمين مع `roles[]` و`status` |
| `POST` | `/users` | المدير فقط | `{ username, email, roles[], personId? \| (nationalId, firstName, secondName?, thirdName?, lastName, phone?), qualification?, specialization?, emergencyPhone? }` | `{ userId, username, tempPassword }` (كلمة مؤقتة عشوائية تُعاد مرة واحدة) |
| `PUT` | `/users/:id/roles` | المدير فقط (ليس على الذات) | `{ roles[] }` | يحدّث `user_roles` مع حفظ التاريخ وإلغاء جلسات الدور المزال؛ يحمي آخر مدير |
| `PUT` | `/users/:id/status` | المدير فقط (ليس على الذات) | `{ status:"Active"|"Inactive" }` | يعطل الحساب ويلغي جلساته أو يعيد تفعيله؛ يحمي آخر مدير |
| `POST` | `/users/:id/reset-password` | المدير فقط | — | `{ userId, username, tempPassword }`، يفرض تغيير كلمة المرور ويلغي الجلسات |
| `PUT` | `/users/:id` | المستخدم لنفسه فقط | `{ phone?, fullName?, email? (للمدير فقط) }` | تعديل الملف الشخصي مع قائمة بيضاء صارمة |

## 4. الأطفال والصحة وأولياء الأمور

| الطريقة | المسار | الصلاحية | المدخلات الأساسية | المخرجات / القواعد |
|---|---|---|---|---|
| `GET` | `/children` | الجميع (مفلتر خادميًا) | — | للمعلمة: أطفال صفوفها النشطة فقط ودون `nationalId`/`guardians`؛ لولي الأمر: أطفاله فقط |
| `GET` | `/children/:id` | ضمن النطاق | — | سجل طفل واحد أو `403` |
| `POST` | `/children` | المدير/السكرتير | `{ ...child, guardianId, classId, enrollmentDate?, relationType, health }` | `{ childId }` ضمن معاملة ذرية |
| `PUT` | `/children/:id` | المدير/السكرتير | `{ firstName?, secondName?, thirdName?, lastName?, birthDate?, birthplace?, address?, gender?, siblingsCount?, childOrder?, parentsStatus? }` | `{ success: true }` (مدقق) |
| `PUT` | `/children/:id/status` | المدير/السكرتير | `{ status:"Inactive" }` | أرشفة الطفل وإنهاء تسجيله النشط دون حذف تاريخي |
| `GET` | `/children/:id/health` | ضمن النطاق | — | كامل لـadmin/secretary/parent؛ **محدود بالرعاية** لـteacher (`careNotes`, `allergies`, أمراض `relevantToCare=true` فقط) |
| `PUT` | `/children/:id/health` | المدير/السكرتير فقط | `{ declaration, generalNotes?, careNotes?, surgeryDetails?, medicineDetails?, specialNeeds?, allergies?, diseases?, vaccinations? }` | `{ success: true }` ذري ومدقق |
| `POST` | `/children/:id/enrollment` | المدير/السكرتير | `{ classId, enrollmentDate, transfer? }` | يسجل أو ينقل الطفل مع قفل السعة وحفظ التسجيل والحضور السابقين |
| `GET` | `/parents` | المدير/السكرتير | — | قائمة أولياء الأمور مع `person` والأطفال المرتبطين |
| `POST` | `/parents` | المدير/السكرتير | `{ ...guardian, identityVerified:true }` | إنشاء أو إعادة استخدام شخص/حساب ولي أمر متحقق منه |
| `PUT` | `/parents/:id` | المدير/السكرتير فقط (`ISSUE-024`) | `{ firstName?, secondName?, thirdName?, lastName?, phone?, emergencyPhone?, workPhone?, job?, workplace? }` | يرفض `nationalId`, `personId`, `email`, `username`, `roles`, `status`, `password` بـ`400 forbidden_fields`؛ موثق في `audit_logs` |
| `POST` | `/parents/:id/children` | المدير/السكرتير | `{ childId, relationType, identityVerified:true }` | ربط طفل بولي أمر |
| `DELETE` | `/parents/:guardianId/children/:childId` | المدير/السكرتير | — | فك ارتباط (يحمي بقاء ولي أمر فعال واحد على الأقل لكل طفل نشط) |

## 5. المعلمات والسنة والتقويم والصفوف والمواد والحصص

| الطريقة | المسار | الصلاحية | الملاحظات |
|---|---|---|---|
| `GET` | `/teachers` | المدير فقط | قائمة المعلمات الكاملة |
| `GET` | `/teachers/:id/schedule` | المدير فقط | حصص المعلمة النشطة |
| `PUT` | `/teachers/:id` | المدير فقط | `{ qualification, specialization? }` |
| `PUT` | `/teachers/:id/status` | المدير فقط | يمنع التعطيل مع وجود `homeroom` أو حصص نشطة |
| `GET` | `/teacher-options` | الجميع (محدود النطاق) | أسماء ومعرفات المعلمات فقط للعرض/الجدولة |
| `GET` | `/academic-years` / `POST` | قراءة: ضمن النطاق؛ كتابة: مكتب | `{ yearName, startDate, endDate }` |
| `GET` | `/academic-terms` / `POST` | قراءة: ضمن النطاق؛ كتابة: مكتب | `{ academicYearId, semester, startDate, endDate }` |
| `GET` | `/calendar/:yearId` / `PUT` | قراءة: ضمن النطاق؛ كتابة: مكتب | `PUT`: `{ entries: [{ calendarDate, isSchoolDay, reason? }] }` |
| `GET` | `/classes` / `POST` / `PUT` | قراءة: ضمن النطاق؛ كتابة: مكتب | كيان واحد يمثل الصف/الشعبة مع السعة والسنة والمستوى |
| `PUT` | `/classes/:id/status` | مكتب | `{ status:"Active"|"Inactive" }` (يرفض التعطيل مع تسجيلات فعالة) |
| `GET` | `/classes/:id/children` | ضمن نطاق الصف | أطفال الصف |
| `POST` | `/classes/:id/homeroom` | مكتب | `{ teacherId, assignedFrom }` (معلمة مسؤولة واحدة نشطة للصف ولكل معلمة) |
| `GET` | `/enrollments` | ضمن النطاق | سجل التسجيلات التاريخية |
| `GET` | `/subjects` / `POST` / `PUT /subjects/status` | قراءة: ضمن النطاق؛ كتابة: مكتب | المفتاح الثلاثي `(subjectName, level, semester)` |
| `GET` | `/sessions` / `POST` / `PUT /:id` / `PUT /:id/status` | قراءة: ضمن النطاق؛ كتابة: مكتب | جدول أسبوعي متكرر (`weekday` 0–6، `startMinute`، `endMinute`) مع منع التعارض وتطابق المستوى |

## 6. الحضور والمراسلات والملاحظات والمرفقات والإشعارات

| الطريقة | المسار | الصلاحية | الملاحظات |
|---|---|---|---|
| `GET` | `/attendance` | ضمن النطاق | سجل واحد لكل طفل/يوم (`Present`/`Absent`, `isExcused`, `excuse`, `recordedByUserId`) |
| `GET` | `/attendance/range?from=&to=` | ضمن النطاق | نطاق تواريخ مدقق بـ`dateOnly()` |
| `GET` | `/attendance/absence-days?childId=&from?&to?` | ضمن النطاق | أيام الغياب فقط |
| `POST` | `/attendance` | مكتب + معلمة `homeroom` في التاريخ | يتحقق من `AcademicCalendar`، العذر الإلزامي عند `isExcused=true`، ويعيد حساب إنذار الـ4 أيام |
| `GET` | `/teacher-attendance` | المدير (الكل) / المعلمة (ذاتيًا) | **السكرتير مرفوض بـ`403`** |
| `POST` | `/teacher-attendance` | المدير فقط | `{ teacherId, attendanceDate, status, isExcused, excuse?, academicYearId? }` |
| `GET` / `POST` / `GET /:id` | `/messages` | طرفَا المحادثة + نطاق الطفل | يدعم `replyToMessageId` مع تحقق نفس المشاركين والطفل؛ يحدد `readAt` عند قراءة المستلم |
| `GET` / `POST` / `GET /:id` | `/notes` | طرفَا الملاحظة + نطاق الطفل | يتطلب `childId`, `receiverUserId`, `noteText`, `noteCategory` |
| `GET` | `/contacts` | موثق | قائمة جهات اتصال مصرح بها فقط |
| `GET` / `POST` | `/attachments` | مالك الرسالة/الحضور المصرح به | `POST multipart/form-data`: `file` + (`messageId` **أو** `childId`+`attendanceDate` حصريًا)؛ يتحقق من magic bytes والنوع (PNG/JPEG/WebP/PDF) والحجم |
| `GET` | `/attachments/:id` | مصرح له بالكيان المالك | تحميل محمي مع `Cache-Control: no-store` |
| `GET` / `PUT /:id/read` | `/notifications` | صاحب الإشعار فقط | يعيد `[]` إذا كان `notifications.inApp=false`؛ يعيد التحقق من صلاحية الهدف |

## 7. التقارير ولوحة المعلومات والإعدادات والتدقيق

| الطريقة | المسار | الصلاحية | الملاحظات |
|---|---|---|---|
| `GET` | `/reports?from?&to?` | ضمن النطاق | تحقق `dateOnly()` وإلزام كلا التاريخين معًا و`from <= to`؛ يعيد مجاميع `present`/`absent`/`excused`/`unexcused` |
| `GET` | `/dashboard` / `/dashboard/stats` / `/dashboard/activity` | ضمن النطاق | يحجب إحصاءات المعلمات وسجل الحسابات عن السكرتير |
| `GET` | `/settings` | موثق | `{ inAppNotifications, policies }` |
| `PUT` | `/settings` | المدير فقط | `{ inAppNotifications: boolean }` |
| `GET` | `/audit` | المدير/السكرتير | يستثني عمليات `user`/`teacher`/`teacherAttendance`/`profile` للسكرتير |

## مسارات الواجهة (React `App.js` + `rebuild/permissions.js`)

| الصفحة | المفاتيح المسموحة بالأدوار |
|---|---|
| `dashboard` | `admin`, `secretary`, `teacher` (`parent` يُوجّه افتراضيًا إلى `children`) |
| `children`, `attendance`, `notes`, `messages`, `sessions`, `reports`, `profile`, `settings` | الجميع (كل صفحة بنطاق خادمي) |
| `parents`, `classes`, `subjects`, `registration-requests`, `admin-messages`, `academic`, `audit` | `admin`, `secretary` (`classes`/`subjects`/`admin-messages` متاحة أيضًا لـ`teacher` بقراءة/مراسلة نطاقه) |
| `teachers`, `users` | `admin` فقط |
| `teacher-attendance` | `admin` (قراءة/كتابة)، `teacher` (قراءة ذاتية فقط) |
