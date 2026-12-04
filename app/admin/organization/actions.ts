"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
async function requirePlatformAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("يجب تسجيل الدخول.");
  const { data, error } = await supabase.rpc("is_platform_admin");
  if (error || data !== true) throw new Error("ليس لديك صلاحية إدارة الشركات والفروع.");
  return supabase;
}
export async function createCompany(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (name.length < 2 || !/^[A-Z0-9_-]{2,20}$/.test(code)) throw new Error("أدخل اسم الشركة وكوداً صحيحاً.");
  const supabase = await requirePlatformAdmin();
  const { error } = await supabase.from("companies").insert({ name, code });
  if (error) throw new Error("تعذر إنشاء الشركة: " + error.message);
  revalidatePath("/admin/organization");
}
export async function createBranch(formData: FormData) {
  const company_id = String(formData.get("company_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (!company_id || name.length < 2 || !/^[A-Z0-9_-]{2,20}$/.test(code)) throw new Error("أكمل بيانات الفرع بصورة صحيحة.");
  const supabase = await requirePlatformAdmin();
  const { error } = await supabase.from("branches").insert({ company_id, name, code });
  if (error) throw new Error("تعذر إنشاء الفرع: " + error.message);
  revalidatePath("/admin/organization");
}