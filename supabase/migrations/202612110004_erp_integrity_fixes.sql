-- Correct trigger return semantics and prevent cross-audience announcement exposure.
create or replace function public.erp_refresh_order_totals()
returns trigger language plpgsql set search_path=public as $$
declare target_order uuid;
begin
 target_order:=case when tg_op='DELETE' then old.order_id else new.order_id end;
 if tg_table_name='erp_purchase_order_lines' then
  update public.erp_purchase_orders o set
   subtotal=coalesce((select sum(l.line_subtotal) from public.erp_purchase_order_lines l where l.order_id=target_order),0),
   tax_total=coalesce((select sum(l.line_tax) from public.erp_purchase_order_lines l where l.order_id=target_order),0)
  where o.id=target_order and o.status='draft';
 else
  update public.erp_sales_orders o set
   subtotal=coalesce((select sum(l.line_subtotal) from public.erp_sales_order_lines l where l.order_id=target_order),0),
   tax_total=coalesce((select sum(l.line_tax) from public.erp_sales_order_lines l where l.order_id=target_order),0)
  where o.id=target_order and o.status='draft';
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end; $$;

create or replace function public.erp_prevent_posted_journal_line_change()
returns trigger language plpgsql set search_path=public as $$
declare parent_status text; target_id uuid;
begin
 target_id:=case when tg_op='DELETE' then old.journal_id else new.journal_id end;
 select status into parent_status from public.erp_journals where id=target_id;
 if parent_status in ('posted','reversed') then raise exception 'لا يمكن تعديل سطور قيد مرحل؛ استخدم قيداً عكسياً'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end; $$;

drop policy if exists announcements_employee_read on public.erp_announcements;
create policy announcements_employee_read on public.erp_announcements for select to authenticated
using(
 status='published'
 and audience_type in ('group_employees','company_employees','branch_employees','department_employees')
 and (company_id is null and public.is_platform_admin() or company_id is not null and public.has_company_permission(company_id,'communications.read'))
 and (branch_id is null or public.has_branch_access(branch_id))
 and (department_id is null or exists(
   select 1 from public.department_memberships dm
   where dm.department_id=erp_announcements.department_id and dm.user_id=(select auth.uid()) and dm.is_active=true
 ))
);
