-- Company profile: shared identity and contact details visible to all active company members.
alter table public.companies
  add column if not exists logo_url text,
  add column if not exists description text,
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists website text,
  add column if not exists address text,
  add column if not exists contact_person text;

drop policy if exists companies_company_admin_update_profile on public.companies;
create policy companies_company_admin_update_profile on public.companies
for update to authenticated
using (
  exists (
    select 1 from public.branch_memberships m
    where m.company_id = companies.id
      and m.user_id = (select auth.uid())
      and m.is_active = true
      and m.role_key = 'company_admin'
  )
)
with check (
  exists (
    select 1 from public.branch_memberships m
    where m.company_id = companies.id
      and m.user_id = (select auth.uid())
      and m.is_active = true
      and m.role_key = 'company_admin'
  )
);

-- Public logo URLs are readable by all employees; only active company admins can write to their folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-assets', 'company-assets', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists company_assets_public_read on storage.objects;
create policy company_assets_public_read on storage.objects
for select using (bucket_id = 'company-assets');

drop policy if exists company_assets_admin_upload on storage.objects;
create policy company_assets_admin_upload on storage.objects
for insert to authenticated
with check (
  bucket_id = 'company-assets'
  and exists (
    select 1 from public.branch_memberships m
    where m.company_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid())
      and m.is_active = true
      and m.role_key = 'company_admin'
  )
);

drop policy if exists company_assets_admin_update on storage.objects;
create policy company_assets_admin_update on storage.objects
for update to authenticated
using (
  bucket_id = 'company-assets'
  and exists (
    select 1 from public.branch_memberships m
    where m.company_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid())
      and m.is_active = true
      and m.role_key = 'company_admin'
  )
)
with check (
  bucket_id = 'company-assets'
  and exists (
    select 1 from public.branch_memberships m
    where m.company_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid())
      and m.is_active = true
      and m.role_key = 'company_admin'
  )
);

drop policy if exists company_assets_admin_delete on storage.objects;
create policy company_assets_admin_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'company-assets'
  and exists (
    select 1 from public.branch_memberships m
    where m.company_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid())
      and m.is_active = true
      and m.role_key = 'company_admin'
  )
);
