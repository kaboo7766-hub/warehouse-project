-- Enterprise ERP expansion foundation.
-- Additive migration: preserves the existing operations, warehouse and identity schema.
create extension if not exists pgcrypto;

create table if not exists public.company_departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid,
  name text not null,
  code text not null,
  manager_user_id uuid references auth.users(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, code),
  unique(id, company_id),
  foreign key(branch_id, company_id) references public.branches(id, company_id) on delete restrict,
  check(length(trim(name)) >= 2),
  check(code ~ '^[A-Z0-9_-]{2,24}$')
);

create table if not exists public.company_partnerships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  partner_company_id uuid references public.companies(id) on delete restrict,
  partner_name text not null,
  relationship_type text not null check (relationship_type in ('strategic','joint_venture','affiliate','supplier','distributor','other')),
  ownership_percent numeric(7,4) check (ownership_percent is null or ownership_percent between 0 and 100),
  contract_reference text,
  starts_on date,
  ends_on date,
  visibility_scope jsonb not null default '{"modules":[],"branches":[]}'::jsonb,
  status text not null default 'active' check (status in ('draft','active','suspended','ended')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(partner_company_id is null or partner_company_id <> company_id),
  check(ends_on is null or starts_on is null or ends_on >= starts_on)
);

create table if not exists public.erp_suppliers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  supplier_code text not null,
  legal_name text not null,
  tax_number text,
  email text,
  phone text,
  address text,
  payment_terms_days integer not null default 0 check(payment_terms_days >= 0),
  credit_limit numeric(18,2) not null default 0 check(credit_limit >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id,supplier_code),
  unique(id,company_id)
);

create table if not exists public.erp_customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  customer_code text not null,
  legal_name text not null,
  tax_number text,
  email text,
  phone text,
  address text,
  payment_terms_days integer not null default 0 check(payment_terms_days >= 0),
  credit_limit numeric(18,2) not null default 0 check(credit_limit >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id,customer_code),
  unique(id,company_id)
);

create table if not exists public.erp_purchase_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  supplier_id uuid not null,
  document_no text not null,
  order_date date not null default current_date,
  expected_date date,
  currency_code char(3) not null default 'EGP',
  subtotal numeric(18,2) not null default 0 check(subtotal >= 0),
  tax_total numeric(18,2) not null default 0 check(tax_total >= 0),
  grand_total numeric(18,2) generated always as (subtotal + tax_total) stored,
  status text not null default 'draft' check(status in ('draft','submitted','approved','partially_received','received','rejected','cancelled')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique(company_id,document_no),
  foreign key(branch_id,company_id) references public.branches(id,company_id) on delete restrict,
  foreign key(supplier_id,company_id) references public.erp_suppliers(id,company_id) on delete restrict,
  unique(id,company_id)
);

create table if not exists public.erp_sales_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  customer_id uuid not null,
  document_no text not null,
  order_date date not null default current_date,
  delivery_date date,
  currency_code char(3) not null default 'EGP',
  subtotal numeric(18,2) not null default 0 check(subtotal >= 0),
  tax_total numeric(18,2) not null default 0 check(tax_total >= 0),
  grand_total numeric(18,2) generated always as (subtotal + tax_total) stored,
  status text not null default 'draft' check(status in ('draft','submitted','approved','partially_delivered','delivered','invoiced','rejected','cancelled')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique(company_id,document_no),
  foreign key(branch_id,company_id) references public.branches(id,company_id) on delete restrict,
  foreign key(customer_id,company_id) references public.erp_customers(id,company_id) on delete restrict,
  unique(id,company_id)
);

create table if not exists public.erp_employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid,
  department_id uuid,
  employee_no text not null,
  full_name text not null,
  national_id_encrypted text,
  work_email text,
  phone text,
  job_title text,
  employment_type text not null default 'full_time' check(employment_type in ('full_time','part_time','contract','temporary')),
  hire_date date,
  employment_status text not null default 'active' check(employment_status in ('active','on_leave','suspended','terminated')),
  linked_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id,employee_no),
  foreign key(branch_id,company_id) references public.branches(id,company_id) on delete restrict,
  foreign key(department_id,company_id) references public.company_departments(id,company_id) on delete restrict,
  unique(id,company_id)
);

create table if not exists public.erp_journals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  journal_no text not null,
  journal_date date not null default current_date,
  source_type text,
  source_id uuid,
  currency_code char(3) not null default 'EGP',
  status text not null default 'draft' check(status in ('draft','posted','reversed')),
  description text,
  total_debit numeric(18,2) not null default 0 check(total_debit >= 0),
  total_credit numeric(18,2) not null default 0 check(total_credit >= 0),
  created_by uuid references auth.users(id) on delete set null,
  posted_by uuid references auth.users(id) on delete set null,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  unique(company_id,journal_no),
  foreign key(branch_id,company_id) references public.branches(id,company_id) on delete restrict,
  check(status <> 'posted' or (total_debit > 0 and total_debit = total_credit))
);

create table if not exists public.erp_announcements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete restrict,
  branch_id uuid,
  department_id uuid,
  author_user_id uuid not null references auth.users(id) on delete restrict,
  title text not null,
  body text not null,
  audience_type text not null check(audience_type in ('group_employees','company_employees','branch_employees','department_employees','all_suppliers','selected_suppliers','partners')),
  priority text not null default 'normal' check(priority in ('low','normal','high','urgent')),
  status text not null default 'draft' check(status in ('draft','scheduled','published','archived')),
  publish_at timestamptz,
  expires_at timestamptz,
  requires_acknowledgement boolean not null default false,
  attachment_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(branch_id,company_id) references public.branches(id,company_id) on delete restrict,
  foreign key(department_id,company_id) references public.company_departments(id,company_id) on delete restrict,
  check(length(trim(title)) between 3 and 180),
  check(expires_at is null or publish_at is null or expires_at > publish_at)
);

create table if not exists public.erp_announcement_receipts (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.erp_announcements(id) on delete cascade,
  recipient_user_id uuid references auth.users(id) on delete cascade,
  recipient_supplier_id uuid references public.erp_suppliers(id) on delete cascade,
  delivered_at timestamptz not null default now(),
  read_at timestamptz,
  acknowledged_at timestamptz,
  check((recipient_user_id is not null)::integer + (recipient_supplier_id is not null)::integer = 1)
);

create table if not exists public.erp_stocktake_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  branch_id uuid not null,
  warehouse_id uuid,
  count_no text not null,
  count_type text not null check(count_type in ('monthly','half_yearly','annual','cycle','ad_hoc')),
  cutoff_at timestamptz not null default now(),
  status text not null default 'planned' check(status in ('planned','counting','recount_required','under_review','approved','posted','cancelled')),
  freeze_movements boolean not null default true,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  unique(company_id,count_no),
  foreign key(branch_id,company_id) references public.branches(id,company_id) on delete restrict
);

create table if not exists public.erp_stocktake_lines (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.erp_stocktake_sessions(id) on delete cascade,
  item_id uuid not null,
  location_code text,
  batch_no text,
  book_quantity numeric(18,4) not null check(book_quantity >= 0),
  counted_quantity numeric(18,4) check(counted_quantity is null or counted_quantity >= 0),
  variance_quantity numeric(18,4) generated always as (case when counted_quantity is null then null else counted_quantity-book_quantity end) stored,
  variance_reason text,
  counted_by uuid references auth.users(id) on delete set null,
  recounted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(session_id,item_id,location_code,batch_no)
);

create index if not exists company_departments_company_idx on public.company_departments(company_id,branch_id);
create index if not exists company_partnerships_company_idx on public.company_partnerships(company_id,status);
create index if not exists erp_suppliers_company_idx on public.erp_suppliers(company_id,is_active);
create index if not exists erp_customers_company_idx on public.erp_customers(company_id,is_active);
create index if not exists erp_purchase_orders_branch_date_idx on public.erp_purchase_orders(branch_id,order_date desc);
create index if not exists erp_sales_orders_branch_date_idx on public.erp_sales_orders(branch_id,order_date desc);
create index if not exists erp_employees_company_idx on public.erp_employees(company_id,branch_id,employment_status);
create index if not exists erp_journals_branch_date_idx on public.erp_journals(branch_id,journal_date desc);
create index if not exists erp_announcements_audience_idx on public.erp_announcements(status,audience_type,publish_at desc);
create index if not exists erp_announcement_receipts_user_idx on public.erp_announcement_receipts(recipient_user_id,read_at);
create index if not exists erp_stocktake_branch_idx on public.erp_stocktake_sessions(branch_id,status,cutoff_at desc);
create index if not exists erp_stocktake_lines_session_idx on public.erp_stocktake_lines(session_id);

-- RLS is enabled now; policies are intentionally conservative and use existing tenant access helpers.
do $$
declare t text;
begin
  foreach t in array array[
    'company_departments','company_partnerships','erp_suppliers','erp_customers',
    'erp_purchase_orders','erp_sales_orders','erp_employees','erp_journals',
    'erp_announcements','erp_announcement_receipts','erp_stocktake_sessions','erp_stocktake_lines'
  ] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

drop policy if exists departments_company_read on public.company_departments;
create policy departments_company_read on public.company_departments for select to authenticated using(public.has_company_access(company_id));
drop policy if exists departments_company_manage on public.company_departments;
create policy departments_company_manage on public.company_departments for all to authenticated using(public.is_platform_admin() or public.has_company_access(company_id)) with check(public.is_platform_admin() or public.has_company_access(company_id));

