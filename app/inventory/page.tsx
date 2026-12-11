import { redirect } from "next/navigation";
import { Boxes, Warehouse, ArrowDownToLine, PackagePlus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createItem, createWarehouse, createMovement } from "./actions";

export default async function InventoryPage() {
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/login");
 const {data: memberships}=await supabase.from("branch_memberships")
   .select("company_id,branch_id,role_key,companies(name),branches(name)")
   .eq("user_id",user.id).eq("is_active",true);
 const {data:isAdmin}=await supabase.rpc("is_platform_admin");
 const scopes=memberships??[];
 const active=scopes[0];
 const branchId=active?.branch_id;
 const companyId=active?.company_id;
 const [{data:items},{data:warehouses},{data:balances},{data:movements}] = branchId ? await Promise.all([
   supabase.from("items").select("id,sku,name,unit,category").eq("company_id",companyId).order("name"),
   supabase.from("warehouses").select("id,code,name").eq("branch_id",branchId).eq("is_active",true).order("name"),
   supabase.from("inventory_balances").select("warehouse_id,item_id,balance").eq("branch_id",branchId),
   supabase.from("stock_movements").select("id,movement_type,quantity,movement_date,reference_no,items(name,sku),warehouses(name)").eq("branch_id",branchId).order("movement_date",{ascending:false}).limit(12)
 ]) : [{data:[]},{data:[]},{data:[]},{data:[]}];
 const branchName=(active?.branches as unknown as {name:string}|null)?.name??"لم يتم ربط فرع";
 const companyName=(active?.companies as unknown as {name:string}|null)?.name??"";
 return <main className="admin-page">
  <header className="admin-header"><div><span className="eyebrow">إدارة المخزون</span><h1>المخازن والأصناف</h1><p>{companyName} · {branchName} — أرصدة محسوبة من الحركات المسجلة</p></div><a href="/">العودة للوحة التحكم</a></header>
  {!branchId ? <section className="admin-panel"><h2>لا توجد عضوية فرع نشطة</h2><p className="empty-state">يلزم ربط حسابك بفرع قبل استخدام المخازن. إذا كنت قد نفذت أمر الربط، تحقق من جدول branch_memberships في Supabase.</p></section> : <>
  <div className="admin-columns">
   <section className="admin-panel" id="items"><div className="panel-title"><PackagePlus/><div><h2>إضافة صنف</h2><p>مثل الذرة وكسب عباد الشمس والصويا</p></div></div>
    <form action={createItem} className="admin-form"><input type="hidden" name="company_id" value={companyId}/><input type="hidden" name="branch_id" value={branchId}/>
     <label>كود الصنف<input name="sku" required minLength={2} placeholder="CORN-001" dir="ltr"/></label>
     <label>اسم الصنف<input name="name" required minLength={2} placeholder="ذرة صفراء"/></label>
     <label>التصنيف<select name="category"><option value="raw_material">مواد خام</option><option value="finished_good">منتج تام</option><option value="spare_part">قطع غيار</option><option value="other">أخرى</option></select></label>
     <label>وحدة القياس<select name="unit"><option value="ton">طن</option><option value="kg">كيلوجرام</option><option value="unit">وحدة</option></select></label><button type="submit">حفظ الصنف</button>
    </form>
    <div className="data-list"><h3>الأصناف ({items?.length??0})</h3>{(items??[]).map(i=><div className="data-row" key={i.id}><div><b>{i.name}</b><small>{i.sku} · {i.unit}</small></div><span className="state-active">نشط</span></div>)}</div>
   </section>
   <section className="admin-panel"><div className="panel-title"><Warehouse/><div><h2>إضافة مخزن</h2><p>تعريف مخازن الفرع</p></div></div>
    <form action={createWarehouse} className="admin-form"><input type="hidden" name="branch_id" value={branchId}/>
     <label>كود المخزن<input name="code" required minLength={2} placeholder="WH-01" dir="ltr"/></label>
     <label>اسم المخزن<input name="name" required minLength={2} placeholder="مخزن الحبوب الرئيسي"/></label><button type="submit">حفظ المخزن</button>
    </form>
    <div className="data-list"><h3>المخازن ({warehouses?.length??0})</h3>{(warehouses??[]).map(w=><div className="data-row" key={w.id}><div><b>{w.name}</b><small>{w.code}</small></div><span className="state-active">نشط</span></div>)}</div>
   </section>
  </div>
  <section className="admin-panel" style={{marginTop:18}} id="movements"><div className="panel-title"><ArrowDownToLine/><div><h2>تسجيل حركة مخزنية</h2><p>استلام أو صرف — الرصيد يتحدث تلقائياً من سجل الحركات</p></div></div>
   <form action={createMovement} className="admin-form inventory-movement-form"><input type="hidden" name="branch_id" value={branchId}/>
    <label>نوع الحركة<select name="movement_type"><option value="receipt">استلام وارد</option><option value="issue">صرف</option></select></label>
    <label>المخزن<select name="warehouse_id" required defaultValue=""><option value="" disabled>اختر المخزن</option>{(warehouses??[]).map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
    <label>الصنف<select name="item_id" required defaultValue=""><option value="" disabled>اختر الصنف</option>{(items??[]).map(i=><option key={i.id} value={i.id}>{i.name} ({i.sku})</option>)}</select></label>
    <label>الكمية<input name="quantity" type="number" min="0.001" step="0.001" required placeholder="0.000"/></label>
    <label>رقم الإذن / البوليصة<input name="reference_no" placeholder="رقم المستند"/></label>
    <label>المورد / الجهة<input name="counterparty" placeholder="اسم المورد أو الجهة"/></label>
    <label>تاريخ الحركة<input name="movement_date" type="date" defaultValue={new Date().toISOString().slice(0,10)}/></label>
    <button type="submit" disabled={!items?.length||!warehouses?.length}>تسجيل الحركة</button>
   </form>
  </section>
  <section className="admin-panel" style={{marginTop:18}}><div className="panel-title"><Boxes/><div><h2>الأرصدة الحالية</h2><p>الرصيد = الوارد − المنصرف ± التسويات</p></div></div>
   <div className="data-list">{(balances??[]).map((b:any)=>{const item=(items??[]).find(i=>i.id===b.item_id);const wh=(warehouses??[]).find(w=>w.id===b.warehouse_id);return <div className="data-row" key={b.warehouse_id+b.item_id}><div><b>{item?.name??"صنف"}</b><small>{wh?.name??"مخزن"} · {item?.sku??""}</small></div><strong>{Number(b.balance).toLocaleString("ar-EG",{maximumFractionDigits:3})} {item?.unit==="kg"?"كجم":item?.unit==="unit"?"وحدة":"طن"}</strong></div>})}{!balances?.length&&<p className="empty-state">لا توجد أرصدة بعد. سجل أول حركة استلام لبدء الرصيد.</p>}</div>
  </section>
  <section className="admin-panel" style={{marginTop:18}}><h2>آخر الحركات</h2><div className="data-list">{(movements??[]).map((m:any)=><div className="data-row" key={m.id}><div><b>{m.movement_type==="receipt"?"استلام":m.movement_type==="issue"?"صرف":"تسوية"} · {(m.items as any)?.name}</b><small>{m.movement_date} · {(m.warehouses as any)?.name} · {m.reference_no??"بدون رقم مستند"}</small></div><strong>{Number(m.quantity).toLocaleString("ar-EG",{maximumFractionDigits:3})}</strong></div>)}{!movements?.length&&<p className="empty-state">لا توجد حركات مسجلة.</p>}</div></section>
  </>}
 </main>;
}
