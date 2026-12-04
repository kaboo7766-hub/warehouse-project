"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { updateCompanyProfile } from "./actions";

type Props = {
  company: {
    id: string; name: string; description: string | null; phone: string | null;
    email: string | null; website: string | null; address: string | null;
    contact_person: string | null; logo_url: string | null;
  };
  canEdit: boolean;
};

export default function CompanyProfileForm({ company, canEdit }: Props) {
  const [logoUrl, setLogoUrl] = useState(company.logo_url ?? "");
  const [preview, setPreview] = useState(company.logo_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function uploadLogo(file?: File) {
    if (!file) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("اختر صورة JPG أو PNG أو WebP.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("حجم الصورة يجب ألا يتجاوز 3 ميجابايت.");
      return;
    }
    setUploading(true);
    const supabase = createClient();
    const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = company.id + "/logo." + extension;
    const { error: uploadError } = await supabase.storage.from("company-assets")
      .upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" });
    if (uploadError) {
      setError("تعذر رفع الشعار: " + uploadError.message);
      setUploading(false);
      return;
    }
    const { data } = supabase.storage.from("company-assets").getPublicUrl(path);
    const url = data.publicUrl + "?v=" + Date.now();
    setLogoUrl(url);
    setPreview(url);
    setUploading(false);
  }

  return (
    <form action={updateCompanyProfile} className="admin-form company-profile-form">
      <input type="hidden" name="company_id" value={company.id} />
      <input type="hidden" name="logo_url" value={logoUrl} />
      <div className="company-logo-editor">
        {preview ? <img src={preview} alt="شعار الشركة" /> : <div className="company-logo-placeholder">شعار الشركة</div>}
        {canEdit && <label className="logo-upload-button">
          {uploading ? "جارٍ رفع الصورة..." : "رفع / تغيير الشعار"}
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(e) => uploadLogo(e.target.files?.[0])} />
        </label>}
      </div>
      <label>اسم الشركة<input name="name" defaultValue={company.name} required minLength={2} readOnly={!canEdit} /></label>
      <label>نبذة عن الشركة<textarea name="description" defaultValue={company.description ?? ""} rows={4} readOnly={!canEdit} placeholder="اكتب نبذة مختصرة عن نشاط الشركة وخدماتها..." /></label>
      <div className="profile-fields-grid">
        <label>رقم الهاتف<input name="phone" defaultValue={company.phone ?? ""} readOnly={!canEdit} placeholder="+20..." dir="ltr" /></label>
        <label>البريد الإلكتروني<input name="email" type="email" defaultValue={company.email ?? ""} readOnly={!canEdit} placeholder="info@company.com" dir="ltr" /></label>
        <label>الموقع الإلكتروني<input name="website" defaultValue={company.website ?? ""} readOnly={!canEdit} placeholder="https://..." dir="ltr" /></label>
        <label>مسؤول التواصل<input name="contact_person" defaultValue={company.contact_person ?? ""} readOnly={!canEdit} /></label>
      </div>
      <label>عنوان الشركة<input name="address" defaultValue={company.address ?? ""} readOnly={!canEdit} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {canEdit && <button type="submit" disabled={uploading}>{uploading ? "انتظر رفع الصورة..." : "حفظ ملف الشركة"}</button>}
      {!canEdit && <p className="empty-state">يمكنك الاطلاع على بيانات الشركة. التعديل متاح لمدير الشركة فقط.</p>}
    </form>
  );
}
