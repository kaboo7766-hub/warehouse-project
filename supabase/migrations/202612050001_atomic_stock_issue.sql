-- Atomic stock issue: prevent negative balances and concurrent over-issuing.
create or replace function public.issue_stock_atomic(
  p_branch_id uuid,
  p_warehouse_id uuid,
  p_item_id uuid,
  p_quantity numeric,
  p_reference_no text default null,
  p_counterparty text default null,
  p_movement_date date default current_date
)
returns numeric
language plpgsql
set search_path = public
as $$
declare
  v_company_id uuid;
  v_balance numeric(14,3);
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول.';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'كمية الصرف يجب أن تكون أكبر من صفر.';
  end if;
  if not public.has_branch_permission(p_branch_id, 'inventory.manage') then
    raise exception 'ليس لديك صلاحية اعتماد الصرف في هذا الفرع.';
  end if;

  select w.company_id into v_company_id
  from public.warehouses w
  where w.id = p_warehouse_id and w.branch_id = p_branch_id and w.is_active = true;

  if v_company_id is null then
    raise exception 'المخزن غير موجود أو غير نشط في الفرع المحدد.';
  end if;

  if not exists (
    select 1 from public.items i
    where i.id = p_item_id and i.company_id = v_company_id and i.is_active = true
  ) then
    raise exception 'الصنف غير موجود أو غير نشط في الشركة المحددة.';
  end if;

  -- Serialize issues for the same warehouse/item pair.
  perform pg_advisory_xact_lock(hashtextextended(p_warehouse_id::text || ':' || p_item_id::text, 0));

  select coalesce(sum(
    case
      when sm.movement_type = 'receipt' then sm.quantity
      when sm.movement_type = 'issue' then -sm.quantity
      when sm.movement_type = 'adjustment' then sm.quantity * sm.adjustment_effect
      else 0
    end
  ), 0)
  into v_balance
  from public.stock_movements sm
  where sm.branch_id = p_branch_id
    and sm.warehouse_id = p_warehouse_id
    and sm.item_id = p_item_id;

  if v_balance < p_quantity then
    raise exception 'الرصيد غير كافٍ. المتاح: %، المطلوب صرفه: %', v_balance, p_quantity;
  end if;

  insert into public.stock_movements (
    company_id, branch_id, warehouse_id, item_id, movement_type,
    quantity, reference_no, counterparty, movement_date, created_by
  ) values (
    v_company_id, p_branch_id, p_warehouse_id, p_item_id, 'issue',
    p_quantity, nullif(trim(p_reference_no), ''),
    nullif(trim(p_counterparty), ''), coalesce(p_movement_date, current_date), auth.uid()
  );

  return v_balance - p_quantity;
end;
$$;

revoke all on function public.issue_stock_atomic(uuid, uuid, uuid, numeric, text, text, date) from public;
grant execute on function public.issue_stock_atomic(uuid, uuid, uuid, numeric, text, text, date) to authenticated;
