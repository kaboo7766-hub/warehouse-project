import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
export default async function ReportsPage(){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect("/login");
 const {data:members}=await supabase.from("branch_memberships").select("branch_id,branches(name),companies(name)").eq("user_id",user.id).eq("is_active",true);
 const branch=members?.[0]; if(!branch) return <main className="admin-page"><h1>التقارير</h1><p>لا توجد عضوية فرع نشطة.</p><a href="/">الرئيسية</a></main>;
 const [{data:ops},{data:drivers},{data:vehicles},{data:movements}]=await Promise.all([
  supabase.from("daily_operations").select("trip_count,net_weight_ton,operation_date,status").eq("branch_id",branch.branch_id),
  supabase.from("drivers").select("id").eq("branch_id",branch.branch_id).eq("is_active",true),
  supabase.from("vehicles").select("id").eq("branch_id",branch.branch_id),
  supabase.from("stock_movements").select("movement_type,quantity,movement_date").eq("branch_id",branch.branch_id)
 ]);
 const approved=(ops??[]).filter(x=>x.status==="approved");
 const trips=approved.reduce((n,x)=>n+x.trip_count,0);
 const tons=approved.reduce((n,x)=>n+Number(x.net_weight_ton||0),0);
 const receipts=(movements??[]).filter(x=>x.movement_type==="receipt").reduce((n,x)=>n+Number(x.quantity),0);
 const issues=(movements??[]).filter(x=>x.movement_type==="issue").reduce((n,x)=>n+Number(x.quantity),0);
 return <main className="admin-page"><header className="admin-header"><div><span className="eyebrow">مركز التقارير</span><h1>تقارير التشغيل والمخازن</h1><p>{(branch.companies as any)?.name} · {(branch.branches as any)?.name}</p></div><a href="/">العودة للرئيسية</a></header><div className="metrics-grid"><article className="metric-card"><span>إجمالي النقلات المعتمدة</span><strong className="metric-value">{trips}</strong></article><article className="metric-card"><span>إجمالي الوزن بالطن</span><strong className="metric-value">{tons.toLocaleString("ar-EG")}</strong></article><article className="metric-card"><span>السائقون النشطون</span><strong className="metric-value">{drivers?.length??0}</strong></article><article className="metric-card"><span>السيارات المسجلة</span><strong className="metric-value">{vehicles?.length??0}</strong></article></div><section className="admin-panel" style={{marginTop:18}} id="quality"><h2>متابعة الجودة واكتمال بيانات التشغيل</h2><p className="empty-state">تعرض هذه الصفحة الأوزان المسجلة وحركة المخزون المتاحة حاليًا؛ إدارة فحوصات الجودة التفصيلية تحتاج إلى سجل جودة مستقل.</p><h2>ملخص حركة المخزون بالكميات</h2><div className="data-list"><div className="data-row"><b>إجمالي الاستلام</b><strong>{receipts.toLocaleString("ar-EG")}</strong></div><div className="data-row"><b>إجمالي الصرف</b><strong>{issues.toLocaleString("ar-EG")}</strong></div></div><p className="empty-state">الأرقام مبنية على السجلات المسجلة حالياً في قاعدة البيانات، وليست بيانات تجريبية.</p></section></main>;
}
