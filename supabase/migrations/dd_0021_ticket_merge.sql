-- dd_0021: ورقة المطبخ وضمّ طلبات الطاولة بفاتورة وحدة
-- لما تنطبع ورقة المطبخ لطلب طاولة، وعالطاولة طلب تاني لسا ما انحصّل، الطلب الجديد بينضم للقديم.
-- بعد التحصيل، الطلب الجديد بيفتح فاتورة جديدة (المدفوع ما بيتعدّل).
begin;

alter table cafe.orders add column if not exists ticket_at timestamptz;
alter table cafe.orders add column if not exists merged_into bigint references cafe.orders(id) on delete set null;
create index if not exists orders_merged_into_idx on cafe.orders(merged_into);
-- الطلبات الموجودة منعتبرها انطبعت، حتى ما يطلع تذكير عن طلبات قديمة
update cafe.orders set ticket_at = created_at where ticket_at is null;

-- بيضم الطلب لأقدم طلب مفتوح انطبع عالطاولة نفسها، وبيرجّع رقم الطلب اللي ضل
create or replace function cafe_private.merge_table_order(p_order bigint) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; t cafe.orders;
begin
  select * into o from cafe.orders where id = p_order for update;
  if o.order_type <> 'table' or o.status = 'cancelled' or o.paid_at is not null or o.ticket_at is null then return o.id; end if;
  select * into t from cafe.orders
   where id <> o.id and order_type = 'table' and table_number = o.table_number and status <> 'cancelled'
     and paid_at is null and ticket_at is not null
   order by created_at, id limit 1 for update;
  if not found then return o.id; end if;

  update cafe.order_items set order_id = t.id where order_id = o.id;
  update cafe.stock_movements set order_id = t.id where order_id = o.id;
  update cafe.cancel_requests set status = 'rejected', decided_at = now() where order_id = o.id and status = 'pending';
  update cafe.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = format('انضم للطلب #%s', t.id),
    cancelled_by = auth.uid(), updated_by = auth.uid(), merged_into = t.id where id = o.id;
  -- الطلب القديم كان جاهز: صار فيه أصناف جديدة لسا ما تحضّرت
  update cafe.orders set status = case when status in ('ready', 'served') then 'preparing'::cafe.order_status else status end,
    ready_at = case when status in ('ready', 'served') then null else ready_at end,
    served_at = case when status in ('ready', 'served') then null else served_at end
   where id = t.id;
  perform cafe_private.retotal(t.id);
  perform cafe_private.audit('ضم طلب للطاولة', format('طلب #%s ← #%s', o.id, t.id), format('طاولة %s', o.table_number));
  return t.id;
end $$;

-- انطبعت ورقة المطبخ: بيتسجّل الوقت وبينضم الطلب لطلب الطاولة المفتوح
create or replace function cafe.mark_ticket(p_order_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_final bigint;
begin
  perform cafe_private.require_till();
  select * into o from cafe.orders where id = p_order_id for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if o.merged_into is not null then return jsonb_build_object('order_id', o.merged_into, 'merged', true); end if;
  if o.ticket_at is null then update cafe.orders set ticket_at = now() where id = o.id; end if;
  v_final := cafe_private.merge_table_order(o.id);
  return jsonb_build_object('order_id', v_final, 'merged', v_final <> o.id);
end $$;

-- نقل الطاولة: إذا الطاولة الجديدة عليها طلب مفتوح، كلهن بيصيروا فاتورة وحدة
create or replace function cafe.move_table(p_from int, p_to int) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare t cafe.cafe_tables; v_ids bigint[]; v_id bigint;
begin
  perform cafe_private.require_till();
  if p_from is null or p_to is null or p_from = p_to then raise exception 'اختر طاولة تانية.'; end if;
  select * into t from cafe.cafe_tables where number = p_to and active;
  if not found then raise exception 'الطاولة المختارة غير موجودة أو متوقفة.'; end if;

  with moved as (
    update cafe.orders set table_id = t.id, table_number = t.number, updated_by = auth.uid()
     where order_type = 'table' and table_number = p_from
       and (status in ('new', 'preparing', 'ready') or (status = 'served' and paid_at is null))
    returning id)
  select array_agg(id order by id) into v_ids from moved;
  if v_ids is null then raise exception 'ما في طلبات مفتوحة على هالطاولة.'; end if;

  update cafe.service_calls set table_number = t.number where table_number = p_from and done_at is null;
  perform cafe_private.audit('نقل طاولة', format('من %s إلى %s', p_from, t.number), 'الطلبات: ' || array_to_string(v_ids, '، '));
  foreach v_id in array v_ids loop perform cafe_private.merge_table_order(v_id); end loop;
  return array_length(v_ids, 1);
end $$;

-- التقرير: الطلبات المضمومة ما بتنحسب «ملغاة»
create or replace function cafe.report_sales(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_tz text; v jsonb;
begin
  perform cafe_private.require_manager();
  perform cafe_private.check_range(p_from, p_to);
  select timezone into v_tz from cafe.settings where id = 1;
  with o as (select * from cafe.orders where created_at >= p_from and created_at < p_to and merged_into is null),
  ok as (select * from o where status <> 'cancelled'),
  li as (select oi.* from cafe.order_items oi join ok on ok.id = oi.order_id)
  select jsonb_build_object(
    'summary', (select jsonb_build_object('orders', count(*), 'subtotal', coalesce(sum(subtotal), 0), 'discount', coalesce(sum(discount), 0),
        'service', coalesce(sum(service), 0), 'tax', coalesce(sum(tax), 0), 'revenue', coalesce(sum(total), 0), 'avg_order', coalesce(round(avg(total)), 0),
        'items_sold', (select coalesce(sum(qty), 0) from li), 'cancelled', (select count(*) from o where status = 'cancelled'),
        'avg_prep_min', round((extract(epoch from avg(ready_at - created_at)) / 60)::numeric, 1)) from ok),
    'by_day', (select coalesce(jsonb_agg(d order by d.day), '[]') from (select (created_at at time zone v_tz)::date as day, count(*) as orders, sum(total) as revenue from ok group by 1) d),
    'by_hour', (select coalesce(jsonb_agg(h order by h.hour), '[]') from (select extract(hour from created_at at time zone v_tz)::int as hour, count(*) as orders, sum(total) as revenue from ok group by 1) h),
    'top_items', (select coalesce(jsonb_agg(t order by t.qty desc), '[]') from (select item_name, sum(qty) as qty, sum(line_total) as revenue from li group by item_name order by sum(qty) desc limit 15) t),
    'by_category', (select coalesce(jsonb_agg(c order by c.revenue desc), '[]') from (select coalesce(category_name, '—') as category, sum(qty) as qty, sum(line_total) as revenue from li group by 1) c),
    'by_table', (select coalesce(jsonb_agg(t order by t.table_number), '[]') from (select table_number, count(*) as orders, sum(total) as revenue from ok group by 1) t)
  ) into v;
  return v;
end $$;

revoke all on function cafe_private.merge_table_order(bigint) from public, anon, authenticated;
revoke all on function cafe.mark_ticket(bigint) from public, anon;
grant execute on function cafe.mark_ticket(bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
