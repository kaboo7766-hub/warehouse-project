"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function context() {
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect("/login");
 const {data:rows,error}=await supabase.from("branch_memberships").select("company_id,branch_id,role_key").eq("user_id",user.id).eq("is_active",true).limit(1);
 if(error||!rows?.[0]) throw new Error("لا توجد عضوية فرع نشطة لحسابك.");
 return {supabase,user,scope:rows[0]};
}
export async function createSalesOrder(formData:FormData){
 const {supabase,user,scope}=await context();
 const customerId=String(formData.get("customer_id")||""); const itemId=String(formData.get("item_id")||"");
 const documentNo=String(formData.get("document_no")||"").trim(); const quantity=Number(formData.get("quantity"));
 const unitPrice=Number(formData.get("unit_price")); const taxRate=Number(formData.get("tax_rate")||0);
 if(!customerId||!itemId||!documentNo||!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(unitPrice)||unitPrice<0||!Number.isFinite(taxRate)||taxRate<0||taxRate>100) throw new Error("راجع بيانات أمر البيع.");
 const [{data:customer},{data:item}]=await Promise.all([
  supabase.from("erp_customers").select("id").eq("id",customerId).eq("company_id",scope.company_id).eq("is_active",true).maybeSingle(),
  supabase.from("items").select("id,name,unit").eq("id",itemId).eq("company_id",scope.company_id).eq("is_active",true).maybeSingle()
 ]);
 if(!customer||!item) throw new Error("العميل أو الصنف غير نشط أو لا يتبع الشركة.");
 const {data:order,error}=await supabase.from("erp_sales_orders").insert({company_id:scope.company_id,branch_id:scope.branch_id,customer_id:customerId,document_no:documentNo,created_by:user.id}).select("id").single();
 if(error||!order) throw new Error("تعذر إنشاء أمر البيع: "+(error?.message||"خطأ غير معروف"));
 const {error:lineError}=await supabase.from("erp_sales_order_lines").insert({order_id:order.id,company_id:scope.company_id,line_no:1,item_id:item.id,item_description:item.name,quantity,unit_code:item.unit,unit_price:unitPrice,tax_rate:taxRate});
 if(lineError){await supabase.from("erp_sales_orders").delete().eq("id",order.id).eq("status","draft");throw new Error("تعذر إضافة بند البيع: "+lineError.message);}
 revalidatePath("/sales"); redirect("/sales?created=1");
}
export async function approveSalesOrder(formData:FormData){
 const {supabase,user,scope}=await context(); const id=String(formData.get("order_id")||"");
 const {data,error}=await supabase.from("erp_sales_orders").update({status:"approved",approved_by:user.id,approved_at:new Date().toISOString()}).eq("id",id).eq("company_id",scope.company_id).eq("branch_id",scope.branch_id).eq("status","draft").select("id").maybeSingle();
 if(error||!data) throw new Error("تعذر اعتماد أمر البيع. تحقق من الصلاحيات وحالة الأمر."); revalidatePath("/sales");
}
export async function deliverSalesOrderLine(formData:FormData){
 const {supabase,scope}=await context(); const orderId=String(formData.get("order_id")||""); const lineId=String(formData.get("line_id")||"");
 const warehouseId=String(formData.get("warehouse_id")||""); const quantity=Number(formData.get("quantity")); const reference=String(formData.get("reference_no")||"").trim();
 if(!orderId||!lineId||!warehouseId||!Number.isFinite(quantity)||quantity<=0) throw new Error("أكمل بيانات التسليم.");
 const {error}=await supabase.rpc("erp_deliver_sales_line",{p_operation_id:crypto.randomUUID(),p_order_id:orderId,p_line_id:lineId,p_warehouse_id:warehouseId,p_quantity:quantity,p_reference_no:reference||null});
 if(error) throw new Error("تعذر ترحيل التسليم: "+error.message);
 revalidatePath("/sales"); revalidatePath("/inventory"); revalidatePath("/");
}

export async function createCustomer(formData:FormData){
 const {supabase,scope}=await context();
 const customer_code=String(formData.get("customer_code")||"").trim().toUpperCase();
 const legal_name=String(formData.get("legal_name")||"").trim();
 const phone=String(formData.get("phone")||"").trim();
 if(customer_code.length<2||legal_name.length<2) throw new Error("أدخل كود العميل واسمه بصورة صحيحة.");
 const {error}=await supabase.from("erp_customers").insert({company_id:scope.company_id,customer_code,legal_name,phone:phone||null});
 if(error) throw new Error("تعذر حفظ العميل: "+error.message);
 revalidatePath("/sales");
}
