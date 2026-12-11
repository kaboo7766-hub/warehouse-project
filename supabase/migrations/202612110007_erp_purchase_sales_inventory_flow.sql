-- Connect approved purchase/sales order lines to the existing immutable stock ledger.
-- One operation UUID maps to exactly one stock movement, making retries idempotent.

alter table public.erp_purchase_order_lines
  add column if not exists item_id uuid references public.items(id) on delete restrict,
  add column if not exists received_quantity numeric(18,4) not null default 0
    check (received_quantity >= 0 and received_quantity <= quantity);

alter table public.erp_sales_order_lines
  add column if not exists item_id uuid references public.items(id) on delete restrict,
  add column if not exists delivered_quantity numeric(18,4) not null default 0
    check (delivered_quantity >= 0 and delivered_quantity <= quantity);

alter table public.stock_movements
  add column if not exists source_document_type text,
  add column if not exists source_document_id uuid,
  add column if not exists source_line_id uuid,
  add column if not exists source_operation_id uuid;

create unique index if not exists stock_movements_source_operation_uidx
  on public.stock_movements(source_operation_id)
  where source_operation_id is not null;

create index if not exists purchase_order_lines_item_idx
  on public.erp_purchase_order_lines(item_id);
create index if not exists sales_order_lines_item_idx
  on public.erp_sales_order_lines(item_id);

