# التقرير النهائي لمراجعة نظام إدارة الروضة KMS

**الخلاصة:** توجد فجوات مهمة في الخصوصية، والتحقق من التسجيل، وربط الأطفال بالأهالي، واتساق قاعدة البيانات، وتكامل بعض الشاشات مع الخادم. **لا أوصي باعتماد النسخة الحالية للاستخدام الفعلي قبل معالجة الملاحظات عالية الخطورة واختبارها.**

أُجريت المراجعة بالقراءة فقط؛ لم تُنفَّذ إصلاحات، ولم تُعدَّل ملفات المشروع أو قاعدة البيانات، ولم تُشغَّل الاختبارات التي تكتب عليها.

## نطاق التقرير ومصادر المتطلبات

جذر المسارات النسبية الواردة أدناه:

`C:\Users\hp\Desktop\Smart_Study\aliaitihad-alhadithuh`

المراجع:

1. `C:\Users\hp\Downloads\KMS_Updated (2).docx` — المرجع الأساسي للمتطلبات `FR-01…FR-10` و`NFR-01…NFR-05`.
2. `C:\Users\hp\Downloads\KMS_Presentation.pptx`.
3. `C:\Users\hp\Desktop\مشروع الروضة.docx` — الوصف المنطقي لقاعدة البيانات.
4. ملف المخطط `‫مخطط دون اسم‬.drawio` على سطح المكتب.
5. `backend/README.md` — توثيق التنفيذ، مع وجود اختلافات عن الكود الحالي.

**دلالة الحالات:**

- **Confirmed:** السلوك أو النقص مثبت في الكود؛ لا يعني إعادة إنتاجه على النظام الحي.
- **Potential:** النتيجة تعتمد على التزامن أو إعدادات التشغيل أو حسم سياسة غير موثقة.
- **Needs Testing:** لا يمكن الجزم بها من القراءة؛ جُمعت في قسم الاختبارات المطلوبة.

لقطات الواجهة في مستند المتطلبات نفسه تتضمن إشارات إلى `demo mode`؛ ولذلك لا تُعدّ اللقطات دليلًا على الحفظ الفعلي في قاعدة البيانات.

---

# النتائج التفصيلية

## أولًا: الملاحظات عالية الخطورة

### ISSUE-001 — كشف محتوى رسائل أخرى عبر `replyTo`

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/routes/messages.js`
- **Exact line numbers:** `257–271`, `288–310`
- **Relevant code snippet:**
  ```js
  as: 'replyToMessage',
  attributes: ['id', 'subject', 'content', 'senderId', 'receiverId']
  ```
  ```js
  content,
  replyTo
  ```
- **Explanation:** يُحفظ مرجع الرسالة الأصلية دون التحقق من صلاحية المرسل لقراءتها. وعند القراءة يُفحص الاشتراك في الرسالة الحالية فقط.
- **Expected behavior:** التحقق من صلاحية الوصول إلى الرسالة الأصلية عند الربط وعند تضمينها في الاستجابة.
- **Actual behavior:** يمكن أن تُضمَّن رسالة خاصة بطرفين آخرين داخل رسالة يملك المستخدم صلاحية قراءتها.
- **Impact:** كشف محتوى مراسلات خاصة.
- **Recommended solution:** تقييد `replyTo` برسالة يشارك فيها المستخدم، والتحقق من توافق المحادثة والمستلمين قبل الحفظ والتضمين.

### ISSUE-002 — المعلم يستطيع جلب أهالي وأطفال خارج شعبته

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/routes/parents.js`
- **Exact line numbers:** `9–24`, `33–74`
- **Relevant code snippet:**
  ```js
  router.get('/', auth, authorize('admin', 'teacher'), async (req, res) => {
  ```
  ```js
  const parents = await Parent.findAll({
  ```
- **Explanation:** قائمة الأهالي غير مقيدة بشعبة المعلم، وتتضمن حسابات الأهالي وأطفالهم. مسار التفاصيل يفحص أول رابط طفل فقط ثم يعيد جميع الأطفال.
- **Expected behavior:** تطبيق نطاق الأطفال المسموح للمعلم بالوصول إليهم، وتصفية الحقول والعلاقات المعادة.
- **Actual behavior:** تُعاد بيانات أهالي وأطفال خارج نطاقه. وقد يُرفض ولي أمر مشروع إذا كان أول طفل مرتبط به خارج الشعبة.
- **Impact:** تجاوز نطاق الخصوصية المحدد في `FR-09/FR-10`.
- **Recommended solution:** بناء الاستعلام من أطفال شعبة المعلم، وفحص جميع العلاقات المناسبة، وإعادة الحقول المسموح بها فقط.

