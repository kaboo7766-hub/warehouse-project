# إعداد Supabase والمرحلة الأولى
## 1. إنشاء مشروع Supabase
1. أنشئ مشروع PostgreSQL جديداً في حساب الشركة.
2. احتفظ بعنوان المشروع ومفتاح publishable/anon في إعدادات Vercel.
3. لا تضع service_role key في المتصفح أو GitHub أو أي متغير يبدأ بـ NEXT_PUBLIC.
4. في Authentication > URL Configuration اضبط Site URL على رابط التطبيق، وأضف https://YOUR-DOMAIN/auth/callback إلى Redirect URLs، وأضف localhost للتطوير.

## 2. متغيرات البيئة
انسخ .env.example إلى .env.local محلياً، ثم أضف NEXT_PUBLIC_SUPABASE_URL وNEXT_PUBLIC_SUPABASE_ANON_KEY. أضف القيم نفسها إلى Vercel Preview وProduction بعد إنشاء مشروع Supabase. لا ترفع .env.local إلى GitHub.

## 3. تطبيق قاعدة البيانات
نفّذ ملف supabase/migrations/202612040001_core_identity_organization.sql من Supabase SQL Editor أو استخدم Supabase CLI بعد ربط المشروع:
supabase link --project-ref YOUR_PROJECT_REF
supabase db push

## 4. أول مدير منصة
1. أنشئ أول مستخدم من Supabase Dashboard > Authentication > Users > Add user.
2. بعد إنشائه، انسخ UUID الخاص به.
3. نفّذ في SQL Editor بعد استبدال UUID:
update public.profiles set is_platform_admin = true where id = 'AUTH_USER_UUID';
4. سجّل الدخول؛ سيظهر له مسار إدارة الشركات والفروع.
5. لا تفعّل التسجيل العام. دعوات المستخدمين وإدارة الأدوار التفصيلية ستُضاف في المرحلة التالية بخدمة خادمية موثوقة، دون كشف service_role.

## 5. ما تتضمنه هذه المرحلة
- Supabase browser/server clients.
- تحديث الجلسة وحماية الصفحات الخاصة.
- تسجيل الدخول والخروج وcallback.
- جداول الشركات والفروع والملفات الشخصية وعضويات الفروع.
- أدوار وصلاحيات أولية وسياسات RLS.
- صفحة إدارة الشركات والفروع لمسؤول المنصة.

## 6. حدود التحقق
لم يتم ربط مشروع Supabase فعلي بعد ولم تُطبق migration على قاعدة حقيقية. لا تعتبر النظام جاهزاً للإنتاج قبل إعداد متغيرات البيئة، تطبيق migration، تشغيل الاختبارات والتحقق من عزل الفروع.

## 7) إضافة أول عضوية لفرع
بعد إنشاء الشركة والفرع من شاشة الإدارة، أضف المستخدم إلى الفرع من SQL Editor. استبدل القيم التالية بالمعرّفات الفعلية:
```sql
insert into public.branch_memberships(user_id, company_id, branch_id, role_key)
values (
  'AUTH_USER_UUID',
  'COMPANY_UUID',
  'BRANCH_UUID',
  'company_admin'
);
```
الأدوار المدعومة: company_admin, branch_manager, operations_officer, warehouse_manager, warehouse_keeper, fleet_officer, weighbridge_operator, quality_officer, accountant, auditor, viewer.
لا تمنح company_admin إلا لمسؤول موثوق. واجهة دعوة المستخدمين وتعيين الأدوار ستُبنى لاحقاً عبر خادم موثوق.


## 8. المرحلة الثانية: المخازن والأسطول والتشغيل اليومي
بعد نجاح المرحلة الأولى، نفّذ الملف التالي في SQL Editor:
`supabase/migrations/202612040002_inventory_fleet_operations.sql`

تضيف هذه المرحلة:
- دليل الأصناف والمخازن.
- حركات استلام وصرف وتسوية المخزون، مع رصيد محسوب من سجل الحركات.
- بيانات السائقين والسيارات.
- سجل التشغيل اليومي وربط كل حركة بفرع وسيارة وسائق.
- ملخص حضور السائقين وأعداد النقلات المعتمدة خلال الأسبوع والشهر.
- سياسات RLS لعزل بيانات الفروع والصلاحيات.

ملاحظات تشغيل مهمة:
- لا تسجل حركة مخزون أو تشغيل على أنها معتمدة إلا بعد مراجعتها.
- حركات المخزون سجل حركات غير قابل للتعديل من واجهة المستخدم؛ التصحيح يكون بحركة تسوية عكسية موثقة.
- ملخص الحضور والنقلات يعتمد على سجلات التشغيل ذات الحالة `approved` فقط.
- هذه Migration لقاعدة البيانات وليست إعلاناً عن اكتمال واجهات التشغيل. يجب بناء واجهات الإدخال والمراجعة والتقارير ثم اختبارها على حسابات بأدوار وفروع مختلفة قبل اعتماد النظام للإنتاج.
