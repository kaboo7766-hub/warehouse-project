"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function getScope(branchId: string) {
  if (!branchId) throw new Error("اختر الفرع أولاً.");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("يجب تسجيل الدخول.");

  const { data: membership, error: membershipError } = await supabase
    .from("branch_memberships")
    .select("company_id,branch_id,role_key")
    .eq("user_id", user.id)
    .eq("branch_id", branchId)
    .eq("is_active", true)
    .maybeSingle();

  if (membershipError) throw new Error("تعذر التحقق من عضوية الفرع: " + membershipError.message);

  const { data: isAdmin, error: adminError } = await supabase.rpc("is_platform_admin");
  if (adminError) throw new Error("تعذر التحقق من صلاحيات الحساب: " + adminError.message);
  if (!membership && !isAdmin) throw new Error("ليس لديك عضوية نشطة في هذا الفرع.");

  if (!membership) {
    const { data: branch, error } = await supabase
      .from("branches")
      .select("company_id")
      .eq("id", branchId)
      .single();
    if (error || !branch) throw new Error("الفرع غير موجود أو لا يمكن الوصول إليه.");
    return { supabase, user, companyId: branch.company_id };
  }

  return { supabase, user, companyId: membership.company_id };
}

export async function createItem(formData: FormData) {
  const companyId = String(formData.get("company_id") || "");
  const branchId = String(formData.get("branch_id") || "");
  const sku = String(formData.get("sku") || "").trim().toUpperCase();
  const name = String(formData.get("name") || "").trim();
  const category = String(formData.get("category") || "raw_material");
  const unit = String(formData.get("unit") || "ton");

  if (!companyId || !branchId || sku.length < 2 || name.length < 2) {
    throw new Error("أكمل بيانات الصنف بصورة صحيحة.");
  }
  if (!["raw_material", "finished_good", "spare_part", "other"].includes(category)) {
    throw new Error("تصنيف الصنف غير صحيح.");
  }
  if (!["ton", "kg", "unit"].includes(unit)) throw new Error("وحدة القياس غير صحيحة.");

  const { supabase, companyId: allowedCompanyId } = await getScope(branchId);
  if (companyId !== allowedCompanyId) throw new Error("الشركة لا تطابق الفرع المحدد.");

  const { error } = await supabase.from("items").insert({
    company_id: allowedCompanyId,
    sku,
    name,
    category,
    unit,
  });
  if (error) throw new Error("تعذر حفظ الصنف: " + error.message);
  revalidatePath("/inventory");
}

export async function createWarehouse(formData: FormData) {
  const branchId = String(formData.get("branch_id") || "");
  const code = String(formData.get("code") || "").trim().toUpperCase();
  const name = String(formData.get("name") || "").trim();
  if (code.length < 2 || name.length < 2) throw new Error("أكمل كود واسم المخزن.");

  const { supabase, companyId } = await getScope(branchId);
  const { error } = await supabase.from("warehouses").insert({
    company_id: companyId,
    branch_id: branchId,
    code,
    name,
  });
  if (error) throw new Error("تعذر حفظ المخزن: " + error.message);
  revalidatePath("/inventory");
}

export async function createMovement(formData: FormData) {
  const branchId = String(formData.get("branch_id") || "");
  const warehouseId = String(formData.get("warehouse_id") || "");
  const itemId = String(formData.get("item_id") || "");
  const movementType = String(formData.get("movement_type") || "receipt");
  const quantity = Number(formData.get("quantity"));
  const referenceNo = String(formData.get("reference_no") || "").trim();
  const counterparty = String(formData.get("counterparty") || "").trim();
  const movementDate = String(formData.get("movement_date") || "");

  if (!warehouseId || !itemId || !Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("أدخل المخزن والصنف والكمية بصورة صحيحة.");
  }
  if (!["receipt", "issue"].includes(movementType)) {
    throw new Error("نوع حركة المخزون غير صحيح.");
  }

  const { supabase, user, companyId } = await getScope(branchId);

  const [{ data: warehouse, error: warehouseError }, { data: item, error: itemError }] =
    await Promise.all([
      supabase.from("warehouses").select("id").eq("id", warehouseId)
        .eq("branch_id", branchId).eq("company_id", companyId).maybeSingle(),
      supabase.from("items").select("id").eq("id", itemId)
        .eq("company_id", companyId).maybeSingle(),
    ]);

  if (warehouseError) throw new Error("تعذر التحقق من المخزن: " + warehouseError.message);
  if (itemError) throw new Error("تعذر التحقق من الصنف: " + itemError.message);
  if (!warehouse) throw new Error("المخزن المحدد لا يتبع الفرع الحالي.");
  if (!item) throw new Error("الصنف المحدد لا يتبع الشركة الحالية.");

  const payload: Record<string, unknown> = {
    company_id: companyId,
    branch_id: branchId,
    warehouse_id: warehouseId,
    item_id: itemId,
    movement_type: movementType,
    quantity,
    created_by: user.id,
    reference_no: referenceNo || null,
    counterparty: counterparty || null,
  };
  if (movementDate) payload.movement_date = movementDate;

  if (movementType === "issue") {
    const { error } = await supabase.rpc("issue_stock_atomic", {
      p_branch_id: branchId,
      p_warehouse_id: warehouseId,
      p_item_id: itemId,
      p_quantity: quantity,
      p_reference_no: referenceNo || null,
      p_counterparty: counterparty || null,
      p_movement_date: movementDate || null,
    });
    if (error) throw new Error(error.message || "تعذر اعتماد الصرف والتحقق من الرصيد.");
  } else {
    const { error } = await supabase.from("stock_movements").insert(payload);
    if (error) throw new Error("تعذر تسجيل حركة المخزون: " + error.message);
  }
  revalidatePath("/inventory");
  revalidatePath("/");
}
