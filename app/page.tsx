import { Activity, ArrowDownToLine, Bell, Boxes, Building2, CarFront, ChartNoAxesCombined, ClipboardList, FileBarChart, Gauge, LayoutDashboard, MapPinned, PackageCheck, Settings, ShieldCheck, Truck, Users, Warehouse, Wrench, CalendarDays, MessageSquareText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";

const nav=[["الرئيسية","/",LayoutDashboard],["ملف الشركة","/company-profile",Building2],["التشغيل اليومي","/operations#daily",ClipboardList],["المخازن والأصناف","/inventory#items",Warehouse],["الوارد والمنصرف","/inventory#movements",ArrowDownToLine],["السيارات والأسطول","/operations#vehicles",CarFront],["السائقون والحضور","/operations#drivers",Users],["النقل والنقلات","/operations#driver-summary",Truck],["الميزان والبوالص","/operations#bills",Gauge],["الشحنات والميناء","/operations#cargo",MapPinned],["الإنتاج والجودة","/reports#quality",PackageCheck],["التقارير والتحليلات","/reports",FileBarChart],["الشركات والفروع","/admin/organization",Building2],["الرسائل والتعاميم","/communications",MessageSquareText]] as const;
const modules=[["إدارة المخازن","الأصناف، الأرصدة، الاستلام، الصرف والجرد",Warehouse,"المخزون","/inventory"],["إدارة الأسطول","السيارات، السائقون، الصيانة والتراخيص",Truck,"النقل","/operations#vehicles"],["التشغيل اليومي","الورديات، أوامر التشغيل، الرحلات والنقلات",ClipboardList,"العمليات","/operations#daily"],["الميزان والميناء","الأوزان، البوالص، الشحنات والتفريغ",Gauge,"اللوجستيات","/operations#daily"],["الفروع والمستخدمون","هيكل الشركة، العضويات والأدوار",Building2,"الإدارة","/admin/organization"],["التقارير والتحليلات","مؤشرات الأداء والتقارير الدورية",ChartNoAxesCombined,"التحليل","/reports"],["الرسائل والتعاميم","إعلانات الإدارة ورسائل الموظفين",MessageSquareText,"الاتصال","/communications"]] as const;

function Metric({label,value,hint,Icon}:{label:string;value:string|number;hint:string;Icon:any}){
 return <article className="metric-card"><div className="metric-top"><span>{label}</span><div className="metric-icon"><Icon size={20}/></div></div><strong className="metric-value">{value}</strong><small>{hint}</small></article>;
}
function MetricSection({title,description,children}:{title:string;description:string;children:React.ReactNode}){
 return <section className="dashboard-section"><div className="section-heading"><div><h2>{title}</h2><p>{description}</p></div></div><div className="metrics-grid">{children}</div></section>;
}

export default async function HomePage(){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
 if(!user) return <main className="auth-page"><section className="auth-card"><h1>نظام ERP Operations</h1><p>سجّل الدخول لفتح مساحة العمل.</p><a href="/login">الانتقال لتسجيل الدخول</a></section></main>;
 const [{data:profile},{data:isAdmin},{data:membership}]=await Promise.all([
  supabase.from("profiles").select("full_name").eq("id",user.id).maybeSingle(),
  supabase.rpc("is_platform_admin"),
  supabase.from("branch_memberships").select("company_id,branch_id,role_key,companies(name),branches(name)").eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle()
 ]);
 const branchId=membership?.branch_id;
 const now=new Date(); const today=now.toISOString().slice(0,10); const monthStart=new Date(now.getFullYear(),now.getMonth(),1).toISOString().slice(0,10);
 const [itemsQ,warehousesQ,vehiclesQ,driversQ,opsQ,movementsQ] = branchId ? await Promise.all([
  supabase.from("items").select("id",{count:"exact",head:true}).eq("company_id",membership.company_id).eq("is_active",true),
  supabase.from("warehouses").select("id",{count:"exact",head:true}).eq("branch_id",branchId).eq("is_active",true),
  supabase.from("vehicles").select("id,status").eq("branch_id",branchId),
  supabase.from("drivers").select("id",{count:"exact",head:true}).eq("branch_id",branchId).eq("is_active",true),
  supabase.from("daily_operations").select("trip_count,net_weight_ton,operation_date,status").eq("branch_id",branchId).gte("operation_date",monthStart),
  supabase.from("stock_movements").select("movement_type,quantity,movement_date").eq("branch_id",branchId).gte("movement_date",monthStart)
 ]) : [null,null,null,null,null,null];
 const vehicles=vehiclesQ?.data??[]; const ops=opsQ?.data??[]; const movements=movementsQ?.data??[];
 const approved=ops.filter(o=>o.status==="approved"); const monthTrips=approved.reduce((n,o)=>n+Number(o.trip_count||0),0);
 const monthTons=approved.reduce((n,o)=>n+Number(o.net_weight_ton||0),0);
 const todayTrips=approved.filter(o=>o.operation_date===today).reduce((n,o)=>n+Number(o.trip_count||0),0);
 const receipts=movements.filter(m=>m.movement_type==="receipt").reduce((n,m)=>n+Number(m.quantity||0),0);
 const issues=movements.filter(m=>m.movement_type==="issue").reduce((n,m)=>n+Number(m.quantity||0),0);
 const pendingOps=ops.filter(o=>o.status==="draft").length;
 const name=profile?.full_name||user.email||"مستخدم النظام";
 return <main className="app-shell"><aside className="sidebar"><div className="brand"><div className="brand-mark"><Boxes size={23}/></div><div><strong>ERP SYSTEM</strong><span>إدارة التشغيل واللوجستيات</span></div></div><div className="workspace-label">مساحة العمل</div><div className="branch-switch"><Building2 size={18}/><span><b>{(membership?.companies as any)?.name||"الشركة"}</b><small>{(membership?.branches as any)?.name||"لا يوجد فرع مرتبط"}</small></span></div><nav className="main-nav" aria-label="القائمة الرئيسية">{nav.filter(([label])=>label!=="الشركات والفروع"||isAdmin).map(([label,href,Icon])=><a key={label} href={href} className={href==="/"?"nav-item active":"nav-item"}><Icon size={18}/><span>{label}</span></a>)}</nav><div className="sidebar-bottom"><a className="nav-item" href="/settings"><Settings size={18}/><span>الإعدادات</span></a><div className="secure-note"><ShieldCheck size={17}/><span>حماية الجلسات وصلاحيات متعددة الفروع</span></div></div></aside>
 <section className="main-area"><header className="topbar"><div><div className="eyebrow">نظام تخطيط موارد المؤسسة</div><h1>لوحة التحكم الرئيسية</h1><p>مؤشرات متابعة شاملة لكل إدارة في الشركة</p></div><div className="top-actions"><a className="icon-button" href="/settings" aria-label="الإعدادات"><Bell size={19}/></a><div className="user-chip"><div className="avatar">{name.slice(0,1)}</div><span><b>{name}</b><small>{isAdmin?"مدير المنصة":"مستخدم مسجل"}</small></span></div><form action={signOut}><button className="signout-button" type="submit">خروج</button></form></div></header>
 <div className="notice"><div className="notice-icon"><Activity size={20}/></div><div><b>{membership?"لوحة المؤشرات محدثة من بيانات الفرع":"بانتظار ربط حسابك بفرع"}</b><p>الأرقام المعروضة محسوبة من السجلات الفعلية خلال الشهر الحالي، ولا يتم عرض أرقام تجريبية.</p></div></div>
 <div className="section-heading"><div><h2>نظرة عامة</h2><p>ملخص سريع لأهم مؤشرات الأداء</p></div><span className="period-pill">{membership?"فرع نشط":"لا يوجد فرع مرتبط"}</span></div>
 <div className="metrics-grid"><Metric label="الأصناف النشطة" value={itemsQ?.count??0} hint="على مستوى الشركة" Icon={Boxes}/><Metric label="المخازن النشطة" value={warehousesQ?.count??0} hint="في الفرع الحالي" Icon={Warehouse}/><Metric label="السيارات المسجلة" value={vehicles.length} hint="إجمالي أسطول الفرع" Icon={Truck}/><Metric label="السائقون النشطون" value={driversQ?.count??0} hint="سائقون متاحون للتشغيل" Icon={Users}/></div>
 <MetricSection title="مؤشرات المخازن" description="حركة الوارد والمنصرف خلال الشهر الحالي"><Metric label="عدد حركات المخزون" value={movements.length} hint="كل الحركات المسجلة هذا الشهر" Icon={ClipboardList}/><Metric label="إجمالي الوارد" value={receipts.toLocaleString("ar-EG",{maximumFractionDigits:2})} hint="بالوحدة المسجلة في الحركة" Icon={ArrowDownToLine}/><Metric label="إجمالي المنصرف" value={issues.toLocaleString("ar-EG",{maximumFractionDigits:2})} hint="بالوحدة المسجلة في الحركة" Icon={Boxes}/><Metric label="صافي الحركة" value={(receipts-issues).toLocaleString("ar-EG",{maximumFractionDigits:2})} hint="الوارد ناقص المنصرف" Icon={ChartNoAxesCombined}/></MetricSection>
 <MetricSection title="مؤشرات التشغيل والنقل" description="النقلات والأوزان وسجلات التشغيل المعتمدة خلال الشهر"><Metric label="نقلات اليوم" value={todayTrips} hint="من التشغيل المعتمد" Icon={CarFront}/><Metric label="نقلات الشهر" value={monthTrips} hint="إجمالي النقلات المعتمدة" Icon={Truck}/><Metric label="الأوزان المنقولة" value={monthTons.toLocaleString("ar-EG",{maximumFractionDigits:2})+" طن"} hint="إجمالي الوزن الصافي" Icon={Gauge}/><Metric label="عمليات بانتظار الاعتماد" value={pendingOps} hint="سجلات مسودة تحتاج مراجعة" Icon={CalendarDays}/></MetricSection>
 <MetricSection title="مؤشرات الأسطول والسائقين" description="حالة المركبات والسائقين المسجلين في الفرع"><Metric label="سيارات متاحة" value={vehicles.filter(v=>v.status==="available").length} hint="جاهزة للتشغيل" Icon={Truck}/><Metric label="سيارات في رحلة" value={vehicles.filter(v=>v.status==="on_trip").length} hint="مسجلة كقيد التشغيل" Icon={CarFront}/><Metric label="سيارات بالصيانة" value={vehicles.filter(v=>v.status==="maintenance").length} hint="تحتاج متابعة الصيانة" Icon={Wrench}/><Metric label="سيارات متوقفة" value={vehicles.filter(v=>v.status==="inactive").length} hint="غير متاحة للتشغيل" Icon={Activity}/></MetricSection>
 <div className="section-heading modules-heading"><div><h2>وحدات النظام</h2><p>اضغط على أي وحدة لفتحها والعمل عليها</p></div></div><div className="modules-grid">{modules.map(([title,detail,Icon,tag,href])=><a className="module-card" key={title} href={href} style={{textDecoration:"none"}}><div className="module-icon"><Icon size={22}/></div><span className="module-tag">{tag}</span><h3>{title}</h3><p>{detail}</p><span className="module-status" style={{color:"#21804b"}}>مفعلة · فتح الوحدة ←</span></a>)}</div><footer>ERP Operations & Logistics <span>·</span> الإصدار 0.4.0</footer></section></main>;
}
