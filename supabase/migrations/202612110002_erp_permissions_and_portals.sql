-- Tighten ERP module authorization and add explicit department/partner/supplier scopes.
create table if not exists public.department_memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  department_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  membership_role text not null default 'member' check(membership_role in ('member','manager')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(department_id,user_id),
  foreign key(department_id,company_id) references public.company_departments(id,company_id) on delete cascade
);

create table if not exists public.partner_access_grants (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  partnership_id uuid not null references public.company_partnerships(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  module_key text not null,
  permission_level text not null check(permission_level in ('read','contribute','approve')),
  branch_id uuid,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key(branch_id,company_id) references public.branches(id,company_id) on delete restrict,
  check(expires_at is null or expires_at > starts_at),
  unique(partnership_id,user_id,module_key,branch_id)
);

create table if not exists public.supplier_portal_users (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.erp_suppliers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_primary boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(supplier_id,user_id)
);

create or replace function public.has_company_permission(target_company uuid, permission text)
returns boolean language sql stable security definer set search_path=public
as $$
  select public.is_platform_admin() or exists (
    select 1 from public.branch_memberships m
    join public.role_permissions rp on rp.role_key=m.role_key
    where m.user_id=(select auth.uid()) and m.company_id=target_company
      and m.is_active=true and rp.permission_key=permission
  );
$$;

insert into public.permissions(key,label,module) values
 ('departments.read','عرض الإدارات والأقسام','organization'),
 ('departments.manage','إدارة الإدارات والأقسام','organization'),
 ('partnerships.read','عرض الشراكات','organization'),
 ('partnerships.manage','إدارة الشراكات','organization'),
 ('suppliers.read','عرض الموردين','procurement'),
 ('suppliers.manage','إدارة الموردين','procurement'),
 ('customers.read','عرض العملاء','sales'),
 ('customers.manage','إدارة العملاء','sales'),
 ('purchasing.read','عرض المشتريات','procurement'),
 ('purchasing.manage','إدارة المشتريات','procurement'),
 ('purchasing.approve','اعتماد المشتريات','procurement'),
 ('sales.read','عرض المبيعات','sales'),
 ('sales.manage','إدارة المبيعات','sales'),
 ('sales.approve','اعتماد المبيعات','sales'),
 ('finance.read','عرض الحسابات والمالية','finance'),
 ('finance.manage','إدارة الحسابات والمالية','finance'),
 ('finance.post','ترحيل القيود المالية','finance'),
 ('hr.read','عرض شؤون العاملين','hr'),
 ('hr.manage','إدارة شؤون العاملين','hr'),
 ('hr.payroll.read','عرض الرواتب','hr'),
 ('hr.payroll.manage','إدارة الرواتب','hr'),
 ('stocktake.read','عرض الجرد','inventory'),
 ('stocktake.manage','إدارة الجرد','inventory'),
 ('stocktake.approve','اعتماد الجرد والتسويات','inventory'),
 ('communications.read','عرض التعميمات','communications'),
 ('communications.publish','نشر التعميمات','communications'),
 ('partners.portal.read','عرض بيانات الشراكة المصرح بها','partners')
on conflict(key) do nothing;

insert into public.role_permissions(role_key,permission_key)
select r.role_key,p.key
from (values ('company_admin'),('branch_manager'),('warehouse_manager'),('warehouse_keeper'),('accountant'),('auditor'),('viewer')) r(role_key)
cross join public.permissions p
where
 (r.role_key='company_admin' and p.key in (
  'departments.read','departments.manage','partnerships.read','partnerships.manage',
  'suppliers.read','suppliers.manage','customers.read','customers.manage',
  'purchasing.read','purchasing.manage','purchasing.approve','sales.read','sales.manage','sales.approve',
  'finance.read','finance.manage','finance.post','hr.read','hr.manage','hr.payroll.read','hr.payroll.manage',
  'stocktake.read','stocktake.manage','stocktake.approve','communications.read','communications.publish','partners.portal.read'))
 or (r.role_key='branch_manager' and p.key in (
  'departments.read','partnerships.read','suppliers.read','customers.read','purchasing.read','purchasing.manage',
  'sales.read','sales.manage','stocktake.read','stocktake.manage','communications.read','communications.publish'))
 or (r.role_key='warehouse_manager' and p.key in ('stocktake.read','stocktake.manage','stocktake.approve'))
 or (r.role_key='warehouse_keeper' and p.key in ('stocktake.read','stocktake.manage'))
 or (r.role_key='accountant' and p.key in ('suppliers.read','customers.read','purchasing.read','sales.read','finance.read','finance.manage','finance.post','stocktake.read'))
 or (r.role_key='auditor' and p.key in ('departments.read','partnerships.read','suppliers.read','customers.read','purchasing.read','sales.read','finance.read','hr.read','stocktake.read','communications.read','partners.portal.read'))
 or (r.role_key='viewer' and p.key in ('departments.read','partnerships.read','suppliers.read','customers.read','purchasing.read','sales.read','finance.read','hr.read','stocktake.read','communications.read'))
on conflict do nothing;

alter table public.department_memberships enable row level security;
alter table public.partner_access_grants enable row level security;
alter table public.supplier_portal_users enable row level security;

drop policy if exists departments_company_manage on public.company_departments;
create policy departments_company_manage on public.company_departments for all to authenticated
using(public.has_company_permission(company_id,'departments.manage'))
with check(public.has_company_permission(company_id,'departments.manage'));

drop policy if exists departments_company_read on public.company_departments;
create policy departments_company_read on public.company_departments for select to authenticated
using(public.has_company_permission(company_id,'departments.read') or public.has_company_permission(company_id,'departments.manage'));

drop policy if exists partnerships_company_manage on public.company_partnerships;
create policy partnerships_company_manage on public.company_partnerships for all to authenticated
using(public.has_company_permission(company_id,'partnerships.manage'))
with check(public.has_company_permission(company_id,'partnerships.manage'));

drop policy if exists partnerships_company_read on public.company_partnerships;
create policy partnerships_company_read on public.company_partnerships for select to authenticated
using(public.has_company_permission(company_id,'partnerships.read') or public.has_company_permission(company_id,'partnerships.manage'));

drop policy if exists suppliers_company_scope on public.erp_suppliers;
create policy suppliers_company_scope on public.erp_suppliers for all to authenticated
using(public.has_company_permission(company_id,'suppliers.manage'))
with check(public.has_company_permission(company_id,'suppliers.manage'));
create policy suppliers_company_read on public.erp_suppliers for select to authenticated
using(public.has_company_permission(company_id,'suppliers.read') or public.has_company_permission(company_id,'suppliers.manage'));

drop policy if exists customers_company_scope on public.erp_customers;
create policy customers_company_scope on public.erp_customers for all to authenticated
using(public.has_company_permission(company_id,'customers.manage'))
with check(public.has_company_permission(company_id,'customers.manage'));
create policy customers_company_read on public.erp_customers for select to authenticated
using(public.has_company_permission(company_id,'customers.read') or public.has_company_permission(company_id,'customers.manage'));

drop policy if exists purchase_orders_company_scope on public.erp_purchase_orders;
create policy purchase_orders_company_scope on public.erp_purchase_orders for all to authenticated
using(public.has_company_permission(company_id,'purchasing.manage') and public.has_branch_access(branch_id))
with check(public.has_company_permission(company_id,'purchasing.manage') and public.has_branch_access(branch_id));
create policy purchase_orders_company_read on public.erp_purchase_orders for select to authenticated
using(public.has_company_permission(company_id,'purchasing.read') and public.has_branch_access(branch_id));

drop policy if exists sales_orders_company_scope on public.erp_sales_orders;
create policy sales_orders_company_scope on public.erp_sales_orders for all to authenticated
using(public.has_company_permission(company_id,'sales.manage') and public.has_branch_access(branch_id))
with check(public.has_company_permission(company_id,'sales.manage') and public.has_branch_access(branch_id));
create policy sales_orders_company_read on public.erp_sales_orders for select to authenticated
using(public.has_company_permission(company_id,'sales.read') and public.has_branch_access(branch_id));

drop policy if exists employees_company_manage on public.erp_employees;
create policy employees_company_manage on public.erp_employees for all to authenticated
using(public.has_company_permission(company_id,'hr.manage'))
with check(public.has_company_permission(company_id,'hr.manage'));
drop policy if exists employees_company_read on public.erp_employees;
create policy employees_company_read on public.erp_employees for select to authenticated
using(public.has_company_permission(company_id,'hr.read') or public.has_company_permission(company_id,'hr.manage'));

drop policy if exists journals_company_scope on public.erp_journals;
create policy journals_company_scope on public.erp_journals for all to authenticated
using(public.has_company_permission(company_id,'finance.manage') and public.has_branch_access(branch_id))
with check(public.has_company_permission(company_id,'finance.manage') and public.has_branch_access(branch_id));
create policy journals_company_read on public.erp_journals for select to authenticated
using(public.has_company_permission(company_id,'finance.read') and public.has_branch_access(branch_id));

drop policy if exists announcements_author_manage on public.erp_announcements;
create policy announcements_author_manage on public.erp_announcements for all to authenticated
using(author_user_id=(select auth.uid()) and (company_id is null or public.has_company_permission(company_id,'communications.publish')))
with check(author_user_id=(select auth.uid()) and (company_id is null or public.has_company_permission(company_id,'communications.publish')));
drop policy if exists announcements_employee_read on public.erp_announcements;
create policy announcements_employee_read on public.erp_announcements for select to authenticated
using(status='published'
 and (company_id is null or public.has_company_permission(company_id,'communications.read'))
 and (branch_id is null or public.has_branch_access(branch_id))
 and (department_id is null or exists(select 1 from public.department_memberships dm where dm.department_id=erp_announcements.department_id and dm.user_id=(select auth.uid()) and dm.is_active=true)));

drop policy if exists stocktake_company_scope on public.erp_stocktake_sessions;
create policy stocktake_company_scope on public.erp_stocktake_sessions for all to authenticated
using(public.has_company_permission(company_id,'stocktake.manage') and public.has_branch_access(branch_id))
with check(public.has_company_permission(company_id,'stocktake.manage') and public.has_branch_access(branch_id));
create policy stocktake_company_read on public.erp_stocktake_sessions for select to authenticated
using(public.has_company_permission(company_id,'stocktake.read') and public.has_branch_access(branch_id));

drop policy if exists stocktake_lines_scope on public.erp_stocktake_lines;
create policy stocktake_lines_scope on public.erp_stocktake_lines for all to authenticated
using(exists(select 1 from public.erp_stocktake_sessions s where s.id=session_id and public.has_company_permission(s.company_id,'stocktake.manage') and public.has_branch_access(s.branch_id)))
with check(exists(select 1 from public.erp_stocktake_sessions s where s.id=session_id and public.has_company_permission(s.company_id,'stocktake.manage') and public.has_branch_access(s.branch_id)));

drop policy if exists department_memberships_scope on public.department_memberships;
create policy department_memberships_scope on public.department_memberships for all to authenticated
using(public.has_company_permission(company_id,'departments.manage') or user_id=(select auth.uid()))
with check(public.has_company_permission(company_id,'departments.manage'));

drop policy if exists partner_grants_scope on public.partner_access_grants;
create policy partner_grants_scope on public.partner_access_grants for all to authenticated
using(public.has_company_permission(company_id,'partnerships.manage'))
with check(public.has_company_permission(company_id,'partnerships.manage'));

drop policy if exists supplier_portal_user_self on public.supplier_portal_users;
create policy supplier_portal_user_self on public.supplier_portal_users for select to authenticated
using(user_id=(select auth.uid()));
drop policy if exists supplier_portal_user_manage on public.supplier_portal_users;
create policy supplier_portal_user_manage on public.supplier_portal_users for all to authenticated
using(exists(select 1 from public.erp_suppliers s where s.id=supplier_id and public.has_company_permission(s.company_id,'suppliers.manage')))
with check(exists(select 1 from public.erp_suppliers s where s.id=supplier_id and public.has_company_permission(s.company_id,'suppliers.manage')));

grant select,insert,update,delete on public.department_memberships,public.partner_access_grants,public.supplier_portal_users to authenticated;