create or replace function public.erp_receive_purchase_line(
  p_operation_id uuid,
  p_order_id uuid,
  p_line_id uuid,
  p_warehouse_id uuid,
  p_quantity numeric,
  p_reference_no text default null
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line public.erp_purchase_order_lines%rowtype;
  v_order public.erp_purchase_orders%rowtype;
  v_balance numeric(18,4);
  v_new_received numeric(18,4);
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول.'; end if;
  if p_operation_id is null then raise exception 'رقم العملية مطلوب لضمان عدم تكرار الترحيل.'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'كمية الاستلام يجب أن تكون أكبر من صفر.'; end if;

  select * into v_line from public.erp_purchase_order_lines
   where id=p_line_id and order_id=p_order_id for update;
  if not found then raise exception 'بند أمر الشراء غير موجود.'; end if;

  select * into v_order from public.erp_purchase_orders where id=p_order_id for update;
  if v_order.status not in ('approved','partially_received') then
    raise exception 'لا يمكن الاستلام إلا لأمر شراء معتمد.'; end if;
  if v_line.item_id is null then raise exception 'يجب ربط بند الشراء بصنف من دليل الأصناف أولاً.'; end if;
  if not exists(select 1 from public.items i where i.id=v_line.item_id and i.company_id=v_order.company_id and i.is_active) then
    raise exception 'الصنف غير نشط أو لا يتبع شركة أمر الشراء.'; end if;
  if not public.has_company_permission(v_order.company_id,'purchasing.approve')
     or not public.has_branch_permission(v_order.branch_id,'inventory.manage') then
    raise exception 'ليس لديك صلاحية اعتماد الاستلام وتحديث المخزون.'; end if;
  if not exists(select 1 from public.warehouses w where w.id=p_warehouse_id
      and w.branch_id=v_order.branch_id and w.company_id=v_order.company_id and w.is_active) then
    raise exception 'المخزن غير نشط أو لا يتبع فرع أمر الشراء.'; end if;

  if exists(select 1 from public.stock_movements where source_operation_id=p_operation_id) then
    if not exists(select 1 from public.stock_movements where source_operation_id=p_operation_id
      and source_document_type='purchase_receipt' and source_document_id=v_order.id
      and source_line_id=v_line.id and warehouse_id=p_warehouse_id and item_id=v_line.item_id
      and movement_type='receipt' and quantity=p_quantity) then
      raise exception 'رقم العملية مستخدم سابقاً لعملية استلام مختلفة.';
    end if;
    select coalesce(sum(case when movement_type='receipt' then quantity when movement_type='issue' then -quantity else quantity*adjustment_effect end),0)
      into v_balance from public.stock_movements
      where warehouse_id=p_warehouse_id and item_id=v_line.item_id;
    return v_balance;
  end if;

  if v_line.received_quantity + p_quantity > v_line.quantity then
    raise exception 'كمية الاستلام تتجاوز الكمية المتبقية في أمر الشراء.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_warehouse_id::text || ':' || v_line.item_id::text,0));
  insert into public.stock_movements(
    company_id,branch_id,warehouse_id,item_id,movement_type,quantity,
    reference_no,counterparty,notes,movement_date,created_by,
    source_document_type,source_document_id,source_line_id,source_operation_id
  ) values (
    v_order.company_id,v_order.branch_id,p_warehouse_id,v_line.item_id,'receipt',p_quantity,
    coalesce(nullif(trim(p_reference_no),''),v_order.document_no),
    (select legal_name from public.erp_suppliers where id=v_order.supplier_id),
    'استلام مرتبط بأمر شراء معتمد '||v_order.document_no,current_date,auth.uid(),
    'purchase_receipt',v_order.id,v_line.id,p_operation_id
  );

  update public.erp_purchase_order_lines
    set received_quantity=received_quantity+p_quantity where id=v_line.id
    returning received_quantity into v_new_received;

  if not exists(select 1 from public.erp_purchase_order_lines
      where order_id=v_order.id and received_quantity < quantity) then
    update public.erp_purchase_orders set status='received' where id=v_order.id;
  else
    update public.erp_purchase_orders set status='partially_received' where id=v_order.id;
  end if;

  select coalesce(sum(case when movement_type='receipt' then quantity when movement_type='issue' then -quantity else quantity*adjustment_effect end),0)
    into v_balance from public.stock_movements
    where warehouse_id=p_warehouse_id and item_id=v_line.item_id;
  return v_balance;
end;
$$;

create or replace function public.erp_deliver_sales_line(
  p_operation_id uuid,
  p_order_id uuid,
  p_line_id uuid,
  p_warehouse_id uuid,
  p_quantity numeric,
  p_reference_no text default null
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line public.erp_sales_order_lines%rowtype;
  v_order public.erp_sales_orders%rowtype;
  v_balance numeric(18,4);
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول.'; end if;
  if p_operation_id is null then raise exception 'رقم العملية مطلوب لضمان عدم تكرار الترحيل.'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'كمية التسليم يجب أن تكون أكبر من صفر.'; end if;

  select * into v_line from public.erp_sales_order_lines
   where id=p_line_id and order_id=p_order_id for update;
  if not found then raise exception 'بند أمر البيع غير موجود.'; end if;

  select * into v_order from public.erp_sales_orders where id=p_order_id for update;
  if v_order.status not in ('approved','partially_delivered') then
    raise exception 'لا يمكن التسليم إلا لأمر بيع معتمد.'; end if;
  if v_line.item_id is null then raise exception 'يجب ربط بند البيع بصنف من دليل الأصناف أولاً.'; end if;
  if not exists(select 1 from public.items i where i.id=v_line.item_id and i.company_id=v_order.company_id and i.is_active) then
    raise exception 'الصنف غير نشط أو لا يتبع شركة أمر البيع.'; end if;
  if not public.has_company_permission(v_order.company_id,'sales.approve')
     or not public.has_branch_permission(v_order.branch_id,'inventory.manage') then
    raise exception 'ليس لديك صلاحية اعتماد التسليم وتحديث المخزون.'; end if;
  if not exists(select 1 from public.warehouses w where w.id=p_warehouse_id
      and w.branch_id=v_order.branch_id and w.company_id=v_order.company_id and w.is_active) then
    raise exception 'المخزن غير نشط أو لا يتبع فرع أمر البيع.'; end if;

  if exists(select 1 from public.stock_movements where source_operation_id=p_operation_id) then
    if not exists(select 1 from public.stock_movements where source_operation_id=p_operation_id
      and source_document_type='sales_delivery' and source_document_id=v_order.id
      and source_line_id=v_line.id and warehouse_id=p_warehouse_id and item_id=v_line.item_id
      and movement_type='issue' and quantity=p_quantity) then
      raise exception 'رقم العملية مستخدم سابقاً لعملية تسليم مختلفة.';
    end if;
    select coalesce(sum(case when movement_type='receipt' then quantity when movement_type='issue' then -quantity else quantity*adjustment_effect end),0)
      into v_balance from public.stock_movements
      where warehouse_id=p_warehouse_id and item_id=v_line.item_id;
    return v_balance;
  end if;

  if v_line.delivered_quantity + p_quantity > v_line.quantity then
    raise exception 'كمية التسليم تتجاوز الكمية المتبقية في أمر البيع.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_warehouse_id::text || ':' || v_line.item_id::text,0));
  select coalesce(sum(case when movement_type='receipt' then quantity when movement_type='issue' then -quantity else quantity*adjustment_effect end),0)
    into v_balance from public.stock_movements
    where warehouse_id=p_warehouse_id and item_id=v_line.item_id;
  if v_balance < p_quantity then
    raise exception 'الرصيد غير كافٍ. المتاح: %، المطلوب: %',v_balance,p_quantity; end if;

  insert into public.stock_movements(
    company_id,branch_id,warehouse_id,item_id,movement_type,quantity,
    reference_no,counterparty,notes,movement_date,created_by,
    source_document_type,source_document_id,source_line_id,source_operation_id
  ) values (
    v_order.company_id,v_order.branch_id,p_warehouse_id,v_line.item_id,'issue',p_quantity,
    coalesce(nullif(trim(p_reference_no),''),v_order.document_no),
    (select legal_name from public.erp_customers where id=v_order.customer_id),
    'تسليم مرتبط بأمر بيع معتمد '||v_order.document_no,current_date,auth.uid(),
    'sales_delivery',v_order.id,v_line.id,p_operation_id
  );

  update public.erp_sales_order_lines
    set delivered_quantity=delivered_quantity+p_quantity where id=v_line.id;

  if not exists(select 1 from public.erp_sales_order_lines
      where order_id=v_order.id and delivered_quantity < quantity) then
    update public.erp_sales_orders set status='delivered' where id=v_order.id;
  else
    update public.erp_sales_orders set status='partially_delivered' where id=v_order.id;
  end if;

  select coalesce(sum(case when movement_type='receipt' then quantity when movement_type='issue' then -quantity else quantity*adjustment_effect end),0)
    into v_balance from public.stock_movements
    where warehouse_id=p_warehouse_id and item_id=v_line.item_id;
  return v_balance;
end;
$$;

revoke all on function public.erp_receive_purchase_line(uuid,uuid,uuid,uuid,numeric,text) from public;
revoke all on function public.erp_deliver_sales_line(uuid,uuid,uuid,uuid,numeric,text) from public;
grant execute on function public.erp_receive_purchase_line(uuid,uuid,uuid,uuid,numeric,text) to authenticated;
grant execute on function public.erp_deliver_sales_line(uuid,uuid,uuid,uuid,numeric,text) to authenticated;

comment on function public.erp_receive_purchase_line(uuid,uuid,uuid,uuid,numeric,text) is
  'Posts a validated purchase receipt into stock_movements and updates received quantity atomically.';
comment on function public.erp_deliver_sales_line(uuid,uuid,uuid,uuid,numeric,text) is
  'Posts a validated sales delivery into stock_movements and updates delivered quantity atomically.';
