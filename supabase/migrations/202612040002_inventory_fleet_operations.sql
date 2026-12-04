-- ERP Phase 2: inventory, fleet and daily operations
-- Safe to apply after 202612040001_core_identity_organization.sql.

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  sku text not null,
  name text not null,
  category text not null default 'raw_material',
  unit text not null default 'ton',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id, sku),
  check (length(trim(name)) >= 2),
  check (category in ('raw_material','finished_good','spare_part','other'))
);

create table if not exists public.warehouses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  code text not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(branch_id, code),
  unique(id, branch_id),
  foreign key(branch_id, company_id) references public.branches(id, company_id) on delete restrict,
  check (length(trim(name)) >= 2)
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  warehouse_id uuid not null,
  item_id uuid not null references public.items(id) on delete restrict,
  movement_type text not null check (movement_type in ('receipt','issue','adjustment')),
  quantity numeric(14,3) not null check (quantity > 0),
  adjustment_effect smallint,
  reference_no text,
  counterparty text,
  notes text,
  movement_date date not null default current_date,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key(branch_id, company_id) references public.branches(id, company_id) on delete restrict,
  foreign key(warehouse_id, branch_id) references public.warehouses(id, branch_id) on delete restrict,
  check ((movement_type = 'adjustment' and adjustment_effect in (-1,1)) or
         (movement_type <> 'adjustment' and adjustment_effect is null))
);

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  driver_code text not null,
  full_name text not null,
  phone text,
  national_id_last4 text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(branch_id, driver_code),
  unique(id, branch_id),
  foreign key(branch_id, company_id) references public.branches(id, company_id) on delete restrict,
  check (length(trim(full_name)) >= 3),
  check (national_id_last4 is null or national_id_last4 ~ '^[0-9]{4}$')
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  plate_no text not null,
  vehicle_type text not null default 'truck',
  capacity_ton numeric(10,2),
  status text not null default 'available' check (status in ('available','on_trip','maintenance','inactive')),
  license_expiry date,
  notes text,
  created_at timestamptz not null default now(),
  unique(branch_id, plate_no),
  unique(id, branch_id),
  foreign key(branch_id, company_id) references public.branches(id, company_id) on delete restrict,
  check (capacity_ton is null or capacity_ton > 0)
);

create table if not exists public.daily_operations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  operation_date date not null default current_date,
  shift text not null default 'day' check (shift in ('day','night')),
  vehicle_id uuid not null,
  driver_id uuid not null,
  trip_count integer not null default 1 check (trip_count between 1 and 100),
  origin text,
  destination text,
  cargo_type text,
  net_weight_ton numeric(14,3) check (net_weight_ton is null or net_weight_ton >= 0),
  bill_of_lading_no text,
  status text not null default 'draft' check (status in ('draft','approved','cancelled')),
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(branch_id, company_id) references public.branches(id, company_id) on delete restrict,
  foreign key(vehicle_id, branch_id) references public.vehicles(id, branch_id) on delete restrict,
  foreign key(driver_id, branch_id) references public.drivers(id, branch_id) on delete restrict
);

create index if not exists items_company_idx on public.items(company_id, is_active);
create index if not exists warehouses_branch_idx on public.warehouses(branch_id, is_active);
create index if not exists stock_movements_branch_date_idx on public.stock_movements(branch_id, movement_date desc);
create index if not exists stock_movements_item_idx on public.stock_movements(item_id, movement_date desc);
create index if not exists vehicles_branch_status_idx on public.vehicles(branch_id, status);
create index if not exists drivers_branch_active_idx on public.drivers(branch_id, is_active);
create index if not exists daily_operations_branch_date_idx on public.daily_operations(branch_id, operation_date desc);
create index if not exists daily_operations_driver_date_idx on public.daily_operations(driver_id, operation_date desc);
create index if not exists daily_operations_vehicle_date_idx on public.daily_operations(vehicle_id, operation_date desc);

alter table public.items enable row level security;
alter table public.warehouses enable row level security;
alter table public.stock_movements enable row level security;
alter table public.drivers enable row level security;
alter table public.vehicles enable row level security;
alter table public.daily_operations enable row level security;

