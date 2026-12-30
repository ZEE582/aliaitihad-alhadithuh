# مصفوفة القرارات الـ42

> **WIP — 31 ديسمبر 2026:** حالات وأدلة الجدول أدناه سُجلت قبل آخر جولة قبول؛ بعضها يصف خطوات صارت مُختبرة وبعضها لا يزال ناقصًا. لا تُستخدم الأعداد أو عبارة «المتبقي الحرج» القديمة كخلاصة حالية. راجع [تسليم نقطة التوقف](WIP-HANDOFF-2026-12-31.md)، وأعِد تقييم القرارات الـ42 بندًا بندًا غدًا.

المصدر: `reference/KMS-Rebuild-Spec.md` §1. **Verified** إثبات بالاختبار المحدد لا اعتماد للنظام كاملًا؛ **Fixed** تطبيق دون تغطية قبول كافية؛ **Remaining** نقص معلوم؛ **Out of scope** قرار مستبعد. `B` = اختبارات `backend/rebuild/test/`، `UI` = مشاهدة فعلية في متصفح React، `API` = طلب فعلي. جرى اختبار MySQL 8.4.9 للمخطط والقيود والمعاملات؛ لا تعتبر الصفوف ذات الدليل الخادمي مختبرة بصريًا. تشغيل المجموعة الكاملة على MySQL موثق في التقرير بعد اكتمالها.

