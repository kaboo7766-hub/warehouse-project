import { redirect } from "next/navigation";
import { CheckCircle2, XCircle, Settings, Database, Building2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
export default async function SettingsPage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/login");
 const [{data:profile,error:profileError},{data:members,error:membersError},{data:isAdmin,error:adminError}] = await Promise.all([
  supabase.from("profiles").select("id,full_name,is_platform_admin").eq("id",user.id).maybeSingle(),
  supabase.from("branch_memberships").select("company_id,branch_id,role_key,is_active,companies(name),branches(name)").eq("user_id",user.id).eq("is_active",true),
  supabase.rpc("is_platform_admin")
 ]);
 const ok=(value:boolean)=>value?<CheckCircle2 color="#21804b"/>:<XCircle color="#b94a48"/>;
 const tests=[["اتصال Supabase",!profileError],["قراءة ملف المستخدم",!!profile],["قراءة عضوية الفرع",!membersError&&(members?.length??0)>0],["التحقق من صلاحية المنصة",!adminError]];
 return <main className="admin-page"><header className="admin-header"><div><span className="eyebrow">إعدادات النظام</span><h1>الإعدادات والاتصال</h1><p>فحص اتصال قاعدة البيانات وحالة حسابك والفرع المرتبط.</p></div><a href="/">العودة للوحة التحكم</a></header>
 <div className="admin-columns"><section className="admin-panel"><div className="panel-title"><Database/><div><h2>حالة الاتصال</h2><p>اختبارات قراءة فعلية من Supabase</p></div></div><div className="data-list">{tests.map(([label,state])=><div className="data-row" key={String(label)}><b>{label}</b>{ok(Boolean(state))}</div>)}</div><p className="empty-state">هذه اختبارات اتصال وقراءة؛ لا تنفذ أي تعديل على بياناتك.</p></section>
 <section className="admin-panel"><div className="panel-title"><ShieldCheck/><div><h2>حساب المستخدم</h2><p>بيانات الجلسة والصلاحيات</p></div></div><div className="data-list"><div className="data-row"><b>البريد</b><span>{user.email}</span></div><div className="data-row"><b>الاسم</b><span>{profile?.full_name||"—"}</span></div><div className="data-row"><b>مدير المنصة</b><span>{isAdmin?"نعم":"لا"}</span></div></div></section></div>
 <section className="admin-panel" style={{marginTop:18}}><div className="panel-title"><Building2/><div><h2>الشركات والفروع المرتبطة</h2><p>العضويات النشطة الحالية</p></div></div><div className="data-list">{(members??[]).map(m=><div className="data-row" key={m.branch_id}><div><b>{(m.companies as any)?.name} · {(m.branches as any)?.name}</b><small>الدور: {m.role_key}</small></div><span className="state-active">نشط</span></div>)}{!members?.length&&<p className="empty-state">لا توجد عضوية فرع نشطة.</p>}</div></section>
 <section className="admin-panel" style={{marginTop:18}}><div className="panel-title"><Settings/><div><h2>الوحدات المتاحة</h2><p>روابط الوحدات التي تم تجهيز واجهاتها</p></div></div><div className="data-list"><div className="data-row"><b>المخازن والأصناف</b><a href="/inventory">فتح الوحدة</a></div><div className="data-row"><b>التشغيل والسيارات والسائقون</b><a href="/operations">فتح الوحدة</a></div><div className="data-row"><b>الشركات والفروع</b><a href="/admin/organization">فتح الوحدة</a></div></div></section>
 </main>;
}
