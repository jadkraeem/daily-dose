-- dd_0049: التقريب شامل وللأعلى بخطوة المحل (5 أو 10، dd_0048)
-- يشمل: عروض الأصناف، وخصم الفاتورة عند الدفع، وسعر السفري الجماعي، وزر «تقريب الأسعار».
-- القاعدة: السعر بعد أي خصم يُقرَّب للأعلى لأقرب خطوة، ولا يتجاوز السعر قبل الخصم.

-- الخطوة الحالية (للجميع، حتى منيو الزبون، لتطابق المعاينة حساب الخادم)
create or replace function cafe.price_round_step()
returns int language sql stable security definer set search_path to '' as $$
  select coalesce((select price_round from cafe.fx_settings where id = 1), 5)
$$;
revoke all on function cafe.price_round_step() from public;
grant execute on function cafe.price_round_step() to anon, authenticated;

-- تقريب للأعلى لأقرب خطوة
create or replace function cafe_private.round_up(p_v numeric)
returns bigint language sql stable set search_path to '' as $$
  select (ceil(round(p_v / s, 6)) * s)::bigint from (select cafe.price_round_step() as s) x
$$;

-- خصم العرض: يُعدَّل حتى يصير سعر القطعة بعده مقرَّباً للأعلى
create or replace function cafe_private.unit_discount(p_item bigint, p_category bigint, p_price bigint)
returns bigint language sql stable security definer set search_path to '' as $$
  select case when d > 0 then p_price - least(p_price, cafe_private.round_up(p_price - d)) else 0 end
  from (
    select coalesce(max(least(p_price, case when o.discount_type = 'percent' then round(p_price * o.discount_value / 100)::bigint
                                            else round(o.discount_value)::bigint end)), 0) as d
    from cafe.offers o
    where o.active and o.discount_type <> 'none'
      and (o.starts_at is null or o.starts_at <= now()) and (o.ends_at is null or o.ends_at > now())
      and (o.item_id = p_item or o.category_id = p_category or p_item = any (o.item_ids)
           or (o.item_id is null and o.category_id is null and o.item_ids is null))
      and not (p_item = any (coalesce(o.except_ids, '{}')))
  ) x
$$;

-- خصم الفاتورة: الإجمالي بعده مقرَّب للأعلى
create or replace function cafe_private.retotal(p_order bigint)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare o cafe.orders; v_sub bigint; v_disc bigint; v_net bigint; v_srv bigint; v_tax bigint; v_gross bigint; v_cut bigint;
begin
  select * into o from cafe.orders where id = p_order;
  select coalesce(sum(unit_price * qty), 0), coalesce(sum(unit_discount * qty), 0) into v_sub, v_disc from cafe.order_items where order_id = p_order;
  v_net := v_sub - v_disc; v_srv := round(v_net * o.service_percent / 100); v_tax := round(v_net * o.tax_percent / 100);
  v_gross := v_net + v_srv + v_tax;
  v_cut := case when coalesce(o.pay_discount_pct, 0) > 0
                then v_gross - least(v_gross, cafe_private.round_up(v_gross - round(v_gross * o.pay_discount_pct / 100.0))) else 0 end;
  update cafe.orders set subtotal = v_sub, discount = v_disc, service = v_srv, tax = v_tax, total = v_gross - v_cut,
         pay_discount = case when v_cut > 0 then v_cut else pay_discount end, updated_by = auth.uid()
   where id = p_order;
  return jsonb_build_object('order_id', p_order, 'subtotal', v_sub, 'discount', v_disc, 'service', v_srv, 'tax', v_tax, 'total', v_gross - v_cut, 'pay_discount', v_cut);
end $$;

-- سعر السفري الجماعي وزر التقريب: للأعلى بدل الأقرب (استبدال نصّي محدد)
do $$
declare d text; o text;
begin
  d := pg_get_functiondef('cafe.bulk_price_out(bigint,text,numeric,integer)'::regprocedure); o := d;
  d := replace(d, 'v_new := (round((case when p_mode', 'v_new := (ceil((case when p_mode');
  if d = o then raise exception 'bulk_price_out: النص المتوقع غير موجود'; end if;
  execute d;

  d := pg_get_functiondef('cafe.round_menu_prices(integer)'::regprocedure); o := d;
  d := replace(d, 'greatest(p_step, round(m.price::numeric / p_step) * p_step)', 'greatest(p_step, ceil(m.price::numeric / p_step) * p_step)');
  d := replace(d, 'greatest(p_step, round(m.price_out::numeric / p_step) * p_step)', 'greatest(p_step, ceil(m.price_out::numeric / p_step) * p_step)');
  if position('round(m.price' in d) > 0 or d = o then raise exception 'round_menu_prices: النص المتوقع غير موجود'; end if;
  execute d;
end $$;