| # | الحالة | دليل التنفيذ/الاختبار وحدّه |
|---:|---|---|
| 1 | Verified | `schema.test.js`, `academics.test.js`: Enrollment مستقل عن Attendance. |
| 2 | Verified | `schema.test.js`, `identity.test.js`: Person/User/Child/Teacher/Guardian ورفض حساب الطفل. |
| 3 | Verified | `operations.test.js`: الملاحظة مرتبطة بطفل. |
| 4 | Verified | `operations.test.js`: المرسل والمستلم User وصلاحية الاطلاع. |
| 5 | Verified | `schema.test.js`: الطفل بلا سجل حضور صالح. |
| 6 | Verified | `operations.test.js`: فريد (طفل، يوم). |
| 7 | Verified | `operations.test.js`, `acceptance.test.js`: سجل المعلمة اليومي اختياري وفريد؛ UI: مدير حفظ سجل 2026-12-30 والمعلمة رأته. |
| 8 | Verified | `schema.test.js`: المفتاح الثلاثي للمواد، دون SubjectID/Curriculum/Level مستقل. |
| 9 | Verified | `academics.test.js`: تكرار أسبوعي ومنع التعارض؛ تدفق الجدول المرئي غير مختبر. |
| 10 | Verified | `academics.test.js`: قفل آخر مقعد وخفض السعة. |
| 11 | Verified | `schema.test.js`: ClassID مستقل. |
| 12 | Verified | `registration.test.js`, `schema.test.js`: وصلة M:N وRelationType وولي لازم. |
| 13 | Verified | `schema.test.js`: PersonID مستقل وNationalID فريد. |
| 14 | Verified | `identity.test.js`: معلمة/ولي في شخص وحساب واحد. |
| 15 | Verified | `registration.test.js`: سجل صحة وقوائم أمراض/حساسيات/مطاعيم. |
| 16 | Verified | `acceptance.test.js` واختبار API حي: معلمة ترى طفل صفها دون nationalId/guardians؛ لا اختبار صف ثانٍ حيًا. |
| 17 | Verified | `registration.test.js`, `acceptance.test.js`؛ UI: السكرتير اعتمد الطلب #1 فأنشئ الطفل ووليّه. |
| 18 | Verified | `acceptance.test.js`: رد غير مصرح به مرفوض. |
| 19 | Fixed | Teacher–Subject بالمخطط؛ فرض المدرسات جميعًا للمواد والحجز في `academics.js`، لا تدفق UI مثبت. |
| 20 | Verified | `schema.test.js`؛ API حي سابقًا؛ UI على MySQL 8.4.9: أنشئت سنة 2026-2027 وفصل First ويوم تقويم من النموذج بعد استبدال مدخل التاريخ بـDatePicker. |
| 21 | Verified | `academics.test.js`: تسجيل فعال واحد وتاريخ النقل. |
| 22 | Verified | `academics.test.js`؛ API حي: Homeroom الصف #1 للمعلمة #3، وعاد اسمها للطفل. تعيينها عبر UI غير متاح حتى الآن. |
| 23 | Fixed | تغيير الحالة إلى Inactive في API؛ لم يختبر مسار أرشفة جميع الكيانات بالمتصفح. |
| 24 | Verified | `identity.test.js`, `api.test.js`؛ UI: دخول الأدوار الأربعة وتغيير كلماتها الإلزامي. |
| 25 | Verified | `acceptance.test.js`؛ API حي: سجل التدقيق للسكرتير حجب عمليات الحسابات. عرض واجهته لم يفحص بالكامل. |
| 26 | Out of scope | القرار غير معتمد؛ `NFR-04.md`، لا نسخ آلي. |
| 27 | Verified | `operations.test.js`, `api.test.js`: الإشعارات والقراءة؛ UI إشعارات الأدوار ليست مختبرة كلها. |
| 28 | Verified | `operations.test.js`؛ UI/API حي: رسالة ولي الأمر للمعلمة عن الطفل #5 وصلت إلى `/messages` للطرفين. |
| 29 | Verified | `registration.test.js`: العمر والهوية والحقول والتواريخ/الصحة. |
| 30 | Verified | `registration.test.js` تنافس وrollback؛ UI اعتمد طلبًا حقيقيًا. |
| 31 | Verified | `academics.test.js`, `operations.test.js`: أيام دوام/عطلات؛ API حي: يوم 2026-12-30. إدخال تاريخ في نموذج السنة يحتاج إعادة اختبار. |
| 32 | Verified | `acceptance.test.js`؛ API حي: سكرتير `/users` و`/teacher-attendance` كلاهما 403؛ التنقل يخفيهما. |
| 33 | Verified | `identity.test.js` durable logout؛ مسح واجهة الحساب وتبديل الأدوار يحتاج اختبار متصفح. |
| 34 | Verified | `acceptance.test.js`: bytes/MIME/حدود وصلاحيات المرفقات. |
| 35 | Verified | `operations.test.js`: حاضر/غائب والعذر وإنذار 4 أيام؛ أزيل خيار «متأخر» من UI بعد كشفه في المتصفح، وإعادة فحصه مطلوبة. |
| 36 | Verified | `operations.test.js`: إنذار واحد/سلسلة وإعادة العد. |
| 37 | Verified | `acceptance.test.js` مصفوفة الأدوار؛ UI/API: المدير سجل حضور المعلمة، المعلمة عرضته دون زر تسجيل، السكرتير 403. تسجيل حضور الطفل في UI لم يثبت بعد. |
| 38 | Fixed | API ولي الأمر يعيد طفله وحضوره/صحة/رسائله؛ UI عرض الطفل ورسالة للمعلمة، ولم تختبر كل الصفحات والقيود المرئية. |
| 39 | Verified | `schema.test.js`, `academics.test.js`: FK وحفظ السجلات التاريخية. |
| 40 | Verified | `academics.test.js`: رفض عدم تطابق Level عند الحجز. |
| 41 | Verified | `schema.test.js`, `academics.test.js`: السنة والفصل ضمن الحصة الأسبوعية. |
| 42 | Verified | قاعدة `backend/data/kms-rebuild.sqlite` كانت فارغة قبل bootstrap؛ أُنشئت بيانات تجريبية فقط بعد إذن المستخدم. اختبارات `kms-test-*` مستقلة؛ لا ترحيل قديم. |

**المتبقي الحرج:** اختبار تفاعلي لكل تدفقات السنة/الفصل/التقويم، الصف/homeroom، المواد/الحصص، حضور الأطفال والعذر، الملاحظات، الأرشفة، والمرفقات والخروج/تبديل الدور. حالات Verified الخادمية لا تسد هذه الفجوة.
