"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function context() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships, error } = await supabase.from("branch_memberships")
    .select("company_id,branch_id,role_key").eq("user_id", user.id).eq("is_active", true).limit(1);
  if (error || !memberships?.[0]) throw new Error("لا توجد عضوية فرع نشطة لحسابك.");
  return { supabase, user, scope: memberships[0] };
}

export async function createPurchaseOrder(formData: FormData) {
  const { supabase, user, scope } = await context();
  const supplierId = String(formData.get("supplier_id") || "");
  const itemId = String(formData.get("item_id") || "");
  const documentNo = String(formData.get("document_no") || "").trim();
  const quantity = Number(formData.get("quantity"));
  const unitPrice = Number(formData.get("unit_price"));
  const taxRate = Number(formData.get("tax_rate") || 0);
  const notes = String(formData.get("notes") || "").trim();
  if (!supplierId || !itemId || !documentNo || !Number.isFinite(quantity) || quantity <= 0 ||
      !Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100)
    throw new Error("راجع بيانات أمر الشراء والكمية والسعر والضريبة.");
  const [{ data: supplier }, { data: item }] = await Promise.all([
    supabase.from("erp_suppliers").select("id").eq("id", supplierId).eq("company_id", scope.company_id).eq("is_active", true).maybeSingle(),
    supabase.from("items").select("id,name,unit").eq("id", itemId).eq("company_id", scope.company_id).eq("is_active", true).maybeSingle()
  ]);
  if (!supplier || !item) throw new Error("المورد أو الصنف غير نشط أو لا يتبع الشركة.");
  const { data: order, error: orderError } = await supabase.from("erp_purchase_orders").insert({
    company_id: scope.company_id, branch_id: scope.branch_id, supplier_id: supplierId,
    document_no: documentNo, notes: notes || null, created_by: user.id
  }).select("id").single();
  if (orderError || !order) throw new Error("تعذر إنشاء أمر الشراء: " + (orderError?.message || "خطأ غير معروف"));
  const { error: lineError } = await supabase.from("erp_purchase_order_lines").insert({
    order_id: order.id, company_id: scope.company_id, line_no: 1, item_id: item.id,
    item_description: item.name, quantity, unit_code: item.unit, unit_price: unitPrice, tax_rate: taxRate
  });
  if (lineError) {
    await supabase.from("erp_purchase_orders").delete().eq("id", order.id).eq("status", "draft");
    throw new Error("تعذر إضافة بند أمر الشراء: " + lineError.message);
  }
  revalidatePath("/purchasing");
  redirect("/purchasing?created=1");
}

export async function approvePurchaseOrder(formData: FormData) {
  const { supabase, user, scope } = await context();
  const id = String(formData.get("order_id") || "");
  const { data, error } = await supabase.from("erp_purchase_orders").update({
    status: "approved", approved_by: user.id, approved_at: new Date().toISOString()
  }).eq("id", id).eq("company_id", scope.company_id).eq("branch_id", scope.branch_id).eq("status", "draft").select("id").maybeSingle();
  if (error || !data) throw new Error("تعذر اعتماد أمر الشراء. تحقق من الصلاحيات وحالة الأمر.");
  revalidatePath("/purchasing");
}

export async function receivePurchaseOrderLine(formData: FormData) {
  const { supabase, scope } = await context();
  const orderId = String(formData.get("order_id") || "");
  const lineId = String(formData.get("line_id") || "");
  const warehouseId = String(formData.get("warehouse_id") || "");
  const quantity = Number(formData.get("quantity"));
  const reference = String(formData.get("reference_no") || "").trim();
  if (!orderId || !lineId || !warehouseId || !Number.isFinite(quantity) || quantity <= 0)
    throw new Error("أكمل بيانات الاستلام.");
  const { data, error } = await supabase.rpc("erp_receive_purchase_line", {
    p_operation_id: crypto.randomUUID(), p_order_id: orderId, p_line_id: lineId,
    p_warehouse_id: warehouseId, p_quantity: quantity, p_reference_no: reference || null
  });
  if (error) throw new Error("تعذر ترحيل الاستلام: " + error.message);
  revalidatePath("/purchasing"); revalidatePath("/inventory"); revalidatePath("/");
}

export async function createSupplier(formData: FormData) {
 const {supabase,scope}=await context();
 const supplier_code=String(formData.get("supplier_code")||"").trim().toUpperCase();
 const legal_name=String(formData.get("legal_name")||"").trim();
 const phone=String(formData.get("phone")||"").trim();
 if(supplier_code.length<2||legal_name.length<2) throw new Error("أدخل كود المورد واسمه بصورة صحيحة.");
 const {error}=await supabase.from("erp_suppliers").insert({company_id:scope.company_id,supplier_code,legal_name,phone:phone||null});
 if(error) throw new Error("تعذر حفظ المورد: "+error.message);
 revalidatePath("/purchasing");
}
