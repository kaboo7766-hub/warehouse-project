import {
  Activity, Archive, ArrowDownToLine, ArrowUpFromLine, Bell, Boxes,
  Building2, CarFront, ChartNoAxesCombined, ClipboardList, FileBarChart,
  Gauge, LayoutDashboard, MapPinned, PackageCheck, Settings, ShieldCheck,
  Truck, Users, Warehouse
} from "lucide-react";

const navigation = [
  { title: "الرئيسية", icon: LayoutDashboard, active: true },
  { title: "التشغيل اليومي", icon: ClipboardList },
  { title: "المخازن والأصناف", icon: Warehouse },
  { title: "الوارد والمنصرف", icon: ArrowDownToLine },
  { title: "السيارات والأسطول", icon: CarFront },
  { title: "السائقون والحضور", icon: Users },
  { title: "النقل والنقلات", icon: Truck },
  { title: "الميزان والبوالص", icon: Gauge },
  { title: "الشحنات والميناء", icon: MapPinned },
  { title: "الإنتاج والجودة", icon: PackageCheck },
  { title: "التقارير والتحليلات", icon: FileBarChart },
  { title: "الفروع والصلاحيات", icon: ShieldCheck },
];

const metrics = [
  { label: "حركات التشغيل اليوم", value: "—", hint: "بانتظار ربط قاعدة البيانات", icon: Activity },
  { label: "أرصدة المخزون", value: "—", hint: "بيانات فعلية بعد التهيئة", icon: Boxes },
  { label: "السيارات العاملة", value: "—", hint: "حسب الفرع المحدد", icon: Truck },
  { label: "النقلات اليوم", value: "—", hint: "تُحسب من التشغيل المعتمد", icon: CarFront },
];

const modules = [
  { title: "إدارة المخازن", detail: "الأصناف، الأرصدة، الاستلام، الصرف والجرد", icon: Warehouse, tag: "المخزون" },
  { title: "إدارة الأسطول", detail: "السيارات، السائقون، الصيانة والتراخيص", icon: Truck, tag: "النقل" },
  { title: "التشغيل اليومي", detail: "الورديات، أوامر التشغيل، الرحلات والنقلات", icon: ClipboardList, tag: "العمليات" },
  { title: "الميزان والميناء", detail: "الأوزان، البوالص، الشحنات والتفريغ", icon: Gauge, tag: "اللوجستيات" },
  { title: "الفروع والمستخدمون", detail: "هيكل الشركة، العضويات والأدوار", icon: Building2, tag: "الإدارة" },
  { title: "التقارير والتحليلات", detail: "مؤشرات الأداء والتقارير الدورية", icon: ChartNoAxesCombined, tag: "التحليل" },
];

export default function HomePage() {
  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Boxes size={23} /></div>
          <div><strong>ERP SYSTEM</strong><span>إدارة التشغيل واللوجستيات</span></div>
        </div>
        <div className="workspace-label">مساحة العمل</div>
        <button className="branch-switch">
          <Building2 size={18} />
          <span><b>الشركة الرئيسية</b><small>الفرع: لم يتم تحديده</small></span>
          <span className="chevron">⌄</span>
        </button>
        <nav className="main-nav" aria-label="القائمة الرئيسية">
          {navigation.map((item) => {
            const Icon = item.icon;
            return <a key={item.title} href="#" className={item.active ? "nav-item active" : "nav-item"}>
              <Icon size={18} /><span>{item.title}</span>
            </a>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <a className="nav-item" href="#"><Settings size={18} /><span>الإعدادات</span></a>
          <div className="secure-note"><ShieldCheck size={17} /><span>نظام صلاحيات متعدد الفروع</span></div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div>
            <div className="eyebrow">نظام تخطيط موارد المؤسسة</div>
            <h1>لوحة التحكم الرئيسية</h1>
            <p>نظرة موحدة على التشغيل والمخازن والنقل عبر فروع الشركة</p>
          </div>
          <div className="top-actions">
            <button className="icon-button" aria-label="الإشعارات"><Bell size={19} /><i /></button>
            <div className="user-chip"><div className="avatar">م</div><span><b>مدير النظام</b><small>حساب الإدارة</small></span></div>
          </div>
        </header>

        <div className="notice">
          <div className="notice-icon"><Activity size={20} /></div>
          <div><b>مرحلة التأسيس</b><p>هذه واجهة أولية. ستظهر الأرقام الفعلية بعد إعداد قاعدة البيانات وتسجيل الشركة والفروع والمستخدمين.</p></div>
        </div>

        <div className="section-heading"><div><h2>ملخص الأداء</h2><p>مؤشرات النظام للفترة الحالية</p></div><span className="period-pill">اليوم · بيانات غير مربوطة</span></div>
        <div className="metrics-grid">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return <article className="metric-card" key={metric.label}>
              <div className="metric-top"><span>{metric.label}</span><div className="metric-icon"><Icon size={20} /></div></div>
              <strong className="metric-value">{metric.value}</strong>
              <small>{metric.hint}</small>
            </article>;
          })}
        </div>

        <div className="section-heading modules-heading"><div><h2>وحدات النظام</h2><p>الوحدات الأساسية المخطط ربطها تشغيلياً</p></div></div>
        <div className="modules-grid">
          {modules.map((module) => {
            const Icon = module.icon;
            return <article className="module-card" key={module.title}>
              <div className="module-icon"><Icon size={22} /></div>
              <span className="module-tag">{module.tag}</span>
              <h3>{module.title}</h3>
              <p>{module.detail}</p>
              <span className="module-status">ضمن خطة التنفيذ</span>
            </article>;
          })}
        </div>
        <footer>ERP Operations & Logistics <span>·</span> الإصدار التأسيسي 0.1.0</footer>
      </section>
    </main>
  );
}