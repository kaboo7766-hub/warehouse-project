"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function scope(branchId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("يجب تسجيل الدخول أولاً.");
  if (!branchId) throw new Error("لم يتم تحديد الفرع.");
  const { data: membership, error } = await supabase.from("branch_memberships")
    .select("company_id,role_key").eq("user_id", user.id)
    .eq("branch_id", branchId).eq("is_active", true).maybeSingle();
  if (error) throw new Error("تعذر التحقق من عضوية الفرع: " + error.message);
  const { data: admin } = await supabase.rpc("is_platform_admin");
  if (!membership && !admin) throw new Error("لا توجد صلاحية على هذا الفرع.");
  let companyId = membership?.company_id;
  if (!companyId && admin) {
    const { data: branch } = await supabase.from("branches").select("company_id").eq("id", branchId).single();
    companyId = branch?.company_id;
  }
  if (!companyId) throw new Error("تعذر تحديد الشركة التابعة للفرع.");
  return { supabase, user, companyId };
}

export async function addDriver(formData: FormData) {
  const branchId = String(formData.get("branch_id") || "");
  const driverCode = String(formData.get("driver_code") || "").trim().toUpperCase();
  const fullName = String(formData.get("full_name") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  if (driverCode.length < 2 || fullName.length < 3) throw new Error("أدخل كود السائق واسمه بشكل صحيح.");
  const { supabase, companyId } = await scope(branchId);
  const { error } = await supabase.from("drivers").insert({
    company_id: companyId, branch_id: branchId, driver_code: driverCode,
    full_name: fullName, phone: phone || null,
  });
  if (error) throw new Error("تعذر حفظ السائق: " + error.message);
  revalidatePath("/operations");
}

export async function addVehicle(formData: FormData) {
  const branchId = String(formData.get("branch_id") || "");
  const plateNo = String(formData.get("plate_no") || "").trim().toUpperCase();
  const vehicleType = String(formData.get("vehicle_type") || "truck");
  const capacity = String(formData.get("capacity_ton") || "");
  if (plateNo.length < 3) throw new Error("أدخل رقم لوحة صحيحاً.");
  const capacityTon = capacity ? Number(capacity) : null;
  if (capacityTon !== null && (!Number.isFinite(capacityTon) || capacityTon <= 0)) throw new Error("السعة يجب أن تكون رقماً أكبر من صفر.");
  const { supabase, companyId } = await scope(branchId);
  const { error } = await supabase.from("vehicles").insert({
    company_id: companyId, branch_id: branchId, plate_no: plateNo,
    vehicle_type: vehicleType, capacity_ton: capacityTon,
  });
  if (error) throw new Error("تعذر حفظ السيارة: " + error.message);
  revalidatePath("/operations");
}

export async function addOperation(formData: FormData) {
  const branchId = String(formData.get("branch_id") || "");
  const vehicleId = String(formData.get("vehicle_id") || "");
  const driverId = String(formData.get("driver_id") || "");
  const operationDate = String(formData.get("operation_date") || "");
  const shift = String(formData.get("shift") || "day");
  const tripCount = Number(formData.get("trip_count") || 1);
  const origin = String(formData.get("origin") || "").trim();
  const destination = String(formData.get("destination") || "").trim();
  const cargoType = String(formData.get("cargo_type") || "").trim();
  const weight = String(formData.get("net_weight_ton") || "");
  const bill = String(formData.get("bill_of_lading_no") || "").trim();
  if (!vehicleId || !driverId || !Number.isInteger(tripCount) || tripCount < 1 || tripCount > 100) {
    throw new Error("اختر السيارة والسائق وأدخل عدد نقلات صحيحاً.");
  }
  const netWeight = weight ? Number(weight) : null;
  if (netWeight !== null && (!Number.isFinite(netWeight) || netWeight < 0)) throw new Error("الوزن غير صحيح.");
  const { supabase, user, companyId } = await scope(branchId);
  const [{ data: vehicle }, { data: driver }] = await Promise.all([
    supabase.from("vehicles").select("id").eq("id", vehicleId).eq("branch_id", branchId).maybeSingle(),
    supabase.from("drivers").select("id").eq("id", driverId).eq("branch_id", branchId).maybeSingle(),
  ]);
  if (!vehicle || !driver) throw new Error("السيارة أو السائق لا يتبع الفرع الحالي.");
  const { error } = await supabase.from("daily_operations").insert({
    company_id: companyId, branch_id: branchId, vehicle_id: vehicleId, driver_id: driverId,
    operation_date: operationDate || new Date().toISOString().slice(0, 10),
    shift, trip_count: tripCount, origin: origin || null, destination: destination || null,
    cargo_type: cargoType || null, net_weight_ton: netWeight, bill_of_lading_no: bill || null,
    status: "approved", created_by: user.id,
  });
  if (error) throw new Error("تعذر تسجيل التشغيل: " + error.message);
  revalidatePath("/operations");
  revalidatePath("/");
}
