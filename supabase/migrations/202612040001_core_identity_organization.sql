-- ERP Core: companies, branches, profiles, memberships and authorization.
-- Apply via Supabase SQL Editor or Supabase CLI after creating a project.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint companies_name_nonempty check (length(trim(name)) >= 2),
  constraint companies_code_format check (code ~ '^[A-Z0-9_-]{2,20}$')
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  name text not null,
  code text not null,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, code),
  unique(id, company_id),
  constraint branches_name_nonempty check (length(trim(name)) >= 2),
  constraint branches_code_format check (code ~ '^[A-Z0-9_-]{2,20}$')
);

create table if not exists public.branch_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  role_key text not null check (role_key in (
    'company_admin','branch_manager','operations_officer','warehouse_manager',
    'warehouse_keeper','fleet_officer','weighbridge_operator','quality_officer',
    'accountant','auditor','viewer'
  )),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(user_id, branch_id),
  constraint membership_branch_company_fk foreign key(branch_id, company_id)
    references public.branches(id, company_id) on delete restrict
);

create table if not exists public.permissions (
  key text primary key,
  label text not null,
  module text not null
);

create table if not exists public.role_permissions (
  role_key text not null,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key(role_key, permission_key)
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  action text not null,
  entity_table text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists branch_memberships_user_idx on public.branch_memberships(user_id, is_active);
create index if not exists branch_memberships_branch_idx on public.branch_memberships(branch_id, is_active);
create index if not exists audit_logs_branch_created_idx on public.audit_logs(branch_id, created_at desc);

insert into public.permissions(key,label,module) values
 ('organization.read','عرض الشركات والفروع','organization'),
 ('organization.manage','إدارة الشركات والفروع','organization'),
 ('users.read','عرض المستخدمين','users'),
 ('users.manage','إدارة المستخدمين والصلاحيات','users'),
 ('operations.read','عرض التشغيل','operations'),
 ('operations.manage','إدارة التشغيل','operations'),
 ('inventory.read','عرض المخزون','inventory'),
 ('inventory.manage','إدارة المخزون','inventory'),
 ('fleet.read','عرض السيارات والسائقين','fleet'),
 ('fleet.manage','إدارة السيارات والسائقين','fleet'),
 ('reports.read','عرض التقارير','reports'),
 ('audit.read','عرض سجل المراجعة','audit')
on conflict (key) do nothing;

insert into public.role_permissions(role_key,permission_key)
select roles.role_key, p.key
from (values
 ('company_admin'),('branch_manager'),('operations_officer'),('warehouse_manager'),
 ('warehouse_keeper'),('fleet_officer'),('weighbridge_operator'),('quality_officer'),
 ('accountant'),('auditor'),('viewer')
) as roles(role_key)
cross join public.permissions p
where
 (roles.role_key='company_admin' and p.key <> 'audit.read')
 or (roles.role_key='branch_manager' and p.key in ('organization.read','users.read','operations.read','operations.manage','inventory.read','inventory.manage','fleet.read','fleet.manage','reports.read','audit.read'))
 or (roles.role_key='operations_officer' and p.key in ('operations.read','operations.manage','fleet.read','reports.read'))
 or (roles.role_key='warehouse_manager' and p.key in ('inventory.read','inventory.manage','reports.read'))
 or (roles.role_key='warehouse_keeper' and p.key in ('inventory.read','inventory.manage'))
 or (roles.role_key='fleet_officer' and p.key in ('fleet.read','fleet.manage','operations.read','operations.manage','reports.read'))
 or (roles.role_key='weighbridge_operator' and p.key in ('operations.read','operations.manage','reports.read'))
 or (roles.role_key='quality_officer' and p.key in ('operations.read','reports.read'))
 or (roles.role_key='accountant' and p.key in ('reports.read','operations.read','inventory.read','fleet.read'))
 or (roles.role_key='auditor' and p.key in ('organization.read','users.read','operations.read','inventory.read','fleet.read','reports.read','audit.read'))
 or (roles.role_key='viewer' and p.key in ('organization.read','operations.read','inventory.read','fleet.read','reports.read'))
on conflict do nothing;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_platform_admin = true);
$$;

