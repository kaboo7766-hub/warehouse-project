"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function getScope(branchId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("يجب تسجيل الدخول.");
  const { data: membership } = await supabase.from("branch_memberships")
    .select("company_id,branch_id,role_key").eq("user_id", user.id)
    .eq("branch_id", branchId).eq("is_active", true).maybeSingle();
  const { data: isAdmin } = await supabase.rpc("is_platform_admin");
  if (!membership && !isAdmin) throw new Error("ليس لديك عضوية نشطة في هذا الفرع.");
  if (!membership) {
    const { data: branch } = await supabase.from("branches").select("company_id").eq("id", branchId).single();
    if (!branch) throw new Error("الفرع غير موجود.");
    return { supabase, user, companyId: branch.company_id };
  }
  return { supabase, user, companyId: membership.company_id };
}

export async function createItem(formData: FormData) {
  const companyId=String(formData.get("company_id")||"");
  const branchId=String(formData.get("branch_id")||"");
  const sku=String(formData.get("sku")||"").trim().toUpperCase();
  const name=String(formData.get("name")||"").trim();
  const category=String(formData.get("category")||"raw_material");
  const unit=String(formData.get("unit")||"ton");
  if(!companyId||!branchId||sku.length<2||name.length<2) throw new Error("أكمل بيانات الصنف.");
  const {supabase,companyId:allowed}=await getScope(branchId);
  if(companyId!==allowed) throw new Error("الشركة لا تطابق الفرع المحدد.");
  const {error}=await supabase.from("items").insert({company_id:companyId,sku,name,category,unit});
  if(error) throw new Error("تعذر حفظ الصنف: "+error.message);
  revalidatePath("/inventory");
}
export async function createWarehouse(formData: FormData) {
  const branchId=String(formData.get("branch_id")||"");
  const code=String(formData.get("code")||"").trim().toUpperCase();
  const name=String(formData.get("name")||"").trim();
  const {supabase,companyId}=await getScope(branchId);
  const {error}=await supabase.from("warehouses").insert({company_id:companyId,branch_id:branchId,code,name});
  if(error) throw new Error("تعذر حفظ المخزن: "+error.message);
  revalidatePath("/inventory");
}
export async function createMovement(formData: FormData) {
  const branchId=String(formData.get("branch_id")||"");
  const warehouseId=String(formData.get("warehouse_id")||"");
  const itemId=String(formData.get("item_id")||"");
  const movementType=String(formData.get("movement_type")||"receipt");
  const quantity=Number(formData.get("quantity"));
  const referenceNo=String(formData.get("reference_no")||"").trim();
  const counterparty=String(formData.get("counterparty")||"").trim();
  const movementDate=String(formData.get("movement_date")||"");
  if(!warehouseId||!itemId||!Number.isFinite(quantity)||quantity<=0) throw new Error("أدخل المخزن والصنف والكمية بصورة صحيحة.");
  const {supabase, user}=await getScope(branchId);
  const payload:Record<string,unknown>={branch_id:branchId,warehouse_id:warehouseId,item_id:itemId,movement_type:movementType,quantity,created_by:user.id,reference_no:referenceNo||null,counterparty:counterparty||null};
  if(movementDate) payload.movement_date=movementDate;
  const {error}=await supabase.from("stock_movements").insert(payload);
  if(error) throw new Error("تعذر تسجيل حركة المخزون: "+error.message);
  revalidatePath("/inventory");
}
