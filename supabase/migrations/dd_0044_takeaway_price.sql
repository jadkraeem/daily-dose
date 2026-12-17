-- =========================================================
-- dd_0044: سعر السفري والكاونتر منفصل عن سعر الطاولة
-- لكل صنف سعر اختياري price_out (فارغ = نفس سعر الطاولة)، ويمكن ربطه بالدولار (item_usd.usd_out)
-- الخادم يختار السعر حسب نوع الطلب: table ← price، takeaway (سفري وكاونتر) ← price_out إن وُجد
-- =========================================================

alter table cafe.menu_items add column if not exists price_out bigint
  check (price_out is null or price_out between 0 and 100000000);
grant select (price_out) on cafe.menu_items to anon, authenticated;
grant insert (price_out), update (price_out) on cafe.menu_items to authenticated;

alter table cafe.item_usd add column if not exists usd_out numeric
  check (usd_out is null or usd_out between 0.01 and 100000);
alter table cafe.item_usd alter column usd drop not null;

-- سعر الواحدة حسب نوع الطلب
create or replace function cafe_private.eff_price(p_price bigint, p_out bigint, p_type text)
returns bigint language sql immutable set search_path to '' as $$
  select case when p_type = 'takeaway' and p_out is not null then p_out else p_price end
$$;

-- حماية السعرين المربوطين بالدولار: لا يتغيران يدوياً (يُفحص العمود الذي تغيّر فقط)
create or replace function cafe_private.guard_usd_price()
returns trigger language plpgsql security definer set search_path to '' as $function$
declare v bigint; v_out bigint;
begin
  select cafe_private.syp_price(u.usd, f.usd_rate), cafe_private.syp_price(u.usd_out, f.usd_rate) into v, v_out
    from cafe.item_usd u cross join cafe.fx_settings f where u.item_id = new.id and f.id = 1 and f.usd_rate is not null;
  if v is not null and new.price <> v and (tg_op = 'INSERT' or new.price is distinct from old.price) then
    raise exception 'سعر هالصنف بيحدده صاحب المحل.' using errcode = '42501';
  end if;
  if v_out is not null and new.price_out is distinct from v_out and (tg_op = 'INSERT' or new.price_out is distinct from old.price_out) then
    raise exception 'سعر السفري لهالصنف بيحدده صاحب المحل.' using errcode = '42501';
  end if;
  return new;
end $function$;

-- سعر الطاولة بالدولار: لا يمس سعر السفري
create or replace function cafe.set_item_usd(p_item bigint, p_usd numeric)
returns bigint language plpgsql security definer set search_path to '' as $function$
declare v_rate numeric; v_name text; v_price bigint; v_new bigint;
begin
  if not cafe_private.is_manager() then raise exception 'هذه العملية لصاحب المحل فقط.' using errcode = '42501'; end if;
  select usd_rate into v_rate from cafe.fx_settings where id = 1 for share;
  select name, price into v_name, v_price from cafe.menu_items where id = p_item for update;
  if not found then raise exception 'الصنف غير موجود.'; end if;
  if p_usd is null then
    update cafe.item_usd set usd = null, updated_at = now() where item_id = p_item and usd is not null;
    if found then perform cafe_private.audit('إلغاء السعر بالدولار', v_name); end if;
    delete from cafe.item_usd where item_id = p_item and usd is null and usd_out is null;
    return v_price;
  end if;
  if v_rate is null then raise exception 'حدد سعر الصرف أولاً.'; end if;
  if p_usd < 0.01 or p_usd > 100000 then raise exception 'السعر بالدولار غير صالح.'; end if;
  v_new := cafe_private.syp_price(round(p_usd, 2), v_rate);
  if v_new > 100000000 then raise exception 'السعر بالليرة طالع غير معقول.'; end if;
  insert into cafe.item_usd (item_id, usd) values (p_item, round(p_usd, 2))
    on conflict (item_id) do update set usd = excluded.usd, updated_at = now();
  update cafe.menu_items set price = v_new where id = p_item;
  perform cafe_private.audit('سعر بالدولار', v_name, format('%s $', round(p_usd, 2)));
  return v_new;
end $function$;