create or replace function public.has_company_access(target_company uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.is_platform_admin() or exists (
    select 1 from public.branch_memberships m
    where m.user_id = (select auth.uid()) and m.company_id = target_company and m.is_active = true
  );
$$;

create or replace function public.has_branch_access(target_branch uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.is_platform_admin() or exists (
    select 1 from public.branch_memberships m
    where m.user_id = (select auth.uid()) and m.branch_id = target_branch and m.is_active = true
  );
$$;

create or replace function public.has_branch_permission(target_branch uuid, permission text)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.is_platform_admin() or exists (
    select 1 from public.branch_memberships m
    join public.role_permissions rp on rp.role_key = m.role_key
    where m.user_id = (select auth.uid()) and m.branch_id = target_branch
      and m.is_active = true and rp.permission_key = permission
  );
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  -- Allow trusted SQL-editor/service-role bootstrap when no end-user JWT is present.
  -- Authenticated non-admin users cannot change their own platform-admin flag.
  if auth.uid() is not null and not public.is_platform_admin() then
    new.is_platform_admin := old.is_platform_admin;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_profile_privileges_trigger on public.profiles;
create trigger protect_profile_privileges_trigger before update on public.profiles
for each row execute procedure public.protect_profile_privileges();

alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.branches enable row level security;
alter table public.branch_memberships enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists profiles_select_self_or_admin on public.profiles;
create policy profiles_select_self_or_admin on public.profiles
for select to authenticated using (id = (select auth.uid()) or public.is_platform_admin());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
for update to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists companies_select_scope on public.companies;
create policy companies_select_scope on public.companies
for select to authenticated using (public.has_company_access(id));

drop policy if exists companies_platform_admin_insert on public.companies;
create policy companies_platform_admin_insert on public.companies
for insert to authenticated with check (public.is_platform_admin());

drop policy if exists companies_platform_admin_update on public.companies;
create policy companies_platform_admin_update on public.companies
for update to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists branches_select_scope on public.branches;
create policy branches_select_scope on public.branches
for select to authenticated using (public.has_company_access(company_id));

drop policy if exists branches_platform_admin_insert on public.branches;
create policy branches_platform_admin_insert on public.branches
for insert to authenticated with check (public.is_platform_admin());

drop policy if exists branches_platform_admin_update on public.branches;
create policy branches_platform_admin_update on public.branches
for update to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists memberships_select_scope on public.branch_memberships;
create policy memberships_select_scope on public.branch_memberships
for select to authenticated using (
  public.is_platform_admin() or user_id = (select auth.uid()) or public.has_branch_access(branch_id)
);

drop policy if exists memberships_platform_admin_manage on public.branch_memberships;
create policy memberships_platform_admin_manage on public.branch_memberships
for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists permissions_read_authenticated on public.permissions;
create policy permissions_read_authenticated on public.permissions
for select to authenticated using (true);

drop policy if exists role_permissions_read_authenticated on public.role_permissions;
create policy role_permissions_read_authenticated on public.role_permissions
for select to authenticated using (true);

drop policy if exists audit_select_admin_or_auditor on public.audit_logs;
create policy audit_select_admin_or_auditor on public.audit_logs
for select to authenticated using (
  public.is_platform_admin() or
  (branch_id is not null and public.has_branch_permission(branch_id,'audit.read'))
);

revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.companies to authenticated;
grant select, insert, update on public.branches to authenticated;
grant select on public.branch_memberships, public.permissions, public.role_permissions to authenticated;

-- Only trusted database administrators should grant platform-admin status.
-- The initial administrator is bootstrapped manually using the documented SQL.