drop policy if exists items_select_scope on public.items;
create policy items_select_scope on public.items for select to authenticated
using (public.is_platform_admin() or public.has_company_access(company_id));
drop policy if exists items_manage_scope on public.items;
create policy items_manage_scope on public.items for all to authenticated
using (public.is_platform_admin() or exists (
  select 1 from public.branch_memberships m where m.user_id=auth.uid()
  and m.company_id=items.company_id and m.is_active and m.role_key in ('company_admin','branch_manager','warehouse_manager')
))
with check (public.is_platform_admin() or exists (
  select 1 from public.branch_memberships m where m.user_id=auth.uid()
  and m.company_id=items.company_id and m.is_active and m.role_key in ('company_admin','branch_manager','warehouse_manager')
));

drop policy if exists warehouses_select_scope on public.warehouses;
create policy warehouses_select_scope on public.warehouses for select to authenticated
using (public.has_branch_access(branch_id));
drop policy if exists warehouses_manage_scope on public.warehouses;
create policy warehouses_manage_scope on public.warehouses for all to authenticated
using (public.has_branch_permission(branch_id,'inventory.manage'))
with check (public.has_branch_permission(branch_id,'inventory.manage'));

drop policy if exists stock_movements_select_scope on public.stock_movements;
create policy stock_movements_select_scope on public.stock_movements for select to authenticated
using (public.has_branch_permission(branch_id,'inventory.read'));
drop policy if exists stock_movements_insert_scope on public.stock_movements;
create policy stock_movements_insert_scope on public.stock_movements for insert to authenticated
with check (public.has_branch_permission(branch_id,'inventory.manage') and created_by=auth.uid());

drop policy if exists drivers_select_scope on public.drivers;
create policy drivers_select_scope on public.drivers for select to authenticated
using (public.has_branch_permission(branch_id,'fleet.read'));
drop policy if exists drivers_manage_scope on public.drivers;
create policy drivers_manage_scope on public.drivers for all to authenticated
using (public.has_branch_permission(branch_id,'fleet.manage'))
with check (public.has_branch_permission(branch_id,'fleet.manage'));

drop policy if exists vehicles_select_scope on public.vehicles;
create policy vehicles_select_scope on public.vehicles for select to authenticated
using (public.has_branch_permission(branch_id,'fleet.read'));
drop policy if exists vehicles_manage_scope on public.vehicles;
create policy vehicles_manage_scope on public.vehicles for all to authenticated
using (public.has_branch_permission(branch_id,'fleet.manage'))
with check (public.has_branch_permission(branch_id,'fleet.manage'));

drop policy if exists operations_select_scope on public.daily_operations;
create policy operations_select_scope on public.daily_operations for select to authenticated
using (public.has_branch_permission(branch_id,'operations.read'));
drop policy if exists operations_insert_scope on public.daily_operations;
create policy operations_insert_scope on public.daily_operations for insert to authenticated
with check (public.has_branch_permission(branch_id,'operations.manage') and created_by=auth.uid());
drop policy if exists operations_update_scope on public.daily_operations;
create policy operations_update_scope on public.daily_operations for update to authenticated
using (public.has_branch_permission(branch_id,'operations.manage'))
with check (public.has_branch_permission(branch_id,'operations.manage'));

grant select, insert, update on public.items, public.warehouses, public.drivers, public.vehicles to authenticated;
grant select, insert on public.stock_movements to authenticated;
grant select, insert, update on public.daily_operations to authenticated;

-- Stock balances are calculated from immutable movement rows.
create or replace view public.inventory_balances
with (security_invoker = true) as
select
  sm.company_id, sm.branch_id, sm.warehouse_id, sm.item_id,
  sum(case
    when sm.movement_type='receipt' then sm.quantity
    when sm.movement_type='issue' then -sm.quantity
    when sm.movement_type='adjustment' then sm.quantity * sm.adjustment_effect
    else 0 end) as balance
from public.stock_movements sm
group by sm.company_id, sm.branch_id, sm.warehouse_id, sm.item_id;

grant select on public.inventory_balances to authenticated;

-- Weekly/monthly trips and driver attendance derive from saved daily operations.
create or replace view public.driver_operation_summary
with (security_invoker = true) as
select
  d.id as driver_id, d.branch_id, d.full_name,
  count(distinct o.operation_date) filter (where o.status='approved') as attendance_days,
  coalesce(sum(o.trip_count) filter (where o.status='approved' and o.operation_date >= date_trunc('week', current_date)::date),0) as trips_this_week,
  coalesce(sum(o.trip_count) filter (where o.status='approved' and o.operation_date >= date_trunc('month', current_date)::date),0) as trips_this_month
from public.drivers d
left join public.daily_operations o on o.driver_id=d.id and o.branch_id=d.branch_id
group by d.id, d.branch_id, d.full_name;

grant select on public.driver_operation_summary to authenticated;