-- سعر السفري بالدولار (null = إلغاء الربط، ويبقى سعر السفري بالليرة كما هو)
create or replace function cafe.set_item_usd_out(p_item bigint, p_usd numeric)
returns bigint language plpgsql security definer set search_path to '' as $function$
declare v_rate numeric; v_name text; v_out bigint; v_new bigint;
begin
  if not cafe_private.is_manager() then raise exception 'هذه العملية لصاحب المحل فقط.' using errcode = '42501'; end if;
  select usd_rate into v_rate from cafe.fx_settings where id = 1 for share;
  select name, price_out into v_name, v_out from cafe.menu_items where id = p_item for update;
  if not found then raise exception 'الصنف غير موجود.'; end if;
  if p_usd is null then
    update cafe.item_usd set usd_out = null, updated_at = now() where item_id = p_item and usd_out is not null;
    if found then perform cafe_private.audit('إلغاء سعر السفري بالدولار', v_name); end if;
    delete from cafe.item_usd where item_id = p_item and usd is null and usd_out is null;
    return v_out;
  end if;
  if v_rate is null then raise exception 'حدد سعر الصرف أولاً.'; end if;
  if p_usd < 0.01 or p_usd > 100000 then raise exception 'سعر السفري بالدولار غير صالح.'; end if;
  v_new := cafe_private.syp_price(round(p_usd, 2), v_rate);
  if v_new > 100000000 then raise exception 'سعر السفري بالليرة طالع غير معقول.'; end if;
  insert into cafe.item_usd (item_id, usd, usd_out) values (p_item, null, round(p_usd, 2))
    on conflict (item_id) do update set usd_out = excluded.usd_out, updated_at = now();
  update cafe.menu_items set price_out = v_new where id = p_item;
  perform cafe_private.audit('سعر السفري بالدولار', v_name, format('%s $', round(p_usd, 2)));
  return v_new;
end $function$;
revoke all on function cafe.set_item_usd_out(bigint, numeric) from public, anon;
grant execute on function cafe.set_item_usd_out(bigint, numeric) to authenticated;

-- تغيير سعر الصرف: يحدّث سعر الطاولة وسعر السفري المربوطين بالدولار
create or replace function cafe.set_usd_rate(p_rate numeric)
returns integer language plpgsql security definer set search_path to '' as $function$
declare v_old numeric; v_count int;
begin
  if not cafe_private.is_manager() then raise exception 'سعر الصرف لصاحب المحل فقط.' using errcode = '42501'; end if;
  if p_rate is null or p_rate <= 0 or p_rate > 100000000 then raise exception 'سعر الصرف غير صالح.'; end if;
  select usd_rate into v_old from cafe.fx_settings where id = 1 for update;
  if exists (select 1 from cafe.item_usd where cafe_private.syp_price(usd, p_rate) > 100000000 or cafe_private.syp_price(usd_out, p_rate) > 100000000) then
    raise exception 'سعر الصرف كبير: في أصناف بيطلع سعرها غير معقول.';
  end if;
  update cafe.fx_settings set usd_rate = p_rate, updated_at = now() where id = 1;
  perform set_config('cafe.fx', '1', true);
  update cafe.menu_items m
     set price = coalesce(cafe_private.syp_price(u.usd, p_rate), m.price),
         price_out = coalesce(cafe_private.syp_price(u.usd_out, p_rate), m.price_out)
    from cafe.item_usd u
   where u.item_id = m.id
     and (m.price <> coalesce(cafe_private.syp_price(u.usd, p_rate), m.price)
          or m.price_out is distinct from coalesce(cafe_private.syp_price(u.usd_out, p_rate), m.price_out));
  get diagnostics v_count = row_count;
  perform set_config('cafe.fx', '', true);
  perform cafe_private.audit('تغيير سعر الصرف', format('%s ← %s', coalesce(trim_scale(v_old)::text, '—'), trim_scale(p_rate)::text), format('تغيّر سعر %s صنف', v_count));
  begin
    perform realtime.send(jsonb_build_object('table', 'menu_items'), 'changed', 'menu-updates', false);
  exception when others then null;
  end;
  return v_count;
end $function$;

