-- dd_0023: سعر خاص من الكاشير + إضافة صنف من المنيو لطلب موجود
--   1) نقطة البيع: كل سطر ممكن يجي معه "price" (سعر الواحدة اللي حدده الكاشير). بيتسجّل بسجل التتبع.
--   2) cafe.add_menu_line: إضافة صنف من المنيو لطلب مفتوح (بمعلوماته وخصمه ومخزونه)، والسعر اختياري.
begin;

-- ---------- 1) نقطة البيع ----------
-- الدالة القديمة بتصير داخلية، وفوقها غلاف بيطبّق الأسعار الخاصة
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'cafe_private' and p.proname = 'pos_send_order_base') then
    alter function cafe.pos_send_order(uuid, text, int, jsonb, timestamptz) rename to pos_send_order_base;
    alter function cafe.pos_send_order_base(uuid, text, int, jsonb, timestamptz) set schema cafe_private;
  end if;
end $$;
revoke all on function cafe_private.pos_send_order_base(uuid, text, int, jsonb, timestamptz) from public, anon, authenticated;

create or replace function cafe.pos_send_order(p_ref uuid, p_type text, p_table int, p_items jsonb, p_offline_at timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v jsonb; v_clean jsonb; v_order bigint; r record; v_n int := 0; v_lines jsonb;
begin
  perform cafe_private.require_till();
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'بيانات السلة غير صالحة.'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) l
             where jsonb_typeof(l) = 'object' and l ? 'price' and jsonb_typeof(l->'price') <> 'null'
               and (jsonb_typeof(l->'price') <> 'number' or (l->>'price') !~ '^[0-9]{1,9}$' or (l->>'price')::bigint > 100000000)) then
    raise exception 'السعر غير صالح.';
  end if;
  select coalesce(jsonb_agg(case when jsonb_typeof(l) = 'object' then l - 'price' else l end order by i), '[]') into v_clean
    from jsonb_array_elements(p_items) with ordinality x(l, i);

  v := cafe_private.pos_send_order_base(p_ref, p_type, p_table, v_clean, p_offline_at);
  if coalesce((v->>'duplicate')::boolean, false) then return v; end if;   -- وصل من قبل: الأسعار انطبقت وقتها
  v_order := (v->>'order_id')::bigint;

  -- أسطر الطلب بنفس ترتيب السلة
  for r in
    with want as (select i, (l->>'price')::bigint as price from jsonb_array_elements(p_items) with ordinality x(l, i)
                  where jsonb_typeof(l->'price') = 'number'),
    got as (select oi.id, oi.item_name, oi.qty, oi.unit_price, oi.unit_discount, row_number() over (order by oi.id) as i
            from cafe.order_items oi where oi.order_id = v_order)
    select got.id, got.item_name, got.qty, got.unit_price - got.unit_discount as old, want.price
      from want join got using (i) where want.price <> got.unit_price - got.unit_discount
  loop
    update cafe.order_items set unit_price = r.price, unit_discount = 0, line_total = r.price * r.qty where id = r.id;
    perform cafe_private.audit('سعر خاص من الكاشير', format('طلب #%s · %s', v_order, r.item_name), format('%s ← %s', r.old, r.price));
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then return v; end if;

  select coalesce(jsonb_agg(jsonb_build_object('item_id', i.item_id, 'item_name', i.item_name, 'category_name', i.category_name, 'qty', i.qty, 'note', i.note,
    'unit_price', i.unit_price, 'unit_discount', i.unit_discount, 'line_total', i.line_total) order by i.id), '[]') into v_lines
    from cafe.order_items i where i.order_id = v_order;
  return (v - 'lines') || jsonb_build_object('lines', v_lines) || (cafe_private.retotal(v_order) - 'order_id');
end $$;

revoke all on function cafe.pos_send_order(uuid, text, int, jsonb, timestamptz) from public, anon;
grant execute on function cafe.pos_send_order(uuid, text, int, jsonb, timestamptz) to authenticated;

-- ---------- 2) إضافة صنف من المنيو لطلب مفتوح ----------
create or replace function cafe.add_menu_line(p_order_id bigint, p_item_id bigint, p_qty int default 1, p_unit_price bigint default null, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; r record; v_disc bigint; v_price bigint; v_note text := nullif(btrim(p_note), '');
begin
  o := cafe_private.editable_order(p_order_id);   -- مدير أو كاشير، والطلب مو مدفوع ولا محذوف
  if p_qty is null or p_qty not between 1 and 50 then raise exception 'الكمية بين 1 و 50.'; end if;
  if p_unit_price is not null and (p_unit_price < 0 or p_unit_price > 100000000) then raise exception 'السعر غير صالح.'; end if;
  if char_length(v_note) > 200 then raise exception 'الملاحظة طويلة.'; end if;
  if (select count(*) from cafe.order_items where order_id = o.id) >= 40 then raise exception 'الطلب فيه أسطر كتير.'; end if;

  select mi.id, mi.name, mi.price, mi.category_id, mi.track_stock, mi.stock_qty, c.name as category_name into r
    from cafe.menu_items mi join cafe.categories c on c.id = mi.category_id where mi.id = p_item_id for update of mi;
  if not found then raise exception 'الصنف مو موجود بالمنيو.'; end if;
  if r.track_stock and r.stock_qty < p_qty then raise exception 'الكمية المطلوبة من "%" مو موجودة بالمخزون.', r.name; end if;

  v_disc := cafe_private.unit_discount(r.id, r.category_id, r.price);
  if p_unit_price is null or p_unit_price = r.price - v_disc then v_price := r.price;
  else v_price := p_unit_price; v_disc := 0; end if;

  insert into cafe.order_items (order_id, item_id, item_name, category_name, unit_price, unit_discount, qty, note, line_total)
  values (o.id, r.id, r.name, r.category_name, v_price, v_disc, p_qty, v_note, (v_price - v_disc) * p_qty);
  if r.track_stock then
    update cafe.menu_items set stock_qty = stock_qty - p_qty where id = r.id;
    insert into cafe.stock_movements (item_id, change, reason, order_id, created_by) values (r.id, -p_qty, 'sale', o.id, auth.uid());
  end if;
  perform cafe_private.audit('إضافة صنف للطلب', format('طلب #%s · %s', o.id, r.name),
    format('%s × %s', p_qty, v_price - v_disc) || case when v_price <> r.price then format(' (سعر المنيو %s)', r.price) else '' end);
  return cafe_private.retotal(o.id);
end $$;

revoke all on function cafe.add_menu_line(bigint, bigint, int, bigint, text) from public, anon;
grant execute on function cafe.add_menu_line(bigint, bigint, int, bigint, text) to authenticated;

notify pgrst, 'reload schema';
commit;
