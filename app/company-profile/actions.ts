"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function updateCompanyProfile(formData: FormData) {
  const companyId = String(formData.get("company_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const website = String(formData.get("website") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const contactPerson = String(formData.get("contact_person") ?? "").trim();
  const logoUrl = String(formData.get("logo_url") ?? "").trim();

  if (!companyId || name.length < 2) throw new Error("اسم الشركة مطلوب ويجب ألا يقل عن حرفين.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("البريد الإلكتروني غير صحيح.");
  if (website && !/^https?:\/\//i.test(website)) throw new Error("رابط الموقع يجب أن يبدأ بـ https:// أو http://");
  if (logoUrl && !/^https:\/\//i.test(logoUrl)) throw new Error("رابط الشعار غير صالح.");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("يجب تسجيل الدخول.");

  const [{ data: admin }, { data: memberships }] = await Promise.all([
    supabase.rpc("is_platform_admin"),
    supabase.from("branch_memberships").select("id")
      .eq("user_id", user.id).eq("company_id", companyId)
      .eq("role_key", "company_admin").eq("is_active", true).limit(1),
  ]);
  if (admin !== true && !memberships?.length) throw new Error("تعديل ملف الشركة متاح لمدير الشركة فقط.");

  const { error } = await supabase.from("companies").update({
    name, description: description || null, phone: phone || null,
    email: email || null, website: website || null, address: address || null,
    contact_person: contactPerson || null, logo_url: logoUrl || null,
    updated_at: new Date().toISOString(),
  }).eq("id", companyId);
  if (error) throw new Error("تعذر حفظ ملف الشركة: " + error.message);

  revalidatePath("/company-profile");
  revalidatePath("/");
  revalidatePath("/settings");
}
