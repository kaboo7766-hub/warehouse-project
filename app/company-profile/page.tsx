import { redirect } from "next/navigation";
import { Building2, Contact, Globe, MapPin, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import CompanyProfileForm from "./company-profile-form";

export default async function CompanyProfilePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase.from("branch_memberships")
    .select("company_id,role_key,companies(id,name,description,phone,email,website,address,contact_person,logo_url)")
    .eq("user_id", user.id).eq("is_active", true);

  const companyId = memberships?.[0]?.company_id;
  if (!companyId) return <main className="admin-page"><header className="admin-header"><div><h1>ملف الشركة</h1><p>لا توجد شركة مرتبطة بحسابك.</p></div><a href="/">الرئيسية</a></header></main>;

  const { data: company, error } = await supabase.from("companies")
    .select("id,name,description,phone,email,website,address,contact_person,logo_url")
    .eq("id", companyId).single();
  if (error || !company) return <main className="admin-page"><h1>تعذر تحميل ملف الشركة</h1><a href="/">العودة للرئيسية</a></main>;

  const { data: platformAdmin } = await supabase.rpc("is_platform_admin");
  const canEdit = platformAdmin === true || memberships?.some(m => m.company_id === companyId && m.role_key === "company_admin");
  return <main className="admin-page">
    <header className="admin-header"><div><span className="eyebrow">هوية المنشأة</span><h1>ملف الشركة</h1><p>بيانات تعريفية ووسائل التواصل المشتركة مع جميع موظفي الشركة.</p></div><a href="/">العودة للوحة التحكم</a></header>
    <section className="company-profile-banner">
      <div><Building2 size={22}/><div><b>{company.name}</b><span>الملف التعريفي الرسمي للشركة</span></div></div>
      <span className="profile-visibility">ظاهر لموظفي الشركة</span>
    </section>
    <section className="admin-panel company-profile-panel">
      <div className="panel-title"><Contact/><div><h2>بيانات الشركة ومعلومات الاتصال</h2><p>{canEdit ? "يمكن لمدير الشركة تحديث البيانات التي يراها جميع الموظفين." : "عرض بيانات الشركة المشتركة."}</p></div></div>
      <CompanyProfileForm company={company} canEdit={canEdit}/>
    </section>
    <section className="company-contact-preview">
      {company.phone && <div><Phone size={17}/><span>{company.phone}</span></div>}
      {company.address && <div><MapPin size={17}/><span>{company.address}</span></div>}
      {company.website && <div><Globe size={17}/><a href={company.website} target="_blank" rel="noreferrer">{company.website}</a></div>}
    </section>
  </main>;
}
