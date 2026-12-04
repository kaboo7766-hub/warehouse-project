import { redirect } from "next/navigation";
import { Activity, Truck, Users, ClipboardList, Plus, CalendarDays } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { addDriver, addVehicle, addOperation } from "./actions";

export default async function OperationsPage() {
 const supabase = await createClient();
 const { data: { user } } = await supabase.auth.getUser();
 if (!user) redirect("/login");
 const { data: memberships } = await supabase.from("branch_memberships")
   .select("company_id,branch_id,role_key,companies(name),branches(name)")
   .eq("user_id",user.id).eq("is_active",true);
 const active = memberships?.[0];
 if (!active) return <main className="admin-page"><header className="admin-header"><div><h1>التشغيل والأسطول</h1><p>لا توجد عضوية فرع نشطة.</p></div><a href="/">الرئيسية</a></header></main>;
 const branchId = active.branch_id;
 const companyId = active.company_id;
 const [{data:drivers},{data:vehicles},{data:ops},{data:summary}] = await Promise.all([
  supabase.from("drivers").select("id,driver_code,full_name,phone,is_active").eq("branch_id",branchId).order("full_name"),
  supabase.from("vehicles").select("id,plate_no,vehicle_type,capacity_ton,status").eq("branch_id",branchId).order("plate_no"),
  supabase.from("daily_operations").select("id,operation_date,shift,trip_count,origin,destination,cargo_type,net_weight_ton,bill_of_lading_no,status,drivers(full_name,driver_code),vehicles(plate_no)").eq("branch_id",branchId).order("operation_date",{ascending:false}).limit(30),
  supabase.from("driver_operation_summary").select("driver_id,full_name,attendance_days,trips_this_week,trips_this_month").eq("branch_id",branchId)
 ]);
 const today = new Date().toISOString().slice(0,10);
 const todayTrips = (ops??[]).filter(o=>o.operation_date===today&&o.status==="approved").reduce((s,o)=>s+o.trip_count,0);
 return <main className="admin-page">
  <header className="admin-header"><div><span className="eyebrow">العمليات وإدارة الأسطول</span><h1>التشغيل اليومي والسيارات والسائقون</h1><p>{(active.companies as any)?.name} · {(active.branches as any)?.name}</p></div><a href="/">العودة للوحة التحكم</a></header>
  <div className="metrics-grid" style={{marginBottom:18}}>
   <article className="metric-card"><div className="metric-top">السائقون النشطون <Users/></div><strong className="metric-value">{(drivers??[]).filter(d=>d.is_active).length}</strong></article>
   <article className="metric-card"><div className="metric-top">السيارات <Truck/></div><strong className="metric-value">{(vehicles??[]).length}</strong></article>
   <article className="metric-card"><div className="metric-top">نقلات اليوم <Activity/></div><strong className="metric-value">{todayTrips}</strong></article>
   <article className="metric-card"><div className="metric-top">سجلات التشغيل <ClipboardList/></div><strong className="metric-value">{(ops??[]).length}</strong></article>
  </div>
  <div className="admin-columns">
   <section className="admin-panel" id="drivers"><div className="panel-title"><Users/><div><h2>إضافة سائق</h2><p>ملف السائقين التابعين للفرع</p></div></div>
    <form action={addDriver} className="admin-form"><input type="hidden" name="branch_id" value={branchId}/><label>كود السائق<input name="driver_code" required minLength={2} placeholder="DRV-001" dir="ltr"/></label><label>اسم السائق<input name="full_name" required minLength={3}/></label><label>رقم الهاتف<input name="phone" inputMode="tel" dir="ltr"/></label><button type="submit"><Plus size={16}/> حفظ السائق</button></form>
    <div className="data-list"><h3>السائقون ({drivers?.length??0})</h3>{(drivers??[]).map(d=><div className="data-row" key={d.id}><div><b>{d.full_name}</b><small>{d.driver_code} · {d.phone||"بدون هاتف"}</small></div><span className={d.is_active?"state-active":"state-off"}>{d.is_active?"نشط":"متوقف"}</span></div>)}{!drivers?.length&&<p className="empty-state">أضف أول سائق للبدء.</p>}</div>
   </section>
   <section className="admin-panel" id="vehicles"><div className="panel-title"><Truck/><div><h2>إضافة سيارة</h2><p>تعريف سيارات ومركبات الفرع</p></div></div>
    <form action={addVehicle} className="admin-form"><input type="hidden" name="branch_id" value={branchId}/><label>رقم اللوحة<input name="plate_no" required minLength={3}/></label><label>نوع المركبة<select name="vehicle_type"><option value="truck">شاحنة</option><option value="tractor">جرار</option><option value="trailer">مقطورة</option><option value="pickup">نصف نقل</option><option value="other">أخرى</option></select></label><label>الحمولة بالطن<input name="capacity_ton" type="number" min="0.1" step="0.1" placeholder="مثال 40"/></label><button type="submit"><Plus size={16}/> حفظ السيارة</button></form>
    <div className="data-list"><h3>السيارات ({vehicles?.length??0})</h3>{(vehicles??[]).map(v=><div className="data-row" key={v.id}><div><b>{v.plate_no}</b><small>{v.vehicle_type} · {v.capacity_ton??"—"} طن</small></div><span className="state-active">{v.status==="available"?"متاحة":v.status}</span></div>)}{!vehicles?.length&&<p className="empty-state">أضف أول سيارة للبدء.</p>}</div>
   </section>
  </div>
  <section className="admin-panel" style={{marginTop:18}} id="daily"><div className="panel-title"><ClipboardList/><div><h2>تسجيل التشغيل اليومي</h2><p>كل سجل معتمد يُحسب حضوراً للسائق ويضاف إلى عدد النقلات.</p></div></div>
   <form action={addOperation} className="admin-form inventory-movement-form"><input type="hidden" name="branch_id" value={branchId}/>
    <label>تاريخ التشغيل<input type="date" name="operation_date" defaultValue={today}/></label>
    <label>الوردية<select name="shift"><option value="day">نهاري</option><option value="night">ليلي</option></select></label>
    <label>السيارة<select name="vehicle_id" required defaultValue=""><option value="" disabled>اختر السيارة</option>{(vehicles??[]).filter(v=>v.status!=="inactive").map(v=><option key={v.id} value={v.id}>{v.plate_no}</option>)}</select></label>
    <label>السائق<select name="driver_id" required defaultValue=""><option value="" disabled>اختر السائق</option>{(drivers??[]).filter(d=>d.is_active).map(d=><option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label>
    <label>عدد النقلات<input type="number" name="trip_count" min="1" max="100" defaultValue="1" required/></label>
    <label id="cargo">نوع الحمولة<input name="cargo_type" placeholder="ذرة / كسب عباد الشمس / صويا"/></label>
    <label>من<input name="origin" placeholder="مكان التحميل"/></label>
    <label>إلى<input name="destination" placeholder="مكان التفريغ"/></label>
    <label id="bills">الوزن الصافي بالطن<input name="net_weight_ton" type="number" min="0" step="0.001"/></label>
    <label>رقم البوليصة<input name="bill_of_lading_no"/></label>
    <button type="submit" disabled={!drivers?.length||!vehicles?.length}>حفظ واعتماد التشغيل</button>
   </form>
  </section>
  <section className="admin-panel" style={{marginTop:18}} id="driver-summary"><div className="panel-title"><CalendarDays/><div><h2>حضور السائقين والنقلات</h2><p>الحضور = أيام التشغيل المعتمدة، والنقلات أسبوعياً وشهرياً.</p></div></div>
   <div className="data-list">{(summary??[]).map(s=><div className="data-row" key={s.driver_id}><div><b>{s.full_name}</b><small>أيام الحضور: {s.attendance_days}</small></div><strong>الأسبوع: {s.trips_this_week} · الشهر: {s.trips_this_month}</strong></div>)}{!summary?.length&&<p className="empty-state">ستظهر إحصائيات السائق بعد تسجيل أول تشغيل.</p>}</div>
  </section>
  <section className="admin-panel" style={{marginTop:18}}><h2>سجل التشغيل الأخير</h2><div className="data-list">{(ops??[]).map(o=><div className="data-row" key={o.id}><div><b>{(o.drivers as any)?.full_name} · {(o.vehicles as any)?.plate_no}</b><small>{o.operation_date} · {o.shift==="night"?"ليلي":"نهاري"} · {o.origin||"—"} ← {o.destination||"—"} · {o.bill_of_lading_no||"بدون بوليصة"}</small></div><strong>{o.trip_count} نقلة · {o.net_weight_ton??"—"} طن</strong></div>)}{!ops?.length&&<p className="empty-state">لا توجد سجلات تشغيل حتى الآن.</p>}</div></section>
 </main>;
}