### ISSUE-003 — بيانات الطفل المعادة للمعلم تتجاوز `FR-10`

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/services/ChildService.js`؛ `backend/routes/children.js`
- **Exact line numbers:** `ChildService.js:27–69`؛ `children.js:138–152`
- **Relevant code snippet:**
  ```js
  return await Child.findAll({
    where,
    include: [
  ```
- **Explanation:** تقييد الصفوف بحسب الشعبة موجود، لكن لا توجد قائمة `attributes` تحدد حقول الطفل المتاحة للمعلم. ويُعاد السجل الصحي كاملًا من مسار الصحة.
- **Expected behavior:** الاسم وتاريخ الميلاد والمعلومات الصحية ذات الصلة فقط، وفق `FR-10`.
- **Actual behavior:** تُعاد أيضًا حقول اجتماعية وعائلية وعنوان الطفل، بالإضافة إلى تفاصيل الصحة والتطعيمات الموجودة.
- **Impact:** إفراط في كشف البيانات الشخصية والصحية.
- **Recommended solution:** استخدام استجابات محددة حسب الدور، وفصل المعلومات الصحية اللازمة للمعلم عن بقية الملف الصحي.

### ISSUE-004 — ولي الأمر يستطيع تعديل رابط حسابه عبر `Mass Assignment`

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/routes/parents.js`؛ `backend/models/Parent.js`
- **Exact line numbers:** `parents.js:106–118`؛ `Parent.js:10–16`
- **Relevant code snippet:**
  ```js
  await parent.update(req.body);
  ```
- **Explanation:** يُفحص امتلاك السجل قبل التحديث، لكن الجسم يُمرر كاملًا، بما فيه `userId`.
- **Expected behavior:** السماح بتعديل بيانات التواصل المصرح بها دون تغيير ملكية السجل.
- **Actual behavior:** يمكن محاولة تغيير الحساب المرتبط بسجل ولي الأمر، إذا سمحت قيود قاعدة البيانات بالقيمة.
- **Impact:** اختلال ملكية بيانات الأطفال وربطها بحسابات غير مقصودة.
- **Recommended solution:** اعتماد قائمة حقول مسموحة، وحظر تعديل `GID/userId` عبر هذا المسار.

### ISSUE-005 — كلمة المرور المؤقتة لولي الأمر مشتقة من رقم الهوية

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/routes/registrationRequests.js`
- **Exact line numbers:** `237–246`, `269–276`
- **Relevant code snippet:**
  ```js
  username = `${nationalId}@kg.alittihad`;
  tempPassword = nationalId;
  ```
- **Explanation:** اسم الدخول وكلمة المرور يمكن استنتاجهما من معلومة شخصية واحدة.
- **Expected behavior:** كلمة مرور مؤقتة عشوائية مستقلة عن البيانات الشخصية.
- **Actual behavior:** رقم هوية الأب يُستخدم كلمة مرور للحساب الجديد.
- **Impact:** احتمال الدخول للحساب قبل صاحبه؛ فرض تغيير كلمة المرور لا يمنع شخصًا آخر من إجراء التغيير أولًا.
- **Recommended solution:** توليد كلمة مرور عشوائية لكل حساب جديد، مع آلية تسليم مناسبة وعدم إعادة تعيين كلمات مرور الحسابات المعاد استخدامها.

### ISSUE-006 — قفل الحساب المطلوب في `NFR-02` غير منفذ

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/services/AuthService.js`؛ `backend/server.js`
- **Exact line numbers:** `AuthService.js:48–61`؛ `server.js:42–48`
- **Relevant code snippet:**
  ```js
  if (!isMatch) {
    throw new Error('Invalid credentials');
  }
  ```
  ```js
  max: 10,
  ```
- **Explanation:** الموجود تحديد طلبات لكل `IP`، وليس عدادًا للمحاولات الفاشلة لكل حساب.
- **Expected behavior:** قفل الحساب 15 دقيقة بعد خمس محاولات فاشلة متتالية.
- **Actual behavior:** لا توجد حالة قفل حساب أو عداد محاولات مطابق للمتطلب.
- **Impact:** عدم امتثال لمتطلب أمني صريح.
- **Recommended solution:** إضافة عداد وقفل على مستوى الحساب، مع إبقاء تحديد الطلبات حماية إضافية مستقلة.

### ISSUE-007 — التحقق من عمر الطفل وحقوله الإجبارية غير مفروض في الخادم

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/services/ChildService.js`؛ `backend/routes/registrationRequests.js`
- **Exact line numbers:** `ChildService.js:78–110,120–132`؛ `registrationRequests.js:327–340`
- **Relevant code snippet:**
  ```js
  F_name: childData.F_name || childData.firstName || 'Child',
  ```
  ```js
  birth_date: toLatinDigits(childData.birth_date || childData.dateOfBirth) || '2021-01-01',
  ```
- **Explanation:** التحقق الموجود في واجهة إضافة الطفل لا يحمي استدعاءات API ولا مسار اعتماد التسجيل.
- **Expected behavior:** رفض البيانات الناقصة والعمر خارج نطاق القبول الموثق `44–60` شهرًا.
- **Actual behavior:** تُملأ قيم بديلة للاسم والميلاد، ويُقبل الإنشاء دون الصف وولي الأمر المطلوبين.
- **Impact:** قبول أطفال غير مستوفين للشروط وتخزين سجلات مضللة.
- **Recommended solution:** توحيد التحقق في الخادم لجميع مسارات الإنشاء والتعديل والاعتماد، وإرجاع أخطاء `400` محددة.

### ISSUE-008 — قواعد تسجيل الطفل في الشعبة قابلة للتجاوز

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/routes/children.js`؛ `backend/services/ChildService.js`
- **Exact line numbers:** `children.js:39–65,89–117`؛ `ChildService.js:106–107,120–132`
- **Relevant code snippet:**
  ```js
  classID: childData.classID || null,
  section_id: childData.section_id || null
  ```
  ```js
  await child.update(updateData, { transaction });
  ```
- **Explanation:** مسار التوزيع لا يتحقق من السعة أو التسجيل السابق. ومسارات الطفل العامة تسمح للسكرتير بكتابة حقول التوزيع مباشرة.
- **Expected behavior:** وفق `FR-08`: المدير فقط، مع رفض الشعبة الممتلئة والطفل المسجل في شعبة أخرى.
- **Actual behavior:** يمكن النقل المباشر، وتجاوز السعة، وتخزين `classID/section_id` غير متوافقين عبر مسارات الإنشاء والتعديل.
- **Impact:** تجاوز صلاحيات التسجيل وإفساد قوائم الشعب والإحصاءات.
- **Recommended solution:** مركزية التوزيع في عملية محكومة بالصلاحيات ومعاملة تتحقق من السعة والتسجيل السابق وتبعية الشعبة للصف.

### ISSUE-009 — إنشاء الطفل وربطه بولي الأمر غير ذري، ومسار السكرتير غير مكتمل

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `frontend/src/context/ChildrenContext.jsx`؛ `backend/routes/parents.js`
- **Exact line numbers:** `ChildrenContext.jsx:106–119`؛ `parents.js:9,137`
- **Relevant code snippet:**
  ```js
  const saved = await api.post("/children", buildChildPayload(formData));
  ```
  ```js
  await api.post(`/parents/${formData.guardianId}/children`, { childId: saved.PersonID });
  ```
- **Explanation:** الإنشاء والربط طلبان منفصلان. السكرتير مسموح له إنشاء الطفل، لكنه ممنوع من قائمة الأهالي ومن مسار الربط.
- **Expected behavior:** إضافة طفل لولي موجود وربطه تلقائيًا بنجاح كامل للمدير والسكرتير وفق `FR-03/FR-04`.
- **Actual behavior:** قد يُنشأ الطفل دون ربط؛ يُلتقط فشل الربط ثم تظهر رسالة نجاح الإضافة.
- **Impact:** طفل لا يظهر لولي أمره، وحالة جزئية يصعب إصلاحها من النموذج.
- **Recommended solution:** استقبال `guardianId` والتحقق منه وإنشاء الرابط داخل معاملة إنشاء الطفل، وتوحيد صلاحيات المسار مع المتطلبات.

### ISSUE-010 — المعلومات الصحية المسجلة لا تصل إلى ملف الطفل التشغيلي

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/routes/registrationRequests.js`؛ `frontend/src/pages/children/Childdetails.jsx`
- **Exact line numbers:** `registrationRequests.js:42–51,327–340`؛ `Childdetails.jsx:467–496`
- **Relevant code snippet:**
  ```js
  const child = await Child.create({
    PersonID: person.PersonID,
    F_name: name,
    L_name: 'Family',
    gender,
    birth_date: birthDate
  }, { transaction });
  ```
- **Explanation:** يُجمع تاريخ صحي مفصل في الطلب، لكن الاعتماد لا ينقله إلى سجل الصحة. والواجهة تعتمد `healthNotes` غير المعبأ ولا تستدعي مسار صحة الطفل.
- **Expected behavior:** إتاحة المعلومات الصحية المقدمة داخل ملف الطفل، مع تقييدها حسب الدور.
- **Actual behavior:** تبقى البيانات داخل `RegistrationRequest.data`، ولا تظهر في الملف الصحي التشغيلي.
- **Impact:** غياب معلومات مهمة للحساسية والأدوية والاحتياجات الخاصة عن العاملين المخولين.
- **Recommended solution:** تحديد خريطة تحويل موثقة للبيانات الصحية أثناء الاعتماد، وربط واجهة الطفل بـ API الصحة.

### ISSUE-011 — إعادة استخدام الهوية ومنع تكرار الأطفال غير موثوقين

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/routes/registrationRequests.js`؛ `backend/services/ChildService.js`
- **Exact line numbers:** `registrationRequests.js:249–264,300–313,344–380`؛ `ChildService.js:81–89`
- **Relevant code snippet:**
  ```js
  const linkedNameSet = new Set(linkedPersons.map(p => String(p.Name || '').trim()).filter(Boolean));
  ```
  ```js
  if (!trimmed || linkedNameSet.has(trimmed)) return;
  ```
- **Explanation:** منع تكرار الطفل يعتمد تطابق الاسم النصي، بينما تكوين الاسم مختلف بين مساري الإضافة والاعتماد. إعادة استخدام الولي تعتمد معرفات مشتقة ومقارنة هاتف حرفية في بعض الحالات.
- **Expected behavior:** إعادة استخدام الحساب والطفل الصحيحين دون الاعتماد على الاسم وحده.
- **Actual behavior:** قد يُكرر الطفل عند اختلاف تنسيق الاسم، أو يُتجاوز طفل مختلف يحمل الاسم نفسه. ولا يُتحقق دلاليًا من ملاءمة `childId` المختار للطلب.
- **Impact:** سجلات مكررة أو روابط غير مقصودة وتجزئة الحضور والتقارير.
- **Recommended solution:** اعتماد معرفات مستقرة، وتوحيد تطبيع بيانات الولي، والتحقق من الطفل المختار، وجعل الاعتماد قابلًا للتكرار الآمن.

### ISSUE-012 — عدم تطابق `schema.sql` مع موديلات التطبيق

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/schema.sql`؛ `backend/models/User.js`؛ `backend/models/Attendance.js`؛ `backend/models/Note.js`
- **Exact line numbers:** `schema.sql:28–42,262–276,298–311`؛ `User.js:28–35`؛ `Attendance.js:37–51`؛ `Note.js:23–38`
- **Relevant code snippet:**
  ```sql
  `roleType`   ENUM('admin','teacher','parent') NOT NULL DEFAULT 'parent',
  ```
  ```sql
  REFERENCES `Persons` (`PersonID`)
  ```
- **Explanation:** ملف SQL يفتقد دور السكرتير و`mustChangePassword` و`recordedByRole`، ويربط الملاحظات بـ `Persons` بينما الكود يعتمد `Users`. توجد أيضًا جداول وأعمدة حديثة غير ممثلة فيه.
- **Expected behavior:** مسار تهيئة وترحيل واحد ينتج مخططًا مطابقًا للكود.
- **Actual behavior:** تختلف البنية حسب استخدام SQL أو الموديلات أو سكربتات التعديل اليدوية.
- **Impact:** احتمال تعطل الدخول والحضور والملاحظات عند إعداد نسخة جديدة؛ حالة القاعدة الفعلية تحتاج فحصًا.
- **Recommended solution:** اعتماد migrations موحدة وتحديث ملف التهيئة والتحقق من المخطط الفعلي قبل الترحيل.

### ISSUE-013 — عقد بيانات الرسائل لا يدعم محادثات الأطفال كما تتوقع الواجهة

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `frontend/src/context/MessagesContext.jsx`؛ `backend/routes/messages.js`؛ `backend/models/Message.js`
- **Exact line numbers:** `MessagesContext.jsx:57–74,127–159,225–249`؛ `messages.js:288–317`؛ `Message.js:4–50`
- **Relevant code snippet:**
  ```js
  childId: message.childId,
  ```
  ```js
  message.childId === childId
  ```
- **Explanation:** الخادم يستخدم `childId` لحل المستلم لكنه لا يحفظه، بينما الواجهة تعتمد عليه لعرض المحادثة. التوقيت المؤجل كذلك حالة محلية فقط.
- **Expected behavior:** حفظ مرجع المحادثة وإعادته، وتطبيق سياسة التوقيت في الخادم إن كانت معتمدة.
- **Actual behavior:** بعد استلام الرد أو إعادة الجلب، لا تطابق الرسائل محادثات الأطفال. وتُرسل الرسالة والإشعار فورًا رغم عرض حالة انتظار محلية.
- **Impact:** اختفاء المحادثات المحفوظة وعدم اتساق سلوك الإرسال.
- **Recommended solution:** تعريف نموذج محادثة واضح مرتبط بالطفل والأطراف، وتوحيد حالة التسليم والتوقيت بين الخادم والواجهة. قيد الساعة ليس متطلب SRS مثبتًا بذاته.

### ISSUE-014 — بقاء بيانات التسجيل والحضور والأهالي في المتصفح بعد الخروج

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `frontend/src/context/RegistrationRequestsContext.jsx`؛ `frontend/src/context/AttendanceContext.jsx`؛ `frontend/src/context/UserContext.jsx`
- **Exact line numbers:** `RegistrationRequestsContext.jsx:18–29`؛ `AttendanceContext.jsx:65–78`؛ `UserContext.jsx:67–84`
- **Relevant code snippet:**
  ```js
  localStorage.setItem("app_registration_requests", JSON.stringify(requests));
  ```
  ```js
  localStorage.removeItem("auth_token");
  localStorage.removeItem("auth_user");
  ```
- **Explanation:** تُخزن بيانات حساسة بمفاتيح عامة، بينما الخروج يمسح بيانات المصادقة فقط.
- **Expected behavior:** سياسة واضحة لتخزين البيانات الحساسة محليًا ومسحها وعزلها بين الحسابات.
- **Actual behavior:** تبقى الطلبات والحضور، وكذلك مخزن الأهالي، على الجهاز بعد الخروج.
- **Impact:** كشف بيانات على الأجهزة المشتركة، واحتمال ظهور بيانات حساب سابق قبل الجلب أو عند فشله.
- **Recommended solution:** إزالة التخزين الدائم غير الضروري، ومسح مخازن البيانات عند الخروج وتغير الحساب، ومنع عرض cache غير مخول.

### ISSUE-015 — لا توجد آلية نسخ احتياطي يومي مثبتة ضمن المشروع

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/package.json`؛ `backend/server.js`
- **Exact line numbers:** `package.json:6–9`؛ `server.js:59–77`
- **Relevant code snippet:**
  ```json
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js"
  }
  ```
- **Explanation:** لم تُوجد ضمن التنفيذ المراجع آلية مجدولة تحقق النسخ كل 24 ساعة. ملف `kindergarten_db_backup.sql` نسخة ثابتة، وليس جدول نسخ.
- **Expected behavior:** نسخ تلقائي يومي وفق `NFR-04` مع إمكانية الاستعادة.
- **Actual behavior:** لا يوجد دليل تنفيذي أو تشغيلي مقدم يثبت تحقق المتطلب.
- **Impact:** خطر فقدان البيانات وعدم القدرة على إثبات الاستعادة.
- **Recommended solution:** إعداد نسخ مجدولة وسياسة احتفاظ واختبار استعادة. إن كانت الخدمة خارج المشروع، تقديم إعداداتها وسجلات نجاحها للتحقق.

### ISSUE-016 — اختبار E2E يستخدم قاعدة المشروع الفعلية مع `force`

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/test_e2e_flow.js`
- **Exact line numbers:** `5–14`, `50–52`
- **Relevant code snippet:**
  ```js
  const REPO_DB = path.join(__dirname, '..', 'database.sqlite');
  ```
  ```js
  await sequelize.sync({ force: true });
  ```
- **Explanation:** الاختبار ينسخ ملف القاعدة احتياطيًا ثم يعيد إنشاء جداول الملف نفسه.
- **Expected behavior:** قاعدة اختبار مستقلة مؤقتة لا تشارك ملف بيانات المشروع.
- **Actual behavior:** نجاح الاستعادة يعتمد على اكتمال مسار التنظيف؛ الانقطاع قد يترك قاعدة الاختبار مكان البيانات.
- **Impact:** خطر فقدان بيانات التطوير أو استبدالها.
- **Recommended solution:** توجيه الاختبار إلى ملف مؤقت مستقل، وإضافة تحقق يمنع استهداف قواعد غير مخصصة للاختبار.

### ISSUE-017 — علاقة الصف بالشعبة تخالف `FR-06`

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/models/index.js`؛ `backend/models/Section.js`؛ `backend/routes/sections.js`
- **Exact line numbers:** `index.js:33–34`؛ `Section.js:27–34`؛ `sections.js:54–59,112–133`
- **Relevant code snippet:**
  ```js
  ClassRoom.hasMany(Section, { foreignKey: 'classID', as: 'sections' });
  ```
- **Explanation:** SRS الأساسي يحدد شعبة واحدة على الأكثر لكل صف، بينما الموديل ومسار الإنشاء يسمحان بأكثر من شعبة.
- **Expected behavior:** تطبيق `Classroom 1 ↔ Section 0..1` وفق المرجع الأساسي، أو اعتماد تعديل موثق للمتطلب.
- **Actual behavior:** العلاقة `1:N` ولا يوجد قيد فريد على `classID`.
- **Impact:** عدم امتثال وتعارض في تصميم البيانات والواجهة.
- **Recommended solution:** حسم التعارض مع الوثائق الأخرى أولًا، ثم مواءمة المخطط والقيود والواجهة مع القرار.

### ISSUE-018 — إبطال الجلسات بعد الخروج محفوظ في ذاكرة العملية فقط

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/middleware/auth.js`
- **Exact line numbers:** `4–24`, `49–50`
- **Relevant code snippet:**
  ```js
  const revokedTokens = new Map();
  ```
- **Explanation:** قائمة التوكنات الملغاة لا تُشارك بين العمليات ولا تبقى بعد إعادة التشغيل.
- **Expected behavior:** استمرار إبطال الجلسة حتى نهاية صلاحيتها عبر إعادة التشغيل وجميع نسخ الخادم.
- **Actual behavior:** قد يصبح التوكن المسجل خروجه مقبولًا مجددًا إذا ظل صالحًا ولم يتغير ما يبطله.
- **Impact:** ضعف ضمان إنهاء الجلسة.
- **Recommended solution:** تخزين حالة الإبطال في مخزن مشترك دائم مناسب، أو اعتماد جلسات خادمية/نسخة جلسة مرتبطة بالمستخدم.

### ISSUE-019 — نموذج التسجيل يعرض النجاح عند فشل API

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `frontend/src/context/RegistrationRequestsContext.jsx`؛ `frontend/src/pages/registration-requests/RegistrationForm.jsx`
- **Exact line numbers:** `RegistrationRequestsContext.jsx:52–65`؛ `RegistrationForm.jsx:373–391`
- **Relevant code snippet:**
  ```js
  return { error: msg };
  ```
  ```js
  setSubmitted(true);
  ```
- **Explanation:** الـ Context يعيد الخطأ كقيمة، لكن النموذج يتعامل مع عدم رمي exception كنجاح.
- **Expected behavior:** عرض تأكيد التسجيل بعد استجابة ناجحة فقط.
- **Actual behavior:** تظهر شاشة النجاح حتى عند فشل الشبكة أو رفض الطلب.
- **Impact:** يعتقد ولي الأمر أنه سجل طفله رغم عدم وجود الطلب.
- **Recommended solution:** توحيد عقد الأخطاء، والتحقق من نتيجة `submitRequest` قبل تغيير حالة النموذج.

### ISSUE-020 — تغيير صف الشعبة يترك أطفالها مرتبطين بالصف القديم

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/routes/sections.js`؛ `backend/models/index.js`
- **Exact line numbers:** `sections.js:159–171`؛ `index.js:45–48`
- **Relevant code snippet:**
  ```js
  payload.classID = req.body.classID;
  ```
  ```js
  await section.update(payload);
  ```
- **Explanation:** الطفل يحتفظ بـ `classID` مستقل عن `section_id`، لكن تعديل الشعبة لا يزامن هذا الحقل.
- **Expected behavior:** المحافظة على اتساق الطفل وشعبته وصفه.
- **Actual behavior:** تصبح شعبة الطفل في صف مختلف عن `Children.classID`، وقد تتعارض روابط الحصص أيضًا.
- **Impact:** قوائم وإحصاءات وتقارير غير متوافقة.
- **Recommended solution:** منع النقل عند وجود ارتباطات، أو تنفيذه كعملية ذرية تعالج جميع العلاقات التابعة.

---

## ثانيًا: الملاحظات متوسطة الخطورة

### ISSUE-021 — المدير يستطيع إلغاء فرض تغيير كلمة المرور دون تغييرها

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/middleware/auth.js`؛ `backend/services/UserService.js`
- **Exact line numbers:** `auth.js:27–36`؛ `UserService.js:233–240`
- **Relevant code snippet:**
  ```js
  } else if (requesterRole === 'admin' && updateData.mustChangePassword !== undefined) {
    safeData.mustChangePassword = updateData.mustChangePassword;
  }
  ```
- **Explanation:** أثناء وضع التغيير الإجباري يُسمح بتحديث المستخدم نفسه، والخدمة تقبل تعديل العلم مباشرة من المدير.
- **Expected behavior:** إزالة العلم بعد تغيير كلمة المرور وفق الإجراء المعتمد فقط.
- **Actual behavior:** يمكن للمدير إزالة العلم دون تقديم كلمة مرور جديدة.
- **Impact:** تجاوز سياسة التغيير الإجباري لهذا الدور؛ لا يثبت تجاوزًا مماثلًا للأدوار العادية.
- **Recommended solution:** جعل العلم داخليًا وتخصيص مسار تغيير كلمة المرور بحقول محددة.

### ISSUE-022 — تغيير الدور لا يتحقق من القيمة ولا يزامن ملف الدور

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/services/UserService.js`
- **Exact line numbers:** `188–191`
- **Relevant code snippet:**
  ```js
  safeData.roleType = updateData.roleType;
  ```
- **Explanation:** المدير يستطيع إرسال دور دون whitelist أو إجراء يضمن توافق ملفات `Teacher/Guardian`.
- **Expected behavior:** انتقال دور معتمد يحافظ على العلاقات والقيود.
- **Actual behavior:** قد يُقبل دور صحيح دون ملفه المرتبط، أو تفشل قيمة غير صحيحة بخطأ قاعدة بيانات.
- **Impact:** حسابات بصلاحيات وملفات غير متوافقة.
- **Recommended solution:** التحقق من الأدوار المسموحة وتحديد سياسة انتقال واضحة ومعاملة لترحيل الارتباطات.

### ISSUE-023 — إنشاء ولي الأمر يعيد `null` بدل السجل الجديد

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/routes/parents.js`؛ `backend/models/Parent.js`
- **Exact line numbers:** `parents.js:87–99`؛ `Parent.js:4–8`
- **Relevant code snippet:**
  ```js
  const newParent = await Parent.findByPk(parent.id, {
  ```
- **Explanation:** المفتاح الأساسي للموديل هو `GID`، وليس `id`.
- **Expected behavior:** إعادة سجل ولي الأمر الذي أُنشئ.
- **Actual behavior:** البحث باستخدام `undefined` يعيد `null`، ويؤدي إلى فشل تطبيع الاستجابة في الواجهة.
- **Impact:** رسالة فشل رغم الإنشاء واحتمال تكرار الإضافة عند المحاولة مجددًا.
- **Recommended solution:** استخدام `parent.GID` والتحقق من الاستجابة قبل تطبيعها.

### ISSUE-024 — حالة ولي الأمر وبعض حقول النموذج محلية وغير محفوظة

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `frontend/src/context/ParentsContext.jsx`؛ `frontend/src/pages/parents/ParentsList.jsx`
- **Exact line numbers:** `ParentsContext.jsx:9–14,83–91,119–128,175–183`؛ `ParentsList.jsx:267–276`
- **Relevant code snippet:**
  ```js
  ? { ...p, status: p.status === "نشط" ? "موقوف" : "نشط" }
  ```
- **Explanation:** إيقاف الولي تعديل محلي، وحقلا البريد وأسماء الأطفال لا يدخلان payload الحفظ. وتوجد بيانات عرض تجريبية ابتدائية.
- **Expected behavior:** أن تعبّر الواجهة عن حالة محفوظة فعلًا، أو توضح أن الحقول مشتقة وغير قابلة للتحرير.
- **Actual behavior:** تبقى صلاحية الدخول قائمة رغم عرض «موقوف»، وتُهمل بعض المدخلات ويُغلق النموذج دون انتظار النجاح.
- **Impact:** تضليل إداري وفقدان مدخلات.
- **Recommended solution:** ربط الأفعال المدعومة بالخادم، وإزالة الأفعال الشكلية والبيانات التجريبية من التدفق الفعلي، وانتظار نتيجة الحفظ.

### ISSUE-025 — حفظ الصحة غير ذري ولا يتحقق دائمًا من وجود الطفل

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/routes/children.js`؛ `backend/utils/access.js`
- **Exact line numbers:** `children.js:138–152,165–190`؛ `access.js:35–42`
- **Relevant code snippet:**
  ```js
  healthRecord = await Health_Medicine.create({ Diseases, vaccinations, allergies });
  await Child_Health_Medicine.create({
  ```
- **Explanation:** صلاحية المدير والسكرتير تُقبل قبل التحقق من وجود الطفل، والإنشاء يجري على خطوتين دون transaction.
- **Expected behavior:** `404` لطفل غير موجود، وحفظ السجل والرابط كوحدة واحدة.
- **Actual behavior:** قد يُعاد ملف فارغ لطفل غير موجود، أو يبقى سجل صحي يتيم إذا فشل إنشاء الرابط.
- **Impact:** بيانات صحية غير مترابطة وأخطاء حفظ جزئية.
- **Recommended solution:** التحقق من وجود الطفل، واستخدام transaction وقيود علاقة صحية واضحة.

### ISSUE-026 — دورة حالة طلب التسجيل والإشعارات غير متسقة

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/routes/registrationRequests.js`
- **Exact line numbers:** `24–39`, `395–448`
- **Relevant code snippet:**
  ```js
  const allowedStatuses = ['pending', 'approved', 'rejected'];
  ```
  ```js
  type: status === 'rejected' ? 'registration_rejected' : 'registration_approved',
  ```
- **Explanation:** يُتحقق من قيمة الحالة فقط، لا من الانتقال السابق. وإشعار الرفض يعتمد العثور على حساب موجود.
- **Expected behavior:** انتقالات معتمدة وإشعار صحيح يصل للمتقدم وفق `FR-02`.
- **Actual behavior:** إعادة الحالة إلى `pending` ترسل إشعار موافقة، ويمكن إعادة تشغيل الاعتماد. والمتقدم الجديد المرفوض قبل إنشاء حساب قد لا تصله أي رسالة.
- **Impact:** تضارب دورة الطلب وعدم تحقق إشعار الرفض لجميع الحالات.
- **Recommended solution:** تحديد انتقالات الحالة وجعل الاعتماد idempotent، وتوفير قناة إشعار للمتقدم الذي لا يملك حسابًا.

### ISSUE-027 — نجاح التوزيع والاعتماد لا يحدّث مخازن الواجهة المرتبطة

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `frontend/src/context/ClassesContext.jsx`؛ `frontend/src/context/RegistrationRequestsContext.jsx`
- **Exact line numbers:** `ClassesContext.jsx:167–174`؛ `RegistrationRequestsContext.jsx:69–81`
- **Relevant code snippet:**
  ```js
  await fetchAll();
  showSuccess(S.context.classes.placeSuccess);
  ```
- **Explanation:** تحديث الشعب لا يحدّث `ChildrenContext`، واعتماد التسجيل يحدّث حالة الطلب فقط.
- **Expected behavior:** تحديث الطفل والأهالي والعدادات بعد نجاح العملية.
- **Actual behavior:** تبقى القوائم والأعداد قديمة حتى إعادة التحميل أو جلب آخر.
- **Impact:** قرارات إدارية مبنية على عرض قديم ومحاولات متكررة غير لازمة.
- **Recommended solution:** إبطال وإعادة جلب البيانات التابعة للعملية، أو اعتماد query cache مشترك.

### ISSUE-028 — أولوية حضور المدير تخفي سجل المعلم عند تحريره

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/routes/attendance.js`؛ `frontend/src/pages/attendance/AttendancePage.jsx`
- **Exact line numbers:** `attendance.js:113–123`؛ `AttendancePage.jsx:196–246`
- **Relevant code snippet:**
  ```js
  if (!current || (row.recordedByRole === 'admin' && current.recordedByRole !== 'admin')) {
    byChildDay.set(key, row);
  }
  ```
- **Explanation:** API يعيد السجل الفعال فقط، ثم الواجهة تبحث في تلك النتائج عن سجل دور المستخدم.
- **Expected behavior:** التمييز بين السجل الفعال للعرض وسجل المعلم المطلوب تحريره.
- **Actual behavior:** إذا وجد سجل للمدير، يختفي سجل المعلم من الاستجابة وتظهر قيم افتراضية في نموذج المعلم.
- **Impact:** إعادة حفظ حضور غير مقصود وإظهار أن البيانات لم تُسجل.
- **Recommended solution:** توفير استعلام للسجلات حسب دور المسجل، مع إبقاء سياسة العرض الفعال منفصلة.

### ISSUE-029 — الحضور يُحفظ محليًا قبل تأكيد الخادم

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `frontend/src/context/AttendanceContext.jsx`؛ `frontend/src/pages/attendance/AttendancePage.jsx`
- **Exact line numbers:** `AttendanceContext.jsx:65–78,120–166,294–334`؛ `AttendancePage.jsx:376–388`
- **Relevant code snippet:**
  ```js
  const newAlerts =
    recordDailyAttendance(
      todayISO,
      attendanceMap
    );
  ```
- **Explanation:** تُحدّث السجلات المحلية أولًا ثم تبدأ طلبات الحفظ، دون rollback كامل عند الفشل.
- **Expected behavior:** اعتماد بيانات الخادم بعد نجاح الحفظ أو التراجع عن التحديث المتفائل عند الفشل.
- **Actual behavior:** قد تبقى سجلات وهمية في `localStorage` وتؤثر في عدادات الغياب.
- **Impact:** اختلاف التقارير والتنبيهات عن قاعدة البيانات.
- **Recommended solution:** اعتماد استجابة الحفظ مصدرًا للحالة، ومعالجة نجاح بعض الطلبات وفشل بعضها بوضوح.

### ISSUE-030 — ملاحظات ملف الطفل لا تُحفظ في API الملاحظات

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `frontend/src/context/ChildrenContext.jsx`؛ `frontend/src/context/NotesContext.jsx`
- **Exact line numbers:** `ChildrenContext.jsx:170–179`؛ `NotesContext.jsx:24–29,149`
- **Relevant code snippet:**
  ```js
  const getChildNotes = () => [];
  ```
- **Explanation:** ملاحظات الطفل تُضاف إلى state محلي، بينما صفحة الملاحظات تستخدم مخزنًا وAPI مختلفين. ويُشتق اسم الطفل من اسم مرسل أو مستلم الملاحظة.
- **Expected behavior:** ملاحظة محفوظة مرتبطة بطفل واضح وتظهر في جميع الشاشات المعنية.
- **Actual behavior:** تضيع ملاحظات التفاصيل عند إعادة الجلب، وقد يظهر اسم مستخدم على أنه اسم الطفل.
- **Impact:** فقدان ملاحظات وسوء نسبتها.
- **Recommended solution:** توحيد نموذج الملاحظة وربط الطفل صراحة واستخدام مسار حفظ واحد.

### ISSUE-031 — صفحة التقارير منفصلة عن API التقارير

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `frontend/src/pages/reports/ReportsPage.jsx`؛ `backend/routes/reports.js`
- **Exact line numbers:** `ReportsPage.jsx:17–40,99–125`؛ `reports.js:159–217`
- **Relevant code snippet:**
  ```js
  if (reportType === "behavior") {
    setReportData(null);
    setReportMessage(S.reports.reportBehaviorUnavailable);
    return;
  }
  ```
- **Explanation:** تقارير الصفحة تُحسب محليًا، ولا تُحفظ عبر `/api/reports`. تقرير السلوك معطل صراحة.
- **Expected behavior:** توضيح الفرق بين عرض إحصائي مؤقت وتقرير محفوظ، وتنفيذ الخيارات المعروضة أو تعطيلها بوضوح.
- **Actual behavior:** لا يُنشأ تقرير DB ولا يعمل مسار إشعار التقرير من هذه الشاشة.
- **Impact:** ميزة جزئية وإمكان الاعتماد على بيانات حضور محلية غير مؤكدة.
- **Recommended solution:** ربط التقارير الدائمة بالخادم، وتحديد نطاق تقرير السلوك، وإظهار مصدر البيانات وحالة الحفظ.

### ISSUE-032 — اختيار الطفل والمعلم في بعض الشاشات غير صحيح

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `frontend/src/pages/messages/MessagesPage.jsx`؛ `frontend/src/pages/children/MyChildPage.jsx`
- **Exact line numbers:** `MessagesPage.jsx:702–724,805–815`؛ `MyChildPage.jsx:151–155,420–429`
- **Relevant code snippet:**
  ```js
  user.childIds?.includes(
    c.id
  )
  ```
  ```js
  const teacher = teachersList[0];
  ```
- **Explanation:** صفحة الرسائل تعتمد `user.childIds` غير المعاد للأدوار الإدارية، وواجهة الولي تستخدم الطفل الأول للمحادثة، وصفحة أطفالي تستخدم المعلم الأول لجميع الأطفال.
- **Expected behavior:** اختيار العلاقات بحسب معرف الطفل والشعبة والمعلم.
- **Actual behavior:** صفحة محادثات فارغة لبعض الأدوار، ومحادثة أو معلومات معلم غير صحيحة للأسر متعددة الأطفال.
- **Impact:** التواصل مع الجهة الخطأ أو تعذر التواصل.
- **Recommended solution:** استخدام معرفات العلاقات بدل ترتيب القوائم، وربط المحادثة بالطفل المختار فعليًا.

### ISSUE-033 — إعدادات الإشعارات واللغة لا تغير إعدادات النظام

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `frontend/src/pages/settings/SettingsPage.jsx`
- **Exact line numbers:** `110–113`, `284–294`
- **Relevant code snippet:**
  ```js
  const [notifications, setNotifications] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(false);
  ```
- **Explanation:** الإعدادات محلية، ومحدد اللغة بلا معالج تغيير يربطه بالنظام.
- **Expected behavior:** حفظ الخيارات وتطبيقها، أو توضيح عدم توفر الميزة.
- **Actual behavior:** التغييرات لا تستمر ولا تتحكم بإرسال الإشعارات أو لغة الواجهة.
- **Impact:** توقعات مستخدم غير صحيحة.
- **Recommended solution:** ربط الخيارات المدعومة بخدمة إعدادات، وإزالة أو تعطيل الخيارات غير المنفذة.

### ISSUE-034 — معالجة الأخطاء غير موحدة وتغيّر دلالات HTTP

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/routes/auth.js`؛ `backend/routes/users.js`؛ `backend/routes/messages.js`
- **Exact line numbers:** `auth.js:18–20`؛ `users.js:84–115,190–196`؛ `messages.js:280–281`
- **Relevant code snippet:**
  ```js
  error.status = 401;
  ```
  ```js
  res.status(500).json({ message: 'Server error' });
  ```
- **Explanation:** بعض المسارات تحوّل كل الأخطاء إلى `401` أو `500` وتتجاوز المعالج المركزي.
- **Expected behavior:** فصل أخطاء الإدخال والصلاحيات والتعارض عن أعطال الخادم.
- **Actual behavior:** قد يُعرض عطل DB كخطأ دخول، أو خطأ تحقق كعطل خادم؛ وقد تنكشف رسالة داخلية بعد تصنيفها `401`.
- **Impact:** تشخيص خاطئ، وإدارة جلسات وتجربة مستخدم غير متسقتين.
- **Recommended solution:** توحيد `next(error)` وأكواد الأخطاء العامة، وعدم تغيير الحالة دون تصنيف السبب.

### ISSUE-035 — اختيار قاعدة التطوير ورسائل التشغيل قد يكونان مضللين

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/config/database.js`؛ `backend/server.js`
- **Exact line numbers:** `database.js:5–17,24–27,45–50`؛ `server.js:60–62`
- **Relevant code snippet:**
  ```js
  const useSQLite = isDevelopment && (!process.env.DB_HOST || process.env.DB_HOST === '127.0.0.1');
  ```
- **Explanation:** عنوان MySQL محلي شائع يتحول إلى اختيار SQLite في development، ثم تظهر رسالة اتصال MySQL. كما أن SQL logging مفعل في هذا الوضع.
- **Expected behavior:** اختيار محرك صريح وسجلات صحيحة لا تكشف بيانات حساسة.
- **Actual behavior:** قد يعمل المطور على ملف SQLite دون أن ينتبه، وتُطبع استعلامات قد تحتوي بيانات شخصية.
- **Impact:** اختلاف بيئات العمل وإرباك التشخيص واحتمال كشف بيانات في السجلات.
- **Recommended solution:** استخدام إعداد `DB_DIALECT` صريح، وتسجيل المحرك الحقيقي، وضبط logging وتنقيح البيانات الحساسة.

### ISSUE-036 — التحقق من الملفات ومعالجة أخطاء الرفع غير مكتملين

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/middleware/upload.js`؛ `frontend/src/services/api.js`
- **Exact line numbers:** `upload.js:35–43`؛ `api.js:89–104`
- **Relevant code snippet:**
  ```js
  if (allowedExtensions.test(ext)) {
    cb(null, true);
  }
  ```
- **Explanation:** قبول الملف يعتمد الامتداد فقط، و`api.upload` لا يستخدم نفس معالجة `401/403` وأحداث المصادقة في `apiFetch`.
- **Expected behavior:** تحقق مناسب لنوع الملف ومعالجة موحدة لحالة الجلسة.
- **Actual behavior:** يمكن قبول محتوى لا يطابق الامتداد، وتختلف استجابة الواجهة لفشل المصادقة أثناء الرفع.
- **Impact:** ملفات غير صالحة وتجربة جلسة غير متسقة؛ لا يثبت ذلك وحده تنفيذ ملفات مرفوعة.
- **Recommended solution:** التحقق من توقيع المحتوى ونوعه، وتوحيد معالجة استجابات الرفع مع عميل API الأساسي.

### ISSUE-037 — مسار إنشاء المعلم لا يستوفي حقل المؤهل في `FR-05`

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/services/UserService.js`؛ `backend/models/Teacher.js`
- **Exact line numbers:** `UserService.js:9–26,73–83`؛ `Teacher.js:35–37`
- **Relevant code snippet:**
  ```js
  T_Number: nationalId,
  Role: 'Teacher'
  ```
- **Explanation:** الإنشاء يتحقق من الاسم والهاتف والهوية، لكنه لا يجمع أو يحفظ المؤهل المطلوب. وجود `specialty` في تعديل المعلم لا يثبت أنه بديل موثق للمؤهل.
- **Expected behavior:** جمع وحفظ المؤهل عند إنشاء المعلم وفق `FR-05`.
- **Actual behavior:** يُنشأ ملف المعلم دون هذا الحقل.
- **Impact:** امتثال جزئي وسجل وظيفي ناقص.
- **Recommended solution:** تحديد تمثيل المؤهل وإضافته إلى نموذج الإنشاء والتحقق والخدمة والمخطط.

### ISSUE-038 — عدم توحيد نطاق الحصص وتفسير الوقت واليوم

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/routes/sessions.js`؛ `backend/routes/teachers.js`
- **Exact line numbers:** `sessions.js:119–124,211–249,309–312`؛ `teachers.js:220–241`
- **Relevant code snippet:**
  ```js
  if (!otherParsed) continue;
  ```
  ```js
  where: { teacher_PersonID: teacherId },
  ```
- **Explanation:** جدول المعلم يختلف في نطاقه عن قائمة الحصص، وفحص التعارض يتجاهل الحصص ذات صيغة الوقت غير المقبولة، ويُحدّث `Date/day` بصورة مستقلة.
- **Expected behavior:** نطاق واحد وتفسير موحد للوقت واشتقاق اليوم من التاريخ.
- **Actual behavior:** قد تختفي حصص من الجدول، وتُهمل أخرى في التعارض، ويختلف اليوم عن التاريخ.
- **Impact:** جداول غير موثوقة.
- **Recommended solution:** توحيد خدمة نطاق الحصص وتطبيع الوقت، واشتقاق اليوم خادميًا. هذه ميزة موجودة بالكود لكنها خارج نطاق SRS المتفق عليه.

### ISSUE-039 — نصوص إشعارات الغياب والتأخر تالفة الترميز

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/routes/attendance.js`
- **Exact line numbers:** `526–533`
- **Relevant code snippet:**
  ```js
  title: statusKey === 'Absent' ? 'طھط³ط¬ظٹظ„ ط؛ظٹط§ط¨' : 'طھط³ط¬ظٹظ„ طھط£ط®ط±',
  ```
- **Explanation:** النص التالف محفوظ في المصدر نفسه.
- **Expected behavior:** عنوان ومحتوى عربيان مقروءان.
- **Actual behavior:** يُرسل النص المشوه إلى ولي الأمر.
- **Impact:** تعذر فهم التنبيه الأساسي.
- **Recommended solution:** تصحيح النصوص إلى UTF-8 سليم وتوحيد مصادر النصوص المحلية.

---

## ثالثًا: الملاحظات منخفضة الخطورة

### ISSUE-040 — خيار «تذكرني» لا يؤثر في استمرار الجلسة

- **Severity:** Low
- **Status:** Confirmed
- **Exact file path:** `frontend/src/login.jsx`؛ `frontend/src/context/UserContext.jsx`
- **Exact line numbers:** `login.jsx:12,257–263`؛ `UserContext.jsx:52–56`
- **Relevant code snippet:**
  ```js
  localStorage.setItem("auth_token", data.token);
  ```
- **Explanation:** قيمة checkbox لا تدخل منطق تخزين الجلسة.
- **Expected behavior:** تطبيق المعنى المعروض للمستخدم أو إزالة الخيار.
- **Actual behavior:** يُخزن التوكن دائمًا في `localStorage`.
- **Impact:** سلوك مخالف لتوقع المستخدم، خصوصًا على جهاز مشترك.
- **Recommended solution:** تعريف سياسة استمرار الجلسة وربط الخيار بها.

### ISSUE-041 — توثيق API قديم ويتضمن مسارًا غير موجود

- **Severity:** Low
- **Status:** Confirmed
- **Exact file path:** `backend/README.md`؛ `backend/routes/auth.js`؛ `backend/services/AuthService.js`
- **Exact line numbers:** `README.md:67–75`؛ `auth.js:1–53`؛ `AuthService.js:16–46`
- **Relevant code snippet:**
  ```text
  POST /api/auth/register
  ```
- **Explanation:** التوثيق يذكر تسجيل مستخدم عام ومنفذًا افتراضيًا لا يطابق الخادم الحالي. توجد خدمة register غير مربوطة بمسار.
- **Expected behavior:** توثيق مطابق للعقود المتاحة فعليًا.
- **Actual behavior:** قد يتبع المطور تعليمات لا تعمل.
- **Impact:** إرباك التكامل والصيانة.
- **Recommended solution:** تحديث التوثيق وإزالة الكود غير المستخدم أو توضيح غرضه دون كشفه تلقائيًا كمسار جديد.

### ISSUE-042 — حماية التنقل حسب الدور غير مركزية

- **Severity:** Low
- **Status:** Confirmed
- **Exact file path:** `frontend/src/App.js`؛ `frontend/src/components/Sidebar.jsx`
- **Exact line numbers:** `App.js:51–65,163–261`؛ `Sidebar.jsx:27–266`
- **Relevant code snippet:**
  ```js
  if (activePage === "classes") {
  ```
- **Explanation:** بعض الصفحات تعتمد إخفاء الرابط في Sidebar، بينما الحراسة الصريحة في App غير شاملة.
- **Expected behavior:** فحص موحد للدور قبل عرض كل صفحة.
- **Actual behavior:** يمكن لمسار تنقل داخلي غير مضبوط عرض صفحة غير مناسبة للدور.
- **Impact:** عدم اتساق الواجهة؛ لا يثبت وحده تجاوز صلاحيات الكتابة المحمية في الخادم.
- **Recommended solution:** اعتماد جدول صلاحيات صفحات مركزي، مع استمرار الحماية الخادمية المستقلة.

---

## رابعًا: ملاحظات إضافية على البنية والقيود

### ISSUE-043 — تعطيل التحقق من شهادة اتصال قاعدة البيانات عند تفعيل SSL

- **Severity:** High
- **Status:** Confirmed
- **Exact file path:** `backend/config/database.js`
- **Exact line numbers:** `34–39`
- **Relevant code snippet:**
  ```js
  ssl: {
    require: true,
    rejectUnauthorized: false
  }
  ```
- **Explanation:** عند تفعيل `DB_SSL` يُطلب الاتصال المشفر مع تعطيل التحقق من موثوقية الشهادة.
- **Expected behavior:** التحقق من شهادة الخادم باستخدام سلسلة ثقة صحيحة.
- **Actual behavior:** الإعداد يقبل شهادة غير موثوقة؛ تفعيله في بيئة النشر غير متحقق.
- **Impact:** ضعف التحقق من هوية خادم قاعدة البيانات.
- **Recommended solution:** تفعيل التحقق وتوفير CA موثوقة وفق إعدادات موفر قاعدة البيانات.

### ISSUE-044 — مسار حذف الطفل غير متوافق مع الواجهة والعلاقات الإلزامية

- **Severity:** Medium
- **Status:** Confirmed
- **Exact file path:** `backend/services/ChildService.js`؛ `frontend/src/pages/children/ChildrenList.jsx`؛ `backend/routes/parents.js`
- **Exact line numbers:** `ChildService.js:163–173`؛ `ChildrenList.jsx:84–90`؛ `parents.js:176–197`
- **Relevant code snippet:**
  ```js
  if (attendanceCount > 0 || reportCount > 0 || guardianLinkCount > 0 || healthLinkCount > 0) {
  ```
- **Explanation:** أي رابط ولي يمنع الحذف، بينما الواجهة تغلق التأكيد دون انتظار النتيجة. وفي المقابل يمكن فك آخر رابط ولي دون حماية حد العلاقة الأدنى.
- **Expected behavior:** سياسة حذف/أرشفة معلنة تحافظ على الارتباطات الإلزامية وتوضح سبب الرفض.
- **Actual behavior:** الحذف مرفوض لمعظم الأطفال الحقيقيين، ويمكن ترك طفل بلا ولي عبر مسار فك الربط.
- **Impact:** صعوبة تصحيح السجلات وعدم اتساق دورة حياة الطفل.
- **Recommended solution:** اعتماد سياسة أرشفة أو حذف موثقة، ومنع فك آخر ولي إذا كان وجوده إلزاميًا، وانتظار نتيجة العملية في الواجهة.

### ISSUE-045 — التفرد العالمي لاسم الشعبة والمستوى قد يكون أوسع من المطلوب

- **Severity:** Medium
- **Status:** Potential
- **Exact file path:** `backend/models/Section.js`
- **Exact line numbers:** `10–19`
- **Relevant code snippet:**
  ```js
  Name_level: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  ```
- **Explanation:** يُمنع تكرار المستوى في أي صف آخر. لم يثبت من المرجع الأساسي اشتراط تفرد المستوى عالميًا.
- **Expected behavior:** نطاق تفرد معتمد صراحة ومتوافق مع نموذج الصف والشعبة.
- **Actual behavior:** تكرار الاسم أو المستوى في صف مختلف يُرفض.
- **Impact:** قد يمنع تكوينًا مشروعًا، لكن اعتباره مخالفة نهائية يحتاج حسم المتطلب.
- **Recommended solution:** توثيق نطاق التفرد أولًا، ثم تعديل القيود عند الحاجة؛ لا يُفترض تلقائيًا أن القيد المركب هو المطلوب.

### ISSUE-046 — احتمال إسناد المعلم لشعبتين عند الطلبات المتزامنة

- **Severity:** Medium
- **Status:** Potential
- **Exact file path:** `backend/routes/sections.js`؛ `backend/models/Section.js`
- **Exact line numbers:** `sections.js:31–51,165–171`؛ `Section.js:35–41`
- **Relevant code snippet:**
  ```js
  const existing = await Section.findOne({ where });
  ```
- **Explanation:** فحص الإسناد منفصل عن الكتابة، ولا يعرّف الموديل قيدًا فريدًا على `assigned_teacher_id`.
- **Expected behavior:** ضمان شعبة واحدة للمعلم وفق `FR-07` حتى تحت التزامن.
- **Actual behavior:** المسار التسلسلي محمي، لكن طلبين متزامنين قد يجتازان الفحص إذا لم تكن القاعدة الفعلية تضيف قيدًا آخر.
- **Impact:** تناقض الإسناد؛ بعض الخدمات تستخدم `Section.findOne` فتتعامل مع شعبة واحدة فقط.
- **Recommended solution:** قيد DB مناسب بعد فحص البيانات الحالية، مع معالجة تعارض واضحة واختبار تزامن.

---

# 1. Executive summary — الملخص التنفيذي

المشروع يحتوي على بنية فعلية لـ `React → API → Services/Routes → Sequelize → Database`، وليس واجهة عرض فقط. توجد مصادقة وصلاحيات ومعاملات وقواعد وصول منفذة.

لكن **وجود المسارات لا يساوي اكتمال التدفق**. أبرز العوائق:

- كشف بيانات عبر الرسائل وقائمة الأهالي واستجابات الطفل.
- عدم فرض شروط القبول والسعة وبعض صلاحيات التوزيع في جميع المسارات.
- انقطاع المعلومات الصحية بين التسجيل وملف الطفل.
- شاشات تعرض نجاحًا أو حالة غير محفوظة فعليًا.
- اختلاف مخطط قاعدة البيانات حسب طريقة إعدادها.
- نقص متطلبات قفل الحساب والنسخ الاحتياطي اليومي.

**تقييم الجاهزية:** مناسب لاستكمال التطوير والاختبار المعزول، وليس لاعتماد تشغيل فعلي ببيانات أطفال قبل الإصلاح والتحقق.

---

# 2. Total number of issues by severity — عدد الملاحظات

| Severity | العدد |
|---|---:|
| Critical | 0 |
| High | 21 |
| Medium | 22 |
| Low | 3 |
| **الإجمالي** | **46** |

| Status | العدد |
|---|---:|
| Confirmed | 44 |
| Potential | 2 |
| **الإجمالي** | **46** |

بنود الاختبار التالية ليست عيوبًا إضافية مؤكدة، ولذلك لم تُضف إلى العدد.

لم يُستخدم تصنيف `Critical` لأن الأدلة الحالية لا تبرر الجزم بذلك دون تضخيم، رغم أهمية مشكلات الخصوصية والصحة.

---

# 3. Fully working features supported by evidence — المسارات المكتملة بحسب القراءة

المقصود هنا اكتمال المسار المحدد في الكود، **وليس شهادة نجاح اختبار تشغيل لم يُنفذ**.

| الميزة المحددة | دليل التنفيذ | حدود الاستنتاج |
|---|---|---|
| التحقق من بيانات الدخول ومقارنة كلمة المرور | `backend/services/AuthService.js:48–69` | قفل الحساب ناقص |
| التحقق من التوكن واستعادة المستخدم من الخادم | `backend/middleware/auth.js:41–64`؛ `frontend/src/context/UserContext.jsx:13–41` | استمرارية إبطال الخروج ناقصة |
| منع الكتابة حسب الدور على مسارات الصفوف والشعب | `backend/routes/sections.js:112,148,185`؛ `backend/routes/classes.js:55,71,96` | لا يغطي تجاوز التوزيع عبر مسارات الطفل |
| تقييد قائمة الأطفال للولي بأطفاله وللمعلم بشعبته | `backend/services/ChildService.js:10–24` | الحقول المعادة للمعلم أوسع من المسموح |
| إنشاء الحساب والولي والطفل والروابط أثناء الاعتماد داخل transaction | `backend/routes/registrationRequests.js:230–389` | خريطة البيانات ومنع التكرار ناقصان |
| رفض إسناد معلم مشغول في الطلبات التسلسلية | `backend/routes/sections.js:31–51` | التزامن يحتاج قيد DB واختبارًا |
| تحديث `Person.Name` عند تعديل أسماء الطفل | `backend/services/ChildService.js:128–140` | يلزم تضييق حقول التعديل |
| منع تعديل حضور دور آخر وتسجيل الحضور بحسب الدور | `backend/routes/attendance.js:495–524,564–576` | استرجاع سجل المعلم للتحرير معيب |
| التحقق من مدة الحصة وساعات العمل والتعارض للصيغ المقبولة | `backend/routes/sessions.js:211–253` | توجد اختلافات للصيغ القديمة |
| حماية تنزيل الملفات بالمصادقة وفحص الوصول | `backend/middleware/uploadsAccess.js`؛ `backend/server.js` | فحص محتوى الملف عند الرفع ناقص |

وجود ملفات الاختبارات في المشروع يدعم قابلية التحقق لاحقًا، لكنه لا يثبت نجاحها في هذه المراجعة.

---

# 4. Partially implemented features — الميزات المنفذة جزئيًا

| الميزة | الجزء الموجود | الجزء غير المكتمل |
|---|---|---|
| تسجيل الأطفال | نموذج وAPI واعتماد ومعاملة إنشاء | التحقق الخادمي، منع التكرار، نقل الصحة، إشعار الرفض |
| إضافة طفل لولي موجود | نموذج إنشاء ومسار ربط | ذرية العملية وصلاحيات السكرتير |
| توزيع الأطفال | API وواجهة توزيع | السعة والتسجيل السابق وتحديث القوائم |
| إدارة الأهالي | قراءة وإنشاء وتعديل وربط | استجابة الإنشاء والحالة والحقول المعروضة |
| صحة الطفل | موديل ومسارا قراءة وكتابة | ربط الواجهة والتسجيل والحفظ الذري |
| مراسلات الأطفال | حفظ الرسالة وحل المستلم | هوية المحادثة والتوقيت واختيار الطفل |
| الحضور | حفظ واسترجاع ونطاق وصول | فصل السجل الفعال عن سجل التحرير واتساق الحالة المحلية |
| الملاحظات | CRUD مستقل | دمجه مع ملاحظات ملف الطفل وربطه بالطفل |
| التقارير | API وتقارير عرض محلية | ربط الشاشة بالتقارير المحفوظة وتقرير السلوك |
| الإعدادات | واجهة وتغيير كلمة المرور | تطبيق خيارات اللغة والإشعارات |
| إنشاء المعلم | حساب وملف وتوليد بيانات دخول | المؤهل المطلوب |
| إدارة قاعدة البيانات | موديلات وSQL وسكربتات تعديل | مسار ترحيل موحد موثوق |

---

# 5. Missing features — الميزات الناقصة

## متطلبات صريحة غير مكتملة

1. قفل الحساب بعد خمس محاولات فاشلة لمدة 15 دقيقة — `NFR-02`.
2. آلية مثبتة للنسخ التلقائي كل 24 ساعة — `NFR-04`.
3. تحقق خادمي شامل لشروط إضافة الطفل — `FR-03`.
4. ضمان السعة ومنع التسجيل في شعبة ثانية عبر جميع المسارات — `FR-08`.
5. إسقاط الحقول حسب دور المعلم — `FR-10`.
6. جمع المؤهل عند إنشاء المعلم — `FR-05`.
7. إشعار رفض يصل كذلك للمتقدم الذي لم يُنشأ له حساب — `FR-02`.

## وظائف ظاهرة في المنتج لكنها غير موصولة بالكامل

- عرض وتحرير صحة الطفل من الواجهة.
- حفظ ملاحظات ملف الطفل.
- حفظ التقارير من صفحة التقارير.
- تقرير السلوك.
- إيقاف ولي الأمر فعليًا.
- تطبيق اللغة وتفضيلات الإشعارات.

هذه المجموعة الثانية ملاحظات على صدق الوظيفة المعروضة واتساق التنفيذ؛ ليست كلها متطلبات SRS مستقلة.

---

# 6. Frontend and Backend integration status — حالة التكامل

| التدفق | UI → API | API → DB | التقييم |
|---|---|---|---|
| الدخول | متصل | متصل | يعمل أساسه؛ القفل وRemember me ناقصان |
| التسجيل العام | متصل | متصل | الواجهة قد تعرض نجاحًا عند الفشل |
| اعتماد الطلب | متصل | transaction موجودة | بيانات صحية وعائلية لا تنتقل |
| إضافة طفل | متصل | متصل | الربط بولي الأمر منفصل وقابل للفشل |
| إضافة ولي | متصل | الإنشاء موجود | الاستجابة تستخدم مفتاحًا خاطئًا |
| الصفوف والشعب | متصل | متصل | علاقة وسعة واتساق نقل ناقصة |
| توزيع طفل | متصل | متصل | لا تُحدّث جميع قوائم الواجهة |
| صحة الطفل | غير موصول بالصفحة | API موجود | انقطاع تكامل |
| رسائل الأطفال | متصل | الرسالة محفوظة | عقد `childId` غير متوافق |
| الحضور | متصل | حفظ بحسب الدور | حالة محلية وسجل فعال غير متوافقين |
| ملاحظات الطفل | state محلي | لا يصل لمسار الحفظ | غير مكتمل |
| التقارير | حساب محلي | API مستقل | غير متكامل |
| الإعدادات العامة | state محلي | غير موصول | شكلي في الخيارات المذكورة |
| رفع الملفات | متصل | تخزين ملفات | معالجة مصادقة مختلفة عن باقي API |

**ملاحظتان مهمتان:**

- `type="email"` في شاشة الدخول يتوافق مع `FR-01` الذي يطلب البريد، لكنه يمنع استخدام أسماء دخول غير بريدية يقبلها الخادم. هذا اختلاف عقد/توثيق، وليس مخالفة مؤكدة لـ `FR-01`.
- لم يثبت أن غياب endpoint منفصل مثل `assign-teacher` عيب؛ تنفيذ الإسناد عبر `PUT /sections/:id` مقبول متى حقق القواعد المطلوبة.

---

# 7. Role and permission comparison table — مقارنة الأدوار والصلاحيات

| العملية | المطلوب الموثق | التنفيذ الحالي | النتيجة |
|---|---|---|---|
| الدخول | الأدوار الأربعة | مدعوم | متوافق أساسًا |
| اعتماد/رفض التسجيل | Admin / Secretary | مسموح لهما | دورة الحالة والإشعار ناقصتان |
| إضافة طفل لولي موجود | Admin / Secretary | إنشاء الطفل مسموح؛ الربط Admin فقط | غير متوافق للسكرتير |
| إنشاء معلم | Admin | عبر `/api/users` | متوافق في الدور، ناقص المؤهل |
| إنشاء صف وشعبة | Admin | محمي | العلاقة لا تطابق `FR-06` |
| إسناد المعلم | Admin | محمي مع فحص إسناد سابق | التزامن يحتاج حماية |
| تسجيل طفل في شعبة | Admin فقط | المسار المخصص Admin؛ المسار العام يتيح كتابة الحقول للسكرتير | قابل للتجاوز |
| عرض أطفال الشعبة | Teacher لشعبته؛ Admin/Secretary للجميع | تقييد أساسي موجود | تسرب عبر قائمة الأهالي |
| تفاصيل الطفل للمعلم | اسم، ميلاد، صحة ذات صلة | حقول أوسع | غير متوافق |
| تفاصيل الطفل للولي | أطفاله فقط | تقييد أساسي موجود | يتأثر بسلامة روابط Guardian |
| تعديل ملكية Guardian | ليس ضمن تعديل الملف الشخصي | `userId` قابل للتمرير | خلل صلاحيات حقول |

**صلاحيات إضافية في التنفيذ وليست قواعد SRS مثبتة هنا:**

- حضور الأطفال: كتابة للمدير والمعلم؛ السكرتير للقراءة.
- إدارة الحصص والمواد: الكتابة للمدير.
- بعض بيانات المعلمين متاحة لمستخدمين مسجلين خارج ما تعرضه القوائم الجانبية؛ يلزم اعتماد سياسة حقول واضحة قبل اعتبار كل مشاركة منها مخالفة.

---

# 8. Requirements compliance matrix — مصفوفة الامتثال

## المتطلبات الوظيفية

| المتطلب | الحالة | الدليل/الفجوة |
|---|---|---|
| FR-01 — دخول بالبريد وكلمة المرور | متحقق أساسًا | مسار حقيقي؛ تصنيف الأخطاء يحتاج تحسينًا |
| FR-02 — طلب واعتماد/رفض وإشعار | جزئي | `ISSUE-019,026`؛ قناة رفض المتقدم الجديد ناقصة |
| FR-03 — إضافة طفل بالشروط والحقول المحددة | غير مستوفٍ | `ISSUE-007,009` |
| FR-04 — ربط وإعادة استخدام الولي دون تكرار | جزئي | `ISSUE-009,011` |
| FR-05 — إنشاء معلم ومؤهل وبيانات دخول وتغيير أولي | جزئي | إنشاء الحساب موجود؛ `ISSUE-037` |
| FR-06 — صف فريد وشعبة واحدة على الأكثر | غير مستوفٍ | `ISSUE-017` |
| FR-07 — معلم واحد للشعبة وشعبة واحدة للمعلم | جزئي | تسلسليًا مدعوم؛ `ISSUE-046` |
| FR-08 — توزيع Admin مع السعة ومنع التسجيل الآخر | غير مستوفٍ | `ISSUE-008` |
| FR-09 — نطاق مشاهدة الأطفال بحسب الشعبة | جزئي | المسار الأساسي مقيد؛ `ISSUE-002` |
| FR-10 — تقييد المعلومات بحسب الدور | غير مستوفٍ | `ISSUE-002,003,010` |

## المتطلبات غير الوظيفية

| المتطلب | الحالة | ما يلزم |
|---|---|---|
| NFR-01 — 95% من الطلبات ≤3 ثوانٍ مع 20 مستخدمًا | Needs Testing | اختبار تحميل ممثل للبيانات والتدفقات |
| NFR-02 — حماية كلمات المرور وقفل الحساب | جزئي | hashing موجود؛ قفل الحساب ناقص |
| NFR-03 — 80% من الأهالي يسجلون خلال أقل من 5 دقائق | Needs Testing | اختبار استخدام مع عينة من الأهالي |
| NFR-04 — 99% نجاح حفظ ونسخ كل 24 ساعة | غير مثبت بالكامل | قياس موثوقية الحفظ وإثبات النسخ والاستعادة |
| NFR-05 — توفر شهري 99% | Needs Testing | بيانات مراقبة تشغيل فعلية |

حجم connection pool لا يثبت بمفرده نجاح الأداء أو فشله؛ لا يمكن استنتاج `NFR-01` منه دون قياس.

## تعارضات الوثائق والفجوات التي تحتاج قرارًا

| الموضوع | الوثائق/التنفيذ | القرار المطلوب |
|---|---|---|
| الصف والشعبة | SRS يحدد شعبة واحدة على الأكثر؛ الوصف المنطقي والمخطط يعرضان تصورًا مختلفًا | اعتماد cardinality واحدة |
| الصحة | SRS يجعل إدخال الصحة اختياريًا؛ الوصف المنطقي يطلب سجلًا صحيًا إلزاميًا `1:1` | فصل اختيارية المحتوى عن إلزامية وجود السجل |
| Guardian–Child | المطلوب وجود ولي واحد على الأقل؛ الوصف المنطقي يذكر تعدد الأولياء وأنواع العلاقة | توثيق الحد الأدنى والتعدد؛ لا يوجد ما يبرر افتراض ولي واحد فقط |
| المعلم والمواد | الوصف المنطقي يذكر `M:N`؛ الكود يستخدم `subject_id` واحدًا | تحديد المصدر المعتمد لهذه العلاقة |
| حضور الطفل | الوصف المنطقي يربطه بالحصة؛ الكود يسجله يوميًا مرتبطًا بالصف والدور | اعتماد وحدة الحضور المطلوبة |
| رقم هوية الطفل | مذكور في الوصف المنطقي؛ لا يظهر كحقل في `Child` | تقرير إلزاميته وتمثيله |
| أنواع صلة القرابة | الوصف يذكر أب/أم/جد/عم؛ المسارات تستخدم غالبًا `Parent` | تحديد ضرورة جمع نوع العلاقة الفعلي |
| جداول المعلمين | خارج النطاق في SRS، لكنها موجودة في الكود | قبولها كتوسعة موثقة أو تأجيلها |
| README | مسارات وأدوار ومنفذ قديمة | تحديث توثيق التنفيذ |

لم تُعامل الاختلافات غير المحسومة في الوثائق كمتطلبات جديدة مفترضة.

---

# 9. Prioritized action plan — خطة الإصلاح المقترحة

## الأولوية الأولى: الخصوصية والمصادقة

- معالجة `replyTo` ونطاق الأهالي وحقول الطفل: `001–004`.
- استبدال كلمة المرور المشتقة من الهوية: `005`.
- تنفيذ قفل الحساب واستمرارية إبطال الجلسة: `006,018`.
- إزالة بقايا البيانات الحساسة من المتصفح: `014`.
- تصحيح التحقق من شهادة قاعدة البيانات عند استخدام SSL: `043`.

**معيار القبول:** اختبارات صلاحيات سلبية تثبت عدم وصول كل دور لصفوف وحقول ومراسلات غير مصرح بها.

## الأولوية الثانية: سلامة التسجيل والطفل

- توحيد التحقق الخادمي والربط والمعاملة: `007–011`.
- إصلاح النجاح الوهمي ودورة الطلب والإشعارات: `019,026`.
- فرض قواعد التوزيع واتساق الصف والشعبة: `008,017,020,046`.
- ربط الصحة بالواجهة وحفظها ذريًا: `010,025`.

**معيار القبول:** لا تظهر رسالة نجاح إلا بعد اكتمال العملية، ولا يبقى طفل بلا ارتباط مطلوب بسبب فشل جزئي.

## الأولوية الثالثة: قاعدة البيانات والاستعادة

- فحص القاعدة الحالية ثم migrations موحدة: `012`.
- نسخ يومي واختبار استعادة: `015`.
- عزل قواعد الاختبار: `016`.
- حسم قيود التفرد وسياسة الحذف: `044,045`.

**معيار القبول:** إنشاء بيئة جديدة وترقيتها واستعادتها بإجراءات موثقة وقابلة للتكرار.

## الأولوية الرابعة: تكامل الشاشات

- الرسائل والحضور والملاحظات والتقارير: `013,028–032`.
- تحديث البيانات التابعة بعد العمليات: `027`.
- الأهالي والإعدادات والمؤهل: `023,024,033,037`.

**معيار القبول:** تطابق الشاشة بعد الحفظ وبعد إعادة التحميل وعلى جلسة أخرى مخولة.

## الأولوية الخامسة: الاتساق والجودة

- الأخطاء والرفع والسجلات: `034–036`.
- الحصص والترميز وRemember me والتنقل والتوثيق: `038–042`.
- سياسة تغيير الأدوار والتغيير الإجباري: `021,022`.

هذه خطة مقترحة فقط؛ **لم يُنفذ أي بند منها**.

---

# 10. Items that require runtime or manual testing — ما يحتاج اختبارًا تشغيليًا أو يدويًا

| الاختبار | سبب الحاجة |
|---|---|
| استخراج مخطط قاعدة البيانات الحالية للقراءة فقط | تحديد migrations المطبقة وقيود FK وUnique الفعلية |
| اختبارات صلاحيات لكل دور | تأكيد الاستجابات والحقول المعادة في البيئة الحقيقية |
| اعتماد طلب جديد وطلب لولي موجود وطلب مكرر | التحقق من الهوية والذرية ومنع التكرار |
| فشل الشبكة أثناء إرسال التسجيل وربط الطفل | تأكيد عرض الخطأ وعدم ترك حالة جزئية |
| أعمار حدود القبول | اختبار قبل الحد وعنده وبعده، مع التواريخ غير الصحيحة |
| تسجيل آخر مقعد بطلبين متزامنين | قياس حماية السعة والتزامن بعد الإصلاح |
| إسناد معلم بطلبين متزامنين | التحقق من `ISSUE-046` وقيود القاعدة |
| مقارنة الصحة في الطلب والطفل والواجهة | التحقق من النقل ومن صلاحيات الحقول |
| محادثات طفل واحد ومتعدد الأطفال | التحقق من هوية المحادثة والاسترجاع واختيار الطرف |
| تسجيل حضور من المدير والمعلم لليوم نفسه | فصل العرض الفعال عن تحرير سجل الدور |
| حفظ حضور مع فشل بعض الطلبات | كشف السجلات المحلية الوهمية والنجاح الجزئي |
| تبديل حسابين على الجهاز نفسه ثم الخروج | فحص بقايا البيانات والعرض السابق للجلب |
| إعادة تشغيل الخادم وتعدد النسخ بعد Logout | التحقق من استمرار الإبطال |
| حفظ ملف بامتداد لا يطابق محتواه | التحقق من سياسة رفع الملفات بعد الإصلاح |
| الحذف وفك آخر ولي | تأكيد السياسة المعتمدة وقيود العلاقات |
| تحميل 20 مستخدمًا متزامنًا | قياس `NFR-01` |
| تجربة تسجيل مع أهالٍ فعليين | قياس `NFR-03` |
| استعادة نسخة احتياطية في بيئة معزولة | إثبات `NFR-04` |
| مراقبة التوفر لشهر | إثبات `NFR-05` |

**انتهت المراجعة. أتوقف هنا بانتظار موافقتك، دون إجراء أي تعديل أو إصلاح.**