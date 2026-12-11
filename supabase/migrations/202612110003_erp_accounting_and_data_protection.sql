-- Accounting detail, order lines and sensitive employee-data separation.
alter table public.erp_employees drop column if exists national_id_encrypted;

create table if not exists public.erp_employee_sensitive (
  employee_id uuid primary key references public.erp_employees(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete restrict,
  national_id_ciphertext text,
  date_of_birth date,
  home_address text,
  emergency_contact_ciphertext text,
  updated_at timestamptz not null default now()
);
create table if not exists public.erp_chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  account_code text not null, account_name text not null,
  account_type text not null check(account_type in ('asset','liability','equity','revenue','expense')),
  parent_id uuid references public.erp_chart_of_accounts(id) on delete restrict,
  is_control_account boolean not null default false, is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id,account_code), unique(id,company_id)
);
create table if not exists public.erp_journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.erp_journals(id) on delete restrict,
  company_id uuid not null references public.companies(id) on delete restrict,
  account_id uuid not null, line_description text,
  debit numeric(18,2) not null default 0 check(debit >= 0),
  credit numeric(18,2) not null default 0 check(credit >= 0),
  created_at timestamptz not null default now(),
  foreign key(account_id,company_id) references public.erp_chart_of_accounts(id,company_id) on delete restrict,
  check((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);
create table if not exists public.erp_purchase_order_lines (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.erp_purchase_orders(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete restrict, line_no integer not null,
  item_description text not null, quantity numeric(18,4) not null check(quantity > 0), unit_code text not null,
  unit_price numeric(18,4) not null check(unit_price >= 0), tax_rate numeric(7,4) not null default 0 check(tax_rate between 0 and 100),
  line_subtotal numeric(18,2) generated always as (round(quantity*unit_price,2)) stored,
  line_tax numeric(18,2) generated always as (round(quantity*unit_price*tax_rate/100,2)) stored, unique(order_id,line_no)
);
create table if not exists public.erp_sales_order_lines (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.erp_sales_orders(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete restrict, line_no integer not null,
  item_description text not null, quantity numeric(18,4) not null check(quantity > 0), unit_code text not null,
  unit_price numeric(18,4) not null check(unit_price >= 0), tax_rate numeric(7,4) not null default 0 check(tax_rate between 0 and 100),
  line_subtotal numeric(18,2) generated always as (round(quantity*unit_price,2)) stored,
  line_tax numeric(18,2) generated always as (round(quantity*unit_price*tax_rate/100,2)) stored, unique(order_id,line_no)
);

create or replace function public.erp_refresh_order_totals()
returns trigger language plpgsql set search_path=public as $$
declare target_order uuid;
begin
 target_order:=coalesce(new.order_id,old.order_id);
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
 return coalesce(new,old);
end; $$;
drop trigger if exists purchase_order_lines_totals on public.erp_purchase_order_lines;
create trigger purchase_order_lines_totals after insert or update or delete on public.erp_purchase_order_lines for each row execute function public.erp_refresh_order_totals();
drop trigger if exists sales_order_lines_totals on public.erp_sales_order_lines;
create trigger sales_order_lines_totals after insert or update or delete on public.erp_sales_order_lines for each row execute function public.erp_refresh_order_totals();

create or replace function public.erp_validate_journal_posting()
returns trigger language plpgsql set search_path=public as $$
declare d numeric(18,2); c numeric(18,2);
begin
 if new.status='posted' and (tg_op='INSERT' or old.status is distinct from 'posted') then
  select coalesce(sum(debit),0),coalesce(sum(credit),0) into d,c from public.erp_journal_lines where journal_id=new.id;
  if d<=0 or d<>c then raise exception 'لا يمكن ترحيل القيد: يجب تساوي إجمالي المدين والدائن وأن يكون المجموع أكبر من صفر'; end if;
  new.total_debit:=d; new.total_credit:=c; new.posted_at:=coalesce(new.posted_at,now()); new.posted_by:=coalesce(new.posted_by,auth.uid());
 end if;
 return new;
end; $$;
drop trigger if exists validate_journal_posting on public.erp_journals;
create trigger validate_journal_posting before insert or update on public.erp_journals for each row execute function public.erp_validate_journal_posting();

create or replace function public.erp_prevent_posted_journal_line_change()
returns trigger language plpgsql set search_path=public as $$
declare parent_status text; target_id uuid;
begin
 target_id:=coalesce(new.journal_id,old.journal_id);
 select status into parent_status from public.erp_journals where id=target_id;
 if parent_status in ('posted','reversed') then raise exception 'لا يمكن تعديل سطور قيد مرحل؛ استخدم قيداً عكسياً'; end if;
 return coalesce(new,old);
end; $$;
drop trigger if exists protect_posted_journal_lines on public.erp_journal_lines;
create trigger protect_posted_journal_lines before insert or update or delete on public.erp_journal_lines for each row execute function public.erp_prevent_posted_journal_line_change();

alter table public.erp_employee_sensitive enable row level security;
alter table public.erp_chart_of_accounts enable row level security;
alter table public.erp_journal_lines enable row level security;
alter table public.erp_purchase_order_lines enable row level security;
alter table public.erp_sales_order_lines enable row level security;

create policy employee_sensitive_scope on public.erp_employee_sensitive for all to authenticated using(public.has_company_permission(company_id,'hr.manage')) with check(public.has_company_permission(company_id,'hr.manage'));
create policy employee_sensitive_payroll_read on public.erp_employee_sensitive for select to authenticated using(public.has_company_permission(company_id,'hr.payroll.read'));
create policy chart_accounts_scope on public.erp_chart_of_accounts for all to authenticated using(public.has_company_permission(company_id,'finance.manage')) with check(public.has_company_permission(company_id,'finance.manage'));
create policy chart_accounts_read on public.erp_chart_of_accounts for select to authenticated using(public.has_company_permission(company_id,'finance.read'));
create policy journal_lines_scope on public.erp_journal_lines for all to authenticated
using(exists(select 1 from public.erp_journals j where j.id=journal_id and public.has_company_permission(j.company_id,'finance.manage') and public.has_branch_access(j.branch_id)))
with check(exists(select 1 from public.erp_journals j where j.id=journal_id and j.company_id=erp_journal_lines.company_id and public.has_company_permission(j.company_id,'finance.manage') and public.has_branch_access(j.branch_id)));
create policy purchase_order_lines_scope on public.erp_purchase_order_lines for all to authenticated
using(exists(select 1 from public.erp_purchase_orders o where o.id=order_id and o.company_id=erp_purchase_order_lines.company_id and public.has_company_permission(o.company_id,'purchasing.manage') and public.has_branch_access(o.branch_id)))
with check(exists(select 1 from public.erp_purchase_orders o where o.id=order_id and o.company_id=erp_purchase_order_lines.company_id and o.status='draft' and public.has_company_permission(o.company_id,'purchasing.manage') and public.has_branch_access(o.branch_id)));
create policy sales_order_lines_scope on public.erp_sales_order_lines for all to authenticated
using(exists(select 1 from public.erp_sales_orders o where o.id=order_id and o.company_id=erp_sales_order_lines.company_id and public.has_company_permission(o.company_id,'sales.manage') and public.has_branch_access(o.branch_id)))
with check(exists(select 1 from public.erp_sales_orders o where o.id=order_id and o.company_id=erp_sales_order_lines.company_id and o.status='draft' and public.has_company_permission(o.company_id,'sales.manage') and public.has_branch_access(o.branch_id)));

grant select,insert,update,delete on public.erp_chart_of_accounts,public.erp_journal_lines,public.erp_purchase_order_lines,public.erp_sales_order_lines to authenticated;
grant select on public.erp_employee_sensitive to authenticated;

drop policy if exists announcements_author_manage on public.erp_announcements;
create policy announcements_author_manage on public.erp_announcements for all to authenticated
using(author_user_id=(select auth.uid()) and ((company_id is null and public.is_platform_admin()) or (company_id is not null and public.has_company_permission(company_id,'communications.publish'))))
with check(author_user_id=(select auth.uid()) and ((company_id is null and public.is_platform_admin()) or (company_id is not null and public.has_company_permission(company_id,'communications.publish'))));

create index if not exists department_memberships_user_idx on public.department_memberships(user_id,company_id,is_active);
create index if not exists partner_grants_user_idx on public.partner_access_grants(user_id,company_id,module_key);
create index if not exists journal_lines_journal_idx on public.erp_journal_lines(journal_id);
create index if not exists purchase_order_lines_order_idx on public.erp_purchase_order_lines(order_id);
create index if not exists sales_order_lines_order_idx on public.erp_sales_order_lines(order_id);
