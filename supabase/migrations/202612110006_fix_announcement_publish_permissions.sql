-- Fix announcement publishing for authorized company and branch administrators.
-- The UI role check and RLS authorization now use the same active membership source.
create or replace function public.can_publish_erp_announcement(
  target_company uuid,
  target_branch uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_platform_admin()
    or exists (
      select 1
      from public.branch_memberships m
      where m.user_id = (select auth.uid())
        and m.company_id = target_company
        and m.is_active = true
        and m.role_key in ('company_admin', 'branch_manager')
        and (target_branch is null or m.branch_id = target_branch)
    );
$$;

revoke all on function public.can_publish_erp_announcement(uuid, uuid) from public;
grant execute on function public.can_publish_erp_announcement(uuid, uuid) to authenticated;

drop policy if exists announcements_author_manage on public.erp_announcements;
drop policy if exists announcements_admin_insert on public.erp_announcements;
drop policy if exists announcements_admin_update on public.erp_announcements;
drop policy if exists announcements_admin_delete on public.erp_announcements;

create policy announcements_admin_insert
on public.erp_announcements
for insert
to authenticated
with check (
  author_user_id = (select auth.uid())
  and company_id is not null
  and public.can_publish_erp_announcement(company_id, branch_id)
);

create policy announcements_admin_update
on public.erp_announcements
for update
to authenticated
using (
  author_user_id = (select auth.uid())
  and company_id is not null
  and public.can_publish_erp_announcement(company_id, branch_id)
)
with check (
  author_user_id = (select auth.uid())
  and company_id is not null
  and public.can_publish_erp_announcement(company_id, branch_id)
);

create policy announcements_admin_delete
on public.erp_announcements
for delete
to authenticated
using (
  author_user_id = (select auth.uid())
  and company_id is not null
  and public.can_publish_erp_announcement(company_id, branch_id)
);

grant select, insert, update, delete on public.erp_announcements to authenticated;