-- تسعير السلة حسب نوع الطلب
create or replace function cafe_private.price_lines_for(p_items jsonb, p_type text)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare
  v_line jsonb; v_out jsonb := '[]'; v_id bigint; v_qty int; v_note text; v_disc bigint; v_price bigint; r record;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'بيانات السلة غير صالحة.'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'السلة فارغة. أضف صنفاً واحداً على الأقل.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'عدد الأسطر في الطلب كبير جداً (الحد الأقصى 30).'; end if;
  for v_line in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_line) <> 'object' or coalesce(v_line->>'item_id', '') !~ '^[0-9]{1,15}$' or coalesce(v_line->>'qty', '') !~ '^[0-9]{1,3}$' then
      raise exception 'بيانات السلة غير صالحة.';
    end if;
    if v_line ? 'note' and jsonb_typeof(v_line->'note') not in ('string', 'null') then raise exception 'بيانات السلة غير صالحة.'; end if;
    v_id := (v_line->>'item_id')::bigint; v_qty := (v_line->>'qty')::int; v_note := nullif(btrim(v_line->>'note'), '');
    if v_qty < 1 or v_qty > 50 then raise exception 'الكمية يجب أن تكون بين 1 و 50.'; end if;
    if char_length(v_note) > 200 then raise exception 'الملاحظة طويلة جداً (الحد الأقصى 200 حرف).'; end if;
    select mi.id, mi.name, mi.price, mi.price_out, mi.available, mi.category_id, c.name as category_name, c.active as category_active into r
      from cafe.menu_items mi join cafe.categories c on c.id = mi.category_id where mi.id = v_id;
    if not found then raise exception 'أحد الأصناف في سلتك لم يعد موجوداً في المنيو. حدّث الصفحة.'; end if;
    if not r.available or not r.category_active then raise exception 'الصنف "%" غير متوفر حالياً.', r.name; end if;
    v_price := cafe_private.eff_price(r.price, r.price_out, p_type);
    v_disc := cafe_private.unit_discount(r.id, r.category_id, v_price);
    v_out := v_out || jsonb_build_object('item_id', r.id, 'item_name', cafe_private.line_name(r.name, r.category_id), 'category_name', r.category_name,
      'unit_price', v_price, 'unit_discount', v_disc, 'qty', v_qty, 'note', v_note, 'line_total', (v_price - v_disc) * v_qty);
  end loop;
  select mi.name into r from (select (l->>'item_id')::bigint as id, sum((l->>'qty')::int) as q from jsonb_array_elements(v_out) l group by 1) s
    join cafe.menu_items mi on mi.id = s.id where mi.track_stock and mi.stock_qty < s.q limit 1;
  if found then raise exception 'الكمية المطلوبة من "%" غير متوفرة في المخزون حالياً.', r.name; end if;
  return v_out;
end $function$;
revoke all on function cafe_private.price_lines_for(jsonb, text) from public, anon, authenticated;

-- الاسم القديم يبقى (للطاولة) لأي استدعاء سابق
create or replace function cafe_private.price_lines(p_items jsonb)
returns jsonb language sql stable security definer set search_path to '' as $$
  select cafe_private.price_lines_for(p_items, 'table')
$$;

create or replace function cafe_private.insert_order(p_table_id bigint, p_table_number integer, p_type text, p_items jsonb, p_by uuid)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_lines jsonb; v_tot jsonb; v_id bigint; v_created timestamptz;
begin
  v_lines := cafe_private.price_lines_for(p_items, p_type);
  perform 1 from cafe.menu_items where id in (select (l->>'item_id')::bigint from jsonb_array_elements(v_lines) l) order by id for update;
  v_lines := cafe_private.price_lines_for(p_items, p_type);
  v_tot := cafe_private.order_totals(v_lines);
  insert into cafe.orders (table_id, table_number, order_type, created_by, subtotal, discount, service, tax, total, service_percent, tax_percent)
  values (p_table_id, p_table_number, p_type, p_by, (v_tot->>'subtotal')::bigint, (v_tot->>'discount')::bigint, (v_tot->>'service')::bigint,
          (v_tot->>'tax')::bigint, (v_tot->>'total')::bigint, (v_tot->>'service_percent')::numeric, (v_tot->>'tax_percent')::numeric)
  returning id, created_at into v_id, v_created;
  insert into cafe.order_items (order_id, item_id, item_name, category_name, unit_price, unit_discount, qty, note, line_total)
  select v_id, (l->>'item_id')::bigint, l->>'item_name', l->>'category_name', (l->>'unit_price')::bigint, (l->>'unit_discount')::bigint,
         (l->>'qty')::int, l->>'note', (l->>'line_total')::bigint from jsonb_array_elements(v_lines) l;
  with s as (select (l->>'item_id')::bigint as id, sum((l->>'qty')::int) as q from jsonb_array_elements(v_lines) l group by 1),
  upd as (update cafe.menu_items mi set stock_qty = mi.stock_qty - s.q from s where mi.id = s.id and mi.track_stock returning mi.id, s.q)
  insert into cafe.stock_movements (item_id, change, reason, order_id, created_by) select upd.id, -upd.q, 'sale', v_id, p_by from upd;
  return jsonb_build_object('order_id', v_id, 'table_number', p_table_number, 'order_type', p_type, 'created_at', v_created, 'lines', v_lines) || v_tot;
end $function$;

-- عرض السعر قبل الإرسال حسب نوع الطلب (الكاشير ومنيو السفري)
create or replace function cafe.quote_order(p_items jsonb, p_type text)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare v_lines jsonb;
begin
  if not (cafe_private.network_ok() or cafe_private.is_staff()) then
    raise exception 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.';
  end if;
  if p_type is null or p_type not in ('table', 'takeaway') then raise exception 'نوع الطلب غير صالح.'; end if;
  v_lines := cafe_private.price_lines_for(p_items, p_type);
  return jsonb_build_object('lines', v_lines) || cafe_private.order_totals(v_lines);
end $function$;
revoke all on function cafe.quote_order(jsonb, text) from public;
grant execute on function cafe.quote_order(jsonb, text) to anon, authenticated;
