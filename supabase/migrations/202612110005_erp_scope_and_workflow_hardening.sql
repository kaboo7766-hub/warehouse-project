-- Finalize group-wide announcement visibility and lock order lines after submission.
alter table public.erp_employee_sensitive
  drop constraint if exists erp_employee_sensitive_employee_id_fkey;
alter table public.erp_employee_sensitive
  add constraint erp_employee_sensitive_employee_company_fk
  foreign key(employee_id,company_id)
  references public.erp_employees(id,company_id) on delete cascade;

drop policy if exists announcements_employee_read on public.erp_announcements;
create policy announcements_employee_read on public.erp_announcements for select to authenticated
using(
 status='published'
 and audience_type in ('group_employees','company_employees','branch_employees','department_employees')
 and (
   (company_id is null and exists(
     select 1 from public.branch_memberships gm
     where gm.user_id=(select auth.uid()) and gm.is_active=true
   ))
   or
   (company_id is not null and public.has_company_permission(company_id,'communications.read'))
 )
 and (branch_id is null or public.has_branch_access(branch_id))
 and (department_id is null or exists(
   select 1 from public.department_memberships dm
   where dm.department_id=erp_announcements.department_id
     and dm.user_id=(select auth.uid()) and dm.is_active=true
 ))
);

drop policy if exists purchase_order_lines_scope on public.erp_purchase_order_lines;
create policy purchase_order_lines_scope on public.erp_purchase_order_lines for all to authenticated
using(exists(
 select 1 from public.erp_purchase_orders o
 where o.id=order_id and o.company_id=erp_purchase_order_lines.company_id
 and o.status='draft'
 and public.has_company_permission(o.company_id,'purchasing.manage')
 and public.has_branch_access(o.branch_id)
))
with check(exists(
 select 1 from public.erp_purchase_orders o
 where o.id=order_id and o.company_id=erp_purchase_order_lines.company_id
 and o.status='draft'
 and public.has_company_permission(o.company_id,'purchasing.manage')
 and public.has_branch_access(o.branch_id)
));

drop policy if exists sales_order_lines_scope on public.erp_sales_order_lines;
create policy sales_order_lines_scope on public.erp_sales_order_lines for all to authenticated
using(exists(
 select 1 from public.erp_sales_orders o
 where o.id=order_id and o.company_id=erp_sales_order_lines.company_id
 and o.status='draft'
 and public.has_company_permission(o.company_id,'sales.manage')
 and public.has_branch_access(o.branch_id)
))
with check(exists(
 select 1 from public.erp_sales_orders o
 where o.id=order_id and o.company_id=erp_sales_order_lines.company_id
 and o.status='draft'
 and public.has_company_permission(o.company_id,'sales.manage')
 and public.has_branch_access(o.branch_id)
));
