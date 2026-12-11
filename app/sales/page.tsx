import { redirect } from "next/navigation";
import { ClipboardList, PackageCheck, ShoppingBag } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { approveSalesOrder, createCustomer, createSalesOrder, deliverSalesOrderLine } from "./actions";
const statusLabel:Record<string,string>={draft:"مسودة",approved:"معتمد",partially_delivered:"تسليم جزئي",delivered:"تم التسليم",invoiced:"مفوتر",submitted:"مرسل",rejected:"مرفوض",cancelled:"ملغي"};
export default async function SalesPage({searchParams}:{searchParams:Promise<{created?:string}>}){
 const params=await searchParams; const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect("/login");
 const {data:rows}=await supabase.from("branch_memberships").select("company_id,branch_id,companies(name),branches(name)").eq("user_id",user.id).eq("is_active",true).limit(1);
 const scope=rows?.[0]; if(!scope)return <main className="admin-page"><section className="admin-panel"><h1>المبيعات</h1><p>لا توجد عضوية فرع نشطة.</p><a href="/">الرئيسية</a></section></main>;
 const [{data:customers},{data:items},{data:warehouses},{data:orders}]=await Promise.all([
  supabase.from("erp_customers").select("id,customer_code,legal_name").eq("company_id",scope.company_id).eq("is_active",true).order("legal_name"),
  supabase.from("items").select("id,sku,name,unit").eq("company_id",scope.company_id).eq("is_active",true).order("name"),
  supabase.from("warehouses").select("id,name").eq("branch_id",scope.branch_id).eq("is_active",true).order("name"),
  supabase.from("erp_sales_orders").select("id,document_no,order_date,status,grand_total,erp_customers(legal_name),erp_sales_order_lines(id,item_id,item_description,quantity,delivered_quantity,unit_code,unit_price,line_subtotal)").eq("branch_id",scope.branch_id).order("created_at",{ascending:false}).limit(50)
 ]);
 return <main className="admin-page"><header className="admin-header"><div><span className="eyebrow">إدارة المبيعات</span><h1>أوامر البيع والتسليم</h1><p>{(scope.companies as any)?.name} · {(scope.branches as any)?.name}</p></div><a href="/">العودة للوحة التحكم</a></header>
 {params.created?<div className="notice"><b>تم إنشاء أمر البيع كمسودة.</b><p>اعتمد الأمر أولاً قبل تسليم الأصناف وخصمها من المخزون.</p></div>:null}
 <section className="admin-panel"><div className="panel-title"><ShoppingBag/><div><h2>إضافة عميل</h2><p>تعريف العميل مرة واحدة لاستخدامه في أوامر البيع.</p></div></div><form action={createCustomer} className="admin-form"><label>كود العميل<input name="customer_code" required placeholder="CUS-001"/></label><label>اسم العميل<input name="legal_name" required placeholder="اسم العميل أو الشركة"/></label><label>رقم الهاتف<input name="phone" type="tel" placeholder="اختياري"/></label><button type="submit">حفظ العميل</button></form></section>\n <section className="admin-panel" style={{marginTop:18}}><div className="panel-title"><ShoppingBag/><div><h2>إنشاء أمر بيع</h2><p>تسجيل العميل والصنف والسعر. لا يتم خصم المخزون عند إنشاء المسودة.</p></div></div>
 {!customers?.length||!items?.length?<p className="empty-state">أضف عميلًا وصنفًا نشطًا أولاً.</p>:<form action={createSalesOrder} className="admin-form">
 <label>رقم أمر البيع<input name="document_no" required placeholder="SO-2026-001"/></label>
 <label>العميل<select name="customer_id" required defaultValue=""><option value="" disabled>اختر العميل</option>{customers.map(x=><option key={x.id} value={x.id}>{x.legal_name} · {x.customer_code}</option>)}</select></label>
 <div className="order-lines"><h3>بنود أمر البيع (حتى 20 صنفًا)</h3>
 {[1,2,3,4,5].map(row=><div className="order-line" key={row}><b>الصنف {row}</b>
  <label>الصنف<select name="item_id" required={row===1} defaultValue=""><option value="">اختر الصنف</option>{items.map(x=><option key={x.id} value={x.id}>{x.name} · {x.sku}</option>)}</select></label>
  <label>الكمية<input name="quantity" type="number" min="0.0001" step="0.0001" required={row===1}/></label>
  <label>سعر الوحدة (جنيه)<input name="unit_price" type="number" min="0" step="0.01" required={row===1}/></label>
  <label>الضريبة %<input name="tax_rate" type="number" min="0" max="100" step="0.01" defaultValue="0"/></label>
 </div>)}</div>
 <button type="submit">حفظ أمر البيع كمسودة</button></form>}</section>
 <section className="admin-panel" style={{marginTop:18}}><div className="panel-title"><ClipboardList/><div><h2>سجل أوامر البيع</h2><p>اعتماد الأمر ثم تسليم الكميات من المخزن، مع منع الصرف عند عدم كفاية الرصيد.</p></div></div>
 {!orders?.length?<p className="empty-state">لا توجد أوامر بيع حتى الآن.</p>:orders.map((o:any)=><article className="announcement-card" key={o.id}>
 <div className="announcement-meta"><span>{o.document_no}</span><span>{statusLabel[o.status]||o.status}</span><span>{o.order_date}</span></div><h3>{(o.erp_customers as any)?.legal_name||"عميل"}</h3>
 {(o.erp_sales_order_lines||[]).map((l:any)=><div className="data-row" key={l.id}><div><b>{l.item_description}</b><small>المطلوب {l.quantity} {l.unit_code} · تم تسليمه {l.delivered_quantity}</small></div><strong>{Number(l.line_subtotal).toLocaleString("ar-EG")} ج.م</strong></div>)}
 <p><b>الإجمالي:</b> {Number(o.grand_total||0).toLocaleString("ar-EG")} ج.م</p>
 {o.status==="draft"?<form action={approveSalesOrder}><input type="hidden" name="order_id" value={o.id}/><button type="submit">اعتماد أمر البيع</button></form>:null}
 {["approved","partially_delivered"].includes(o.status)?(o.erp_sales_order_lines||[]).filter((l:any)=>Number(l.delivered_quantity)<Number(l.quantity)).map((l:any)=><form action={deliverSalesOrderLine} className="admin-form" key={l.id}>
 <input type="hidden" name="order_id" value={o.id}/><input type="hidden" name="line_id" value={l.id}/>
 <label>المخزن<select name="warehouse_id" required defaultValue=""><option value="" disabled>اختر المخزن</option>{(warehouses||[]).map((w:any)=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
 <label>كمية التسليم<input name="quantity" type="number" min="0.0001" max={Number(l.quantity)-Number(l.delivered_quantity)} step="0.0001" required/></label>
 <label>رقم إذن الصرف<input name="reference_no" placeholder="اختياري"/></label><button type="submit">ترحيل التسليم وخصم المخزون</button>
 </form>):null}
 </article>)}</section></main>;
}
