"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function publishAnnouncement(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const audience = String(formData.get("audience") ?? "company_employees");
  const priority = String(formData.get("priority") ?? "normal");
  if (title.length < 3 || title.length > 180 || body.length < 5) {
    redirect("/communications?error=validation");
  }
  if (!["company_employees", "branch_employees"].includes(audience)) {
    redirect("/communications?error=audience");
  }

  const { data: membership } = await supabase
    .from("branch_memberships")
    .select("company_id,branch_id,role_key")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (!membership || !["company_admin", "branch_manager"].includes(membership.role_key)) {
    redirect("/communications?error=permission");
  }

  const { error } = await supabase.from("erp_announcements").insert({
    company_id: membership.company_id,
    branch_id: audience === "branch_employees" ? membership.branch_id : null,
    author_user_id: user.id,
    title,
    body,
    audience_type: audience,
    priority: ["low", "normal", "high", "urgent"].includes(priority) ? priority : "normal",
    status: "published",
    publish_at: new Date().toISOString(),
  });

  if (error) redirect("/communications?error=save");
  revalidatePath("/communications");
  revalidatePath("/");
  redirect("/communications?sent=1");
}
