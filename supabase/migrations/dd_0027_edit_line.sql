-- dd_0027: تعديل كامل لسطر بالطلب: الكمية، الملاحظة، أو شيله
--   الزيادة مسموحة قبل الدفع. التنقيص أو الشيل: الكاشير قبل ما تنطبع فاتورة الزبون، وصاحب المحل دايمًا قبل الدفع.
--   المخزون بيتعدّل حسب الفرق، وكل تعديل بسجل التتبع.
begin;

create or replace function cafe.edit_line(p_line_id bigint, p_qty int, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare l cafe.order_items; o cafe.orders; mi cafe.menu_items; v_note text := nullif(btrim(p_note), ''); v_delta int; v_lines int;
begin
  select * into l from cafe.order_items where id = p_line_id;
  if not found then raise exception 'السطر غير موجود.'; end if;
  o := cafe_private.editable_order(l.order_id);   -- مدير أو كاشير، والطلب مو مدفوع ولا محذوف
  if p_qty is null or p_qty < 0 or p_qty > 50 then raise exception 'الكمية بين 0 و 50.'; end if;
  if char_length(v_note) > 200 then raise exception 'الملاحظة طويلة.'; end if;
  v_delta := p_qty - l.qty;

  if v_delta < 0 and o.printed_at is not null and not cafe_private.is_manager() then
    raise exception 'انطبعتله فاتورة: التنقيص أو الشيل بدو صاحب المحل.' using errcode = '42501';
  end if;
  if p_qty = 0 then
    select count(*) into v_lines from cafe.order_items where order_id = o.id;
    if v_lines <= 1 then raise exception 'هاد آخر صنف بالطلب: احذف الطلب كامل بدل هيك.'; end if;
  end if;

  -- المخزون حسب الفرق
  if l.item_id is not null and v_delta <> 0 then
    select * into mi from cafe.menu_items where id = l.item_id for update;
    if found and mi.track_stock then
      if v_delta > 0 and mi.stock_qty < v_delta then raise exception 'الكمية المطلوبة من "%" مو موجودة بالمخزون.', mi.name; end if;
      update cafe.menu_items set stock_qty = stock_qty - v_delta where id = mi.id;
      insert into cafe.stock_movements (item_id, change, reason, order_id, created_by)
      values (mi.id, -v_delta, case when v_delta > 0 then 'sale' else 'cancel' end::cafe.stock_reason, o.id, auth.uid());
    end if;
  end if;

  if p_qty = 0 then
    delete from cafe.order_items where id = l.id;
    perform cafe_private.audit('شيل صنف من الطلب', format('طلب #%s · %s', o.id, l.item_name), format('كان %s × %s', l.qty, l.unit_price - l.unit_discount));
  else
    update cafe.order_items set qty = p_qty, note = v_note, line_total = (unit_price - unit_discount) * p_qty where id = l.id;
    if v_delta <> 0 or v_note is distinct from l.note then
      perform cafe_private.audit('تعديل صنف بالطلب', format('طلب #%s · %s', o.id, l.item_name),
        concat_ws(' · ', case when v_delta <> 0 then format('الكمية %s ← %s', l.qty, p_qty) end,
                         case when v_note is distinct from l.note then format('الملاحظة: %s', coalesce(v_note, 'بلا')) end));
    end if;
  end if;
  return cafe_private.retotal(o.id);
end $$;

revoke all on function cafe.edit_line(bigint, int, text) from public, anon;
grant execute on function cafe.edit_line(bigint, int, text) to authenticated;

notify pgrst, 'reload schema';
commit;
