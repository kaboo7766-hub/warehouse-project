import { redirect } from "next/navigation";
import { Building2, MapPin, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createBranch, createCompany } from "./actions";
export default async function OrganizationPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: isAdmin } = await supabase.rpc("is_platform_admin");
  if (!isAdmin) redirect("/");
  const [{ data: companies }, { data: branches }] = await Promise.all([
    supabase.from("companies").select("id,name,code,is_active,created_at").order("name"),
    supabase.from("branches").select("id,company_id,name,code,is_active,companies(name)").order("name"),
  ]);
  return <main className="admin-page">
    <header className="admin-header"><div><span className="eyebrow">الإدارة المركزية</span><h1>الشركات والفروع</h1><p>إدارة الهيكل التنظيمي الذي ترتبط به بيانات النظام.</p></div><a href="/">العودة للوحة التحكم</a></header>
    <div className="admin-columns">
      <section className="admin-panel"><div className="panel-title"><Building2/><div><h2>إضافة شركة</h2><p>إنشاء كيان الشركة الرئيسي</p></div></div>
        <form action={createCompany} className="admin-form"><label>اسم الشركة<input name="name" required minLength={2} placeholder="اسم الشركة"/></label><label>كود الشركة<input name="code" required minLength={2} maxLength={20} pattern="[A-Za-z0-9_-]+" placeholder="MAIN" dir="ltr"/></label><button type="submit"><Plus size={17}/> حفظ الشركة</button></form>
        <div className="data-list"><h3>الشركات المسجلة ({companies?.length ?? 0})</h3>
          {(companies ?? []).map(c=><div className="data-row" key={c.id}><div><b>{c.name}</b><small>{c.code}</small></div><span className={c.is_active?"state-active":"state-off"}>{c.is_active?"نشطة":"متوقفة"}</span></div>)}
          {!companies?.length && <p className="empty-state">لا توجد شركات بعد.</p>}</div>
      </section>
      <section className="admin-panel"><div className="panel-title"><MapPin/><div><h2>إضافة فرع</h2><p>ربط الفرع بإحدى الشركات</p></div></div>
        <form action={createBranch} className="admin-form"><label>الشركة التابعة<select name="company_id" required defaultValue=""><option value="" disabled>اختر الشركة</option>{(companies??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>اسم الفرع<input name="name" required minLength={2} placeholder="مثال: فرع ميناء دمياط"/></label><label>كود الفرع<input name="code" required minLength={2} maxLength={20} pattern="[A-Za-z0-9_-]+" placeholder="DAM-PORT" dir="ltr"/></label><button type="submit" disabled={!companies?.length}><Plus size={17}/> حفظ الفرع</button></form>
        <div className="data-list"><h3>الفروع المسجلة ({branches?.length??0})</h3>
          {(branches??[]).map(b=><div className="data-row" key={b.id}><div><b>{b.name}</b><small>{b.code} · {(b.companies as unknown as {name:string}|null)?.name ?? ""}</small></div><span className={b.is_active?"state-active":"state-off"}>{b.is_active?"نشط":"متوقف"}</span></div>)}
          {!branches?.length && <p className="empty-state">لا توجد فروع بعد.</p>}</div>
      </section>
    </div>
  </main>;
}