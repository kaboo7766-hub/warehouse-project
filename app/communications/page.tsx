import { Megaphone, Send, ShieldCheck, BellRing, Clock3 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { publishAnnouncement } from "./actions";

const priorityLabel: Record<string,string> = { low:"منخفض", normal:"عادي", high:"مهم", urgent:"عاجل" };
const audienceLabel: Record<string,string> = { group_employees:"كل المجموعة", company_employees:"جميع موظفي الشركة", branch_employees:"موظفو الفرع", department_employees:"قسم محدد", all_suppliers:"جميع الموردين", selected_suppliers:"موردون محددون", partners:"الشركاء" };

export default async function CommunicationsPage({ searchParams }: { searchParams: Promise<{error?:string;sent?:string}> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <main className="admin-page"><section className="admin-panel"><h1>مركز الرسائل والتعاميم</h1><a href="/login">تسجيل الدخول</a></section></main>;

  const { data: membership } = await supabase.from("branch_memberships")
    .select("company_id,branch_id,role_key,companies(name),branches(name)")
    .eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
  if (!membership) return <main className="admin-page"><section className="admin-panel"><h1>مركز الرسائل والتعاميم</h1><p>لا يوجد فرع مرتبط بحسابك حالياً.</p><a href="/">العودة للرئيسية</a></section></main>;

  const { data: announcements, error } = await supabase.from("erp_announcements")
    .select("id,title,body,audience_type,priority,publish_at,author_user_id")
    .eq("company_id",membership.company_id).eq("status","published")
    .order("publish_at",{ascending:false}).limit(50);
  const canPublish = ["company_admin","branch_manager"].includes(membership.role_key);

  return <main className="admin-page communications-page">
    <header className="admin-header">
      <div><div className="eyebrow">الاتصال المؤسسي</div><h1>مركز الرسائل والتعاميم</h1><p>قناة رسمية لإعلانات الإدارة والتوجيهات ومتابعة ما تم نشره.</p></div>
      <a href="/">العودة إلى لوحة التحكم</a>
    </header>
    <section className="company-profile-banner"><div><Megaphone size={25}/><div><b>رسائل الإدارة</b><span>{(membership.companies as any)?.name || "الشركة"} · {(membership.branches as any)?.name || "الفرع"}</span></div></div><span className="profile-visibility"><ShieldCheck size={14}/> وصول حسب الصلاحيات</span></section>
    {params.sent ? <div className="notice"><BellRing size={19}/><div><b>تم نشر التعميم</b><p>أصبح متاحاً للجمهور المحدد وفق صلاحيات الشركة.</p></div></div> : null}
    {params.error ? <div className="form-error">{params.error==="permission" ? "ليس لديك صلاحية نشر التعميمات." : params.error==="validation" ? "راجع العنوان ونص الرسالة؛ العنوان 3 أحرف على الأقل." : "تعذر حفظ الرسالة. راجع الصلاحيات أو إعدادات قاعدة البيانات."}</div> : null}
    {canPublish ? <section className="admin-panel communication-compose">
      <div className="panel-title"><Send size={22}/><div><h2>إنشاء تعميم جديد</h2><p>النشر متاح لموظفي الشركة أو الفرع الحالي فقط في هذه المرحلة.</p></div></div>
      <form action={publishAnnouncement} className="admin-form">
        <label>عنوان الرسالة<input name="title" required minLength={3} maxLength={180} placeholder="مثال: تعليمات تنظيم العمل"/></label>
        <label>نص التعميم<textarea name="body" required minLength={5} rows={5} placeholder="اكتب رسالة الإدارة أو التعليمات هنا..."/></label>
        <div className="profile-fields-grid">
          <label>الجمهور<select name="audience" defaultValue="company_employees"><option value="company_employees">جميع موظفي الشركة</option><option value="branch_employees">موظفو الفرع الحالي</option></select></label>
          <label>الأهمية<select name="priority" defaultValue="normal"><option value="low">منخفض</option><option value="normal">عادي</option><option value="high">مهم</option><option value="urgent">عاجل</option></select></label>
        </div>
        <button type="submit"><Send size={16}/> نشر التعميم</button>
      </form>
    </section> : <section className="admin-panel"><p className="empty-state">يمكنك قراءة التعاميم المنشورة. صلاحية النشر مخصصة للإدارة المعتمدة.</p></section>}
    <section className="admin-panel communication-feed">
      <div className="panel-title"><BellRing size={22}/><div><h2>التعاميم المنشورة</h2><p>آخر الرسائل المسجلة على مستوى الشركة</p></div></div>
      {error ? <p className="form-error">تعذر تحميل التعاميم؛ تأكد من تطبيق تحديثات قاعدة البيانات.</p> : null}
      {!announcements?.length ? <p className="empty-state">لا توجد تعاميم منشورة حتى الآن.</p> : announcements.map((item:any)=><article className="announcement-card" key={item.id}>
        <div className="announcement-meta"><span>{audienceLabel[item.audience_type] || "جمهور محدد"}</span><span>{priorityLabel[item.priority] || "عادي"}</span><span><Clock3 size={13}/>{item.publish_at ? new Date(item.publish_at).toLocaleString("ar-EG") : "—"}</span></div>
        <h3>{item.title}</h3><p>{item.body}</p>
      </article>)}
    </section>
  </main>;
}
