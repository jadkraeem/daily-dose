-- dd_0014: طلبات الكاشير وقت انقطاع النت
-- كل طلب من الكاشير إله رقم فريد من الجهاز، فإعادة إرساله ما بتسجّله مرتين.
-- الطلب اللي انسجّل بدون نت انباع فعلًا: ما بينرفض لأنو الصنف خلص أو توقّف. الأسعار بيحسبها السيرفر.
begin;

alter table cafe.orders add column if not exists client_ref uuid;
alter table cafe.orders add column if not exists offline_at timestamptz;
create unique index if not exists orders_client_ref_once on cafe.orders(client_ref) where client_ref is not null;

create or replace function cafe.pos_send_order(p_ref uuid, p_type text, p_table int, p_items jsonb, p_offline_at timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  o cafe.orders; t cafe.cafe_tables; v jsonb; v_lines jsonb := '[]'; v_line jsonb; r record;
  v_id bigint; v_qty int; v_note text; v_disc bigint; v_tot jsonb; v_order bigint; v_at timestamptz; v_short text;
begin
  perform cafe_private.require_till();
  if p_ref is null then raise exception 'رقم الطلب من الجهاز ناقص.'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe.pos_send:' || p_ref::text));

  select * into o from cafe.orders where client_ref = p_ref;
  if found then   -- وصل من قبل: بيرجع نفس الطلب
    select coalesce(jsonb_agg(jsonb_build_object('item_id', i.item_id, 'item_name', i.item_name, 'qty', i.qty, 'note', i.note,
      'unit_price', i.unit_price, 'unit_discount', i.unit_discount, 'line_total', i.line_total) order by i.id), '[]') into v_lines
      from cafe.order_items i where i.order_id = o.id;
    return jsonb_build_object('order_id', o.id, 'table_number', o.table_number, 'order_type', o.order_type, 'created_at', o.created_at, 'lines', v_lines,
      'subtotal', o.subtotal, 'discount', o.discount, 'service', o.service, 'tax', o.tax, 'total', o.total, 'duplicate', true);
  end if;

  if p_offline_at is null then   -- طلب عادي والنت شغّال: نفس قواعد البيع المعتادة
    v := cafe.pos_create_order(p_type, p_table, p_items);
    update cafe.orders set client_ref = p_ref where id = (v->>'order_id')::bigint;
    return v;
  end if;

  if p_type is null or p_type not in ('table', 'takeaway') then raise exception 'نوع الطلب غير صالح.'; end if;
  if p_type = 'table' then
    if p_table is null or p_table < 1 or p_table > 999 then raise exception 'رقم الطاولة غير صالح.'; end if;
    select * into t from cafe.cafe_tables where number = p_table;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'بيانات السلة غير صالحة.';
  end if;
  for v_line in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_line) <> 'object' or coalesce(v_line->>'item_id', '') !~ '^[0-9]{1,15}$' or coalesce(v_line->>'qty', '') !~ '^[0-9]{1,3}$' then
      raise exception 'بيانات السلة غير صالحة.';
    end if;
    v_id := (v_line->>'item_id')::bigint; v_qty := (v_line->>'qty')::int; v_note := nullif(btrim(v_line->>'note'), '');
    if v_qty < 1 or v_qty > 50 then raise exception 'الكمية يجب أن تكون بين 1 و 50.'; end if;
    if char_length(v_note) > 200 then raise exception 'الملاحظة طويلة جداً (الحد الأقصى 200 حرف).'; end if;
    select mi.id, mi.name, mi.price, mi.category_id, c.name as category_name into r
      from cafe.menu_items mi join cafe.categories c on c.id = mi.category_id where mi.id = v_id;
    if not found then raise exception 'أحد أصناف الطلب انحذف من المنيو.'; end if;
    v_disc := cafe_private.unit_discount(r.id, r.category_id, r.price);
    v_lines := v_lines || jsonb_build_object('item_id', r.id, 'item_name', r.name, 'category_name', r.category_name,
      'unit_price', r.price, 'unit_discount', v_disc, 'qty', v_qty, 'note', v_note, 'line_total', (r.price - v_disc) * v_qty);
  end loop;
  v_tot := cafe_private.order_totals(v_lines);
  -- وقت البيع الحقيقي، بشرط يكون منطقي (آخر ٧ أيام)
  v_at := case when p_offline_at between now() - interval '7 days' and now() + interval '5 minutes' then least(p_offline_at, now()) else now() end;

  insert into cafe.orders (table_id, table_number, order_type, created_by, subtotal, discount, service, tax, total, service_percent, tax_percent, created_at, client_ref, offline_at)
  values (t.id, case when p_type = 'table' then p_table end, p_type, auth.uid(), (v_tot->>'subtotal')::bigint, (v_tot->>'discount')::bigint, (v_tot->>'service')::bigint,
          (v_tot->>'tax')::bigint, (v_tot->>'total')::bigint, (v_tot->>'service_percent')::numeric, (v_tot->>'tax_percent')::numeric, v_at, p_ref, v_at)
  returning id into v_order;
  insert into cafe.order_items (order_id, item_id, item_name, category_name, unit_price, unit_discount, qty, note, line_total)
  select v_order, (l->>'item_id')::bigint, l->>'item_name', l->>'category_name', (l->>'unit_price')::bigint, (l->>'unit_discount')::bigint,
         (l->>'qty')::int, l->>'note', (l->>'line_total')::bigint from jsonb_array_elements(v_lines) l;

  -- المخزون: منخصم الموجود، وإذا المباع أكتر منسجّلها بسجل التتبع
  perform 1 from cafe.menu_items where id in (select (l->>'item_id')::bigint from jsonb_array_elements(v_lines) l) order by id for update;
  select string_agg(format('%s (ناقص %s)', mi.name, s.q - mi.stock_qty), '، ') into v_short
    from (select (l->>'item_id')::bigint as id, sum((l->>'qty')::int) as q from jsonb_array_elements(v_lines) l group by 1) s
    join cafe.menu_items mi on mi.id = s.id where mi.track_stock and mi.stock_qty < s.q;
  with s as (select (l->>'item_id')::bigint as id, sum((l->>'qty')::int) as q from jsonb_array_elements(v_lines) l group by 1),
  take as (select mi.id, least(mi.stock_qty, s.q)::int as q from cafe.menu_items mi join s on s.id = mi.id where mi.track_stock and mi.stock_qty > 0),
  upd as (update cafe.menu_items mi set stock_qty = mi.stock_qty - take.q from take where mi.id = take.id returning mi.id, take.q)
  insert into cafe.stock_movements (item_id, change, reason, order_id, created_by) select upd.id, -upd.q, 'sale', v_order, auth.uid() from upd;

  perform cafe_private.audit('طلب انسجّل بدون نت', format('طلب #%s (%s)', v_order, v_tot->>'total'),
    concat_ws(' · ', 'وقت التسجيل ' || to_char(v_at at time zone 'Asia/Damascus', 'YYYY-MM-DD HH24:MI'), 'المخزون ما كفّى: ' || v_short));
  return jsonb_build_object('order_id', v_order, 'table_number', case when p_type = 'table' then p_table end, 'order_type', p_type, 'created_at', v_at, 'lines', v_lines) || v_tot;
end $$;

revoke all on function cafe.pos_send_order(uuid, text, int, jsonb, timestamptz) from public, anon;
grant execute on function cafe.pos_send_order(uuid, text, int, jsonb, timestamptz) to authenticated;

notify pgrst, 'reload schema';
commit;
