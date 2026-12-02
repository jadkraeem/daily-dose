-- dd_0020: حالة الصنف (قريبًا / حالة مخصصة / مخفي)، رسالة شبكة قابلة للتعديل،
--          تعديل سعر سطر بالطلب وإضافة سطر يدوي، وعرض خصم على عدة أصناف.
begin;

-- ---------- حالة الصنف ----------
alter table cafe.menu_items add column if not exists off_label text check (off_label is null or char_length(off_label) between 1 and 30);
alter table cafe.menu_items add column if not exists hidden boolean not null default false;
grant select (off_label) on cafe.menu_items to anon;
grant insert (off_label, hidden), update (off_label, hidden) on cafe.menu_items to authenticated;
-- المخفي ما بيظهر للزبون أبدًا (وما بينطلب لأنو دايمًا متوقف)
drop policy if exists anon_read on cafe.menu_items;
create policy anon_read on cafe.menu_items for select to anon using (not hidden and cafe_private.category_active(category_id) and cafe_private.network_ok());

create or replace function cafe_private.hidden_is_off() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- تفعيل صنف كان متوقف بيرجّعه ظاهر وبلا حالة
  if new.available and (tg_op = 'INSERT' or not old.available) then new.hidden := false; new.off_label := null; end if;
  if new.hidden then new.available := false; end if;
  if new.available then new.off_label := null; end if;
  return new;
end $$;
drop trigger if exists menu_items_hidden_off on cafe.menu_items;
create trigger menu_items_hidden_off before insert or update on cafe.menu_items for each row execute function cafe_private.hidden_is_off();

create or replace trigger z_notify_upd after update on cafe.menu_items for each row when (
     coalesce(current_setting('cafe.fx', true), '') <> '1' and (
     old.sold_out is distinct from new.sold_out or old.price is distinct from new.price or old.name is distinct from new.name
  or old.name_en is distinct from new.name_en or old.category_id is distinct from new.category_id or old.sort is distinct from new.sort
  or old.off_label is distinct from new.off_label or old.hidden is distinct from new.hidden))
  execute function cafe_private.notify_menu();

-- ---------- رسالة الشبكة (بتظهر للزبون إذا فتح المنيو من برّا واي فاي الكافيه) ----------
alter table cafe.settings add column if not exists wifi_message text check (wifi_message is null or char_length(wifi_message) between 1 and 300);