drop policy if exists partnerships_company_read on public.company_partnerships;
create policy partnerships_company_read on public.company_partnerships for select to authenticated using(public.has_company_access(company_id));
drop policy if exists partnerships_company_manage on public.company_partnerships;
create policy partnerships_company_manage on public.company_partnerships for all to authenticated using(public.is_platform_admin() or public.has_company_access(company_id)) with check(public.is_platform_admin() or public.has_company_access(company_id));

drop policy if exists suppliers_company_scope on public.erp_suppliers;
create policy suppliers_company_scope on public.erp_suppliers for all to authenticated using(public.has_company_access(company_id)) with check(public.has_company_access(company_id));
drop policy if exists customers_company_scope on public.erp_customers;
create policy customers_company_scope on public.erp_customers for all to authenticated using(public.has_company_access(company_id)) with check(public.has_company_access(company_id));

drop policy if exists purchase_orders_company_scope on public.erp_purchase_orders;
create policy purchase_orders_company_scope on public.erp_purchase_orders for all to authenticated using(public.has_company_access(company_id) and public.has_branch_access(branch_id)) with check(public.has_company_access(company_id) and public.has_branch_access(branch_id));
drop policy if exists sales_orders_company_scope on public.erp_sales_orders;
create policy sales_orders_company_scope on public.erp_sales_orders for all to authenticated using(public.has_company_access(company_id) and public.has_branch_access(branch_id)) with check(public.has_company_access(company_id) and public.has_branch_access(branch_id));

drop policy if exists employees_company_read on public.erp_employees;
create policy employees_company_read on public.erp_employees for select to authenticated using(public.has_company_access(company_id));
drop policy if exists employees_company_manage on public.erp_employees;
create policy employees_company_manage on public.erp_employees for all to authenticated using(public.is_platform_admin() or public.has_company_access(company_id)) with check(public.is_platform_admin() or public.has_company_access(company_id));

drop policy if exists journals_company_scope on public.erp_journals;
create policy journals_company_scope on public.erp_journals for all to authenticated using(public.has_company_access(company_id) and public.has_branch_access(branch_id)) with check(public.has_company_access(company_id) and public.has_branch_access(branch_id));

drop policy if exists announcements_employee_read on public.erp_announcements;
create policy announcements_employee_read on public.erp_announcements for select to authenticated using(
  status='published' and (company_id is null or public.has_company_access(company_id))
  and (branch_id is null or public.has_branch_access(branch_id))
  and (department_id is null or exists(select 1 from public.company_departments d where d.id=department_id and d.company_id=company_id))
);
drop policy if exists announcements_author_manage on public.erp_announcements;
create policy announcements_author_manage on public.erp_announcements for all to authenticated using(
  author_user_id=(select auth.uid()) and (company_id is null or public.has_company_access(company_id))
) with check(
  author_user_id=(select auth.uid()) and (company_id is null or public.has_company_access(company_id))
);

drop policy if exists announcement_receipts_user_read on public.erp_announcement_receipts;
create policy announcement_receipts_user_read on public.erp_announcement_receipts for select to authenticated using(recipient_user_id=(select auth.uid()));
drop policy if exists announcement_receipts_user_update on public.erp_announcement_receipts;
create policy announcement_receipts_user_update on public.erp_announcement_receipts for update to authenticated using(recipient_user_id=(select auth.uid())) with check(recipient_user_id=(select auth.uid()));

drop policy if exists stocktake_company_scope on public.erp_stocktake_sessions;
create policy stocktake_company_scope on public.erp_stocktake_sessions for all to authenticated using(public.has_company_access(company_id) and public.has_branch_access(branch_id)) with check(public.has_company_access(company_id) and public.has_branch_access(branch_id));
drop policy if exists stocktake_lines_scope on public.erp_stocktake_lines;
create policy stocktake_lines_scope on public.erp_stocktake_lines for all to authenticated using(exists(select 1 from public.erp_stocktake_sessions s where s.id=session_id and public.has_company_access(s.company_id) and public.has_branch_access(s.branch_id))) with check(exists(select 1 from public.erp_stocktake_sessions s where s.id=session_id and public.has_company_access(s.company_id) and public.has_branch_access(s.branch_id)));

grant select,insert,update on public.company_departments,public.company_partnerships,public.erp_suppliers,public.erp_customers,public.erp_purchase_orders,public.erp_sales_orders,public.erp_employees,public.erp_journals,public.erp_announcements,public.erp_announcement_receipts,public.erp_stocktake_sessions,public.erp_stocktake_lines to authenticated;
