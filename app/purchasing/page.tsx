import { redirect } from "next/navigation";
import { ClipboardList, PackageCheck, ShoppingCart } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { approvePurchaseOrder, createPurchaseOrder, createSupplier, receivePurchaseOrderLine } from "./actions";

const statusLabel: Record<string,string> = {draft:"مسودة",approved:"معتمد",partially_received:"استلام جزئي",received:"مستلم بالكامل",submitted:"مرسل",rejected:"مرفوض",cancelled:"ملغي"};
export default async function PurchasingPage({searchParams}:{searchParams:Promise<{created?:string}>}) {
 const params=await searchParams; const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect("/login");
 const {data:scopeRows}=await supabase.from("branch_memberships").select("company_id,branch_id,companies(name),branches(name)")
  .eq("user_id",user.id).eq("is_active",true).limit(1);
 const scope=scopeRows?.[0]; if(!scope) return <main className="admin-page"><section className="admin-panel"><h1>المشتريات</h1><p>لا توجد عضوية فرع نشطة.</p><a href="/">الرئيسية</a></section></main>;
 const [{data:suppliers},{data:items},{data:warehouses},{data:orders}] = await Promise.all([
  supabase.from("erp_suppliers").select("id,supplier_code,legal_name").eq("company_id",scope.company_id).eq("is_active",true).order("legal_name"),
  supabase.from("items").select("id,sku,name,unit").eq("company_id",scope.company_id).eq("is_active",true).order("name"),
  supabase.from("warehouses").select("id,name").eq("branch_id",scope.branch_id).eq("is_active",true).order("name"),
  supabase.from("erp_purchase_orders").select("id,document_no,order_date,status,grand_total,notes,erp_suppliers(legal_name),erp_purchase_order_lines(id,item_id,item_description,quantity,received_quantity,unit_code,unit_price,line_subtotal)").eq("branch_id",scope.branch_id).order("created_at",{ascending:false}).limit(50)
 ]);
 return <main className="admin-page">
  <header className="admin-header"><div><span className="eyebrow">إدارة المشتريات</span><h1>أوامر الشراء والاستلام</h1><p>{(scope.companies as any)?.name} · {(scope.branches as any)?.name}</p></div><a href="/">العودة للوحة التحكم</a></header>
  {params.created?<div className="notice"><b>تم إنشاء أمر الشراء كمسودة.</b><p>يلزم اعتماده قبل ترحيل الاستلام للمخزون.</p></div>:null}
  <section className="admin-panel"><div className="panel-title"><ShoppingCart/><div><h2>إضافة مورد</h2><p>تعريف المورد مرة واحدة لاستخدامه في أوامر الشراء.</p></div></div><form action={createSupplier} className="admin-form"><label>كود المورد<input name="supplier_code" required placeholder="SUP-001"/></label><label>اسم المورد<input name="legal_name" required placeholder="اسم الشركة أو المورد"/></label><label>رقم الهاتف<input name="phone" type="tel" placeholder="اختياري"/></label><button type="submit">حفظ المورد</button></form></section>\n  <section className="admin-panel" style={{marginTop:18}}><div className="panel-title"><ShoppingCart/><div><h2>إنشاء أمر شراء</h2><p>تسجيل مورد وصنف وكمية وسعر. يتم حساب الإجماليات تلقائياً.</p></div></div>
   {!suppliers?.length||!items?.length?<p className="empty-state">أضف موردًا وصنفًا نشطًا أولاً من بيانات الشركة والمخزون.</p>:
   <form action={createPurchaseOrder} className="admin-form">
    <label>رقم أمر الشراء<input name="document_no" required placeholder="PO-2026-001"/></label>
    <label>المورد<select name="supplier_id" required defaultValue=""><option value="" disabled>اختر المورد</option>{suppliers.map(x=><option key={x.id} value={x.id}>{x.legal_name} · {x.supplier_code}</option>)}</select></label>
    <div className="order-lines"><h3>بنود أمر الشراء (حتى 20 صنفًا)</h3>
    {[1,2,3,4,5].map(row=><div className="order-line" key={row}><b>الصنف {row}</b>
      <label>الصنف<select name="item_id" required={row===1} defaultValue=""><option value="">اختر الصنف</option>{items.map(x=><option key={x.id} value={x.id}>{x.name} · {x.sku}</option>)}</select></label>
      <label>الكمية<input name="quantity" type="number" min="0.0001" step="0.0001" required={row===1}/></label>
      <label>سعر الوحدة (جنيه)<input name="unit_price" type="number" min="0" step="0.01" required={row===1}/></label>
      <label>الضريبة %<input name="tax_rate" type="number" min="0" max="100" step="0.01" defaultValue="0"/></label>
    </div>)}</div>
    <label>ملاحظات<textarea name="notes" rows={2}/></label><button type="submit">حفظ أمر الشراء كمسودة</button>
   </form>}
  </section>
  <section className="admin-panel" style={{marginTop:18}}><div className="panel-title"><ClipboardList/><div><h2>سجل أوامر الشراء</h2><p>اعتماد الأمر ثم تسجيل الاستلام على المخزن المناسب.</p></div></div>
   {!orders?.length?<p className="empty-state">لا توجد أوامر شراء حتى الآن.</p>:orders.map((o:any)=><article className="announcement-card" key={o.id}>
    <div className="announcement-meta"><span>{o.document_no}</span><span>{statusLabel[o.status]||o.status}</span><span>{o.order_date}</span></div>
    <h3>{(o.erp_suppliers as any)?.legal_name||"مورد"}</h3>
    {(o.erp_purchase_order_lines||[]).map((l:any)=><div className="data-row" key={l.id}><div><b>{l.item_description}</b><small>المطلوب {l.quantity} {l.unit_code} · المستلم {l.received_quantity} · سعر الوحدة {l.unit_price}</small></div><strong>{Number(l.line_subtotal).toLocaleString("ar-EG")} ج.م</strong></div>)}
    <p><b>الإجمالي:</b> {Number(o.grand_total||0).toLocaleString("ar-EG")} ج.م</p>
    {o.status==="draft"?<form action={approvePurchaseOrder}><input type="hidden" name="order_id" value={o.id}/><button type="submit">اعتماد أمر الشراء</button></form>:null}
    {["approved","partially_received"].includes(o.status)?(o.erp_purchase_order_lines||[]).filter((l:any)=>Number(l.received_quantity)<Number(l.quantity)).map((l:any)=><form action={receivePurchaseOrderLine} className="admin-form" key={l.id}>
      <input type="hidden" name="order_id" value={o.id}/><input type="hidden" name="line_id" value={l.id}/>
      <label>المخزن<select name="warehouse_id" required defaultValue=""><option value="" disabled>اختر المخزن</option>{(warehouses||[]).map((w:any)=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <label>كمية الاستلام<input name="quantity" type="number" min="0.0001" max={Number(l.quantity)-Number(l.received_quantity)} step="0.0001" required/></label>
      <label>رقم إذن الاستلام<input name="reference_no" placeholder="اختياري"/></label><button type="submit">ترحيل الاستلام للمخزون</button>
    </form>):null}
   </article>)}
  </section>
 </main>;
}