create or replace function cafe.menu_context(p_table int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('cafe_name', s.cafe_name, 'currency', s.currency, 'tax_percent', s.tax_percent, 'service_percent', s.service_percent,
    'tagline', s.tagline, 'about', s.about, 'address', s.address, 'phone', s.phone, 'opening_hours', s.opening_hours,
    'network_ok', cafe_private.network_ok(), 'wifi_message', s.wifi_message,
    'table_valid', exists (select 1 from cafe.cafe_tables t where t.number = p_table and t.active))
  from cafe.settings s where s.id = 1
$$;

create or replace function cafe.set_wifi_message(p_text text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v text := nullif(btrim(p_text), '');
begin
  perform cafe_private.require_till();
  if char_length(v) > 300 then raise exception 'الرسالة طويلة (الحد ٣٠٠ حرف).'; end if;
  update cafe.settings set wifi_message = v where id = 1;
  perform cafe_private.audit('تعديل رسالة الشبكة', coalesce(left(v, 60), 'الرسالة الأصلية'));
  return v;
end $$;

-- ---------- تعديل الطلب ----------
create or replace function cafe_private.retotal(p_order bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_sub bigint; v_disc bigint; v_net bigint; v_srv bigint; v_tax bigint;
begin
  select * into o from cafe.orders where id = p_order;
  select coalesce(sum(unit_price * qty), 0), coalesce(sum(unit_discount * qty), 0) into v_sub, v_disc from cafe.order_items where order_id = p_order;
  v_net := v_sub - v_disc; v_srv := round(v_net * o.service_percent / 100); v_tax := round(v_net * o.tax_percent / 100);
  update cafe.orders set subtotal = v_sub, discount = v_disc, service = v_srv, tax = v_tax, total = v_net + v_srv + v_tax, updated_by = auth.uid()
    where id = p_order;
  return jsonb_build_object('order_id', p_order, 'subtotal', v_sub, 'discount', v_disc, 'service', v_srv, 'tax', v_tax, 'total', v_net + v_srv + v_tax);
end $$;

create or replace function cafe_private.editable_order(p_order bigint) returns cafe.orders
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders;
begin
  perform cafe_private.require_till();
  select * into o from cafe.orders where id = p_order for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if o.status = 'cancelled' then raise exception 'الطلب محذوف.'; end if;
  if o.paid_at is not null then raise exception 'الطلب مدفوع، ما بيتعدّل.'; end if;
  return o;
end $$;

create or replace function cafe.set_line_price(p_line_id bigint, p_unit_price bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare l cafe.order_items; o cafe.orders;
begin
  select * into l from cafe.order_items where id = p_line_id;
  if not found then raise exception 'السطر غير موجود.'; end if;
  o := cafe_private.editable_order(l.order_id);
  if p_unit_price is null or p_unit_price < 0 or p_unit_price > 100000000 then raise exception 'السعر غير صالح.'; end if;
  update cafe.order_items set unit_price = p_unit_price, unit_discount = 0, line_total = p_unit_price * qty where id = p_line_id;
  perform cafe_private.audit('تعديل سعر بالطلب', format('طلب #%s · %s', o.id, l.item_name),
    format('%s ← %s', l.unit_price - l.unit_discount, p_unit_price));
  return cafe_private.retotal(o.id);
end $$;

create or replace function cafe.add_manual_line(p_order_id bigint, p_name text, p_unit_price bigint, p_qty int default 1, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_name text := btrim(p_name); v_note text := nullif(btrim(p_note), '');
begin
  o := cafe_private.editable_order(p_order_id);
  if v_name is null or char_length(v_name) not between 1 and 80 then raise exception 'اكتب اسم البند.'; end if;
  if p_unit_price is null or p_unit_price < 0 or p_unit_price > 100000000 then raise exception 'السعر غير صالح.'; end if;
  if p_qty is null or p_qty not between 1 and 50 then raise exception 'الكمية بين 1 و 50.'; end if;
  if char_length(v_note) > 200 then raise exception 'الملاحظة طويلة.'; end if;
  if (select count(*) from cafe.order_items where order_id = o.id) >= 40 then raise exception 'الطلب فيه أسطر كتير.'; end if;
  insert into cafe.order_items (order_id, item_id, item_name, category_name, unit_price, unit_discount, qty, note, line_total)
  values (o.id, null, v_name, 'يدوي', p_unit_price, 0, p_qty, v_note, p_unit_price * p_qty);
  perform cafe_private.audit('إضافة بند يدوي', format('طلب #%s · %s', o.id, v_name), format('%s × %s', p_qty, p_unit_price));
  return cafe_private.retotal(o.id);
end $$;

-- ---------- عرض خصم على عدة أصناف ----------
alter table cafe.offers add column if not exists item_ids bigint[] check (item_ids is null or cardinality(item_ids) between 1 and 200);
alter table cafe.offers drop constraint if exists offers_single_target;
alter table cafe.offers add constraint offers_single_target check (num_nonnulls(item_id, category_id, item_ids) <= 1);
grant select (item_ids) on cafe.offers to anon;

create or replace function cafe_private.unit_discount(p_item bigint, p_category bigint, p_price bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(max(least(p_price, case when o.discount_type = 'percent' then round(p_price * o.discount_value / 100)::bigint
                                          else round(o.discount_value)::bigint end)), 0)
  from cafe.offers o
  where o.active and o.discount_type <> 'none'
    and (o.starts_at is null or o.starts_at <= now()) and (o.ends_at is null or o.ends_at > now())
    and (o.item_id = p_item or o.category_id = p_category or p_item = any (o.item_ids)
         or (o.item_id is null and o.category_id is null and o.item_ids is null))
$$;

revoke all on function cafe_private.hidden_is_off(), cafe_private.retotal(bigint), cafe_private.editable_order(bigint) from public, anon, authenticated;
revoke all on function cafe.set_wifi_message(text), cafe.set_line_price(bigint, bigint), cafe.add_manual_line(bigint, text, bigint, int, text) from public, anon;
grant execute on function cafe.set_wifi_message(text), cafe.set_line_price(bigint, bigint), cafe.add_manual_line(bigint, text, bigint, int, text) to authenticated;

notify pgrst, 'reload schema';
commit;
