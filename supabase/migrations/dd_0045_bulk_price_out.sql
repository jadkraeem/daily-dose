-- dd_0045: سعر السفري والكاونتر دفعة واحدة (إدارة المنيو ← «سعر السفري دفعة واحدة»)
-- p_mode: 'pct' نسبة من سعر الطاولة (-100..90، السالب زيادة) | 'amount' طرح مبلغ ثابت | 'clear' نفس سعر الطاولة
-- الأصناف المربوطة بالدولار: يُحسب لها usd_out ويتبع سعر الصرف. سطر واحد في سجل العمليات بدل سطر لكل صنف.
create or replace function cafe.bulk_price_out(p_category bigint, p_mode text, p_value numeric, p_round integer)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_rate numeric; r record; v_new bigint; v_uo numeric;
  v_changed int := 0; v_usd int := 0; v_skipped int := 0; v_cat text;
begin
  if not cafe_private.is_manager() then raise exception 'هذه العملية لصاحب المحل فقط.' using errcode = '42501'; end if;
  if p_mode not in ('pct', 'amount', 'clear') then raise exception 'طريقة غير معروفة.'; end if;
  if p_mode = 'pct' and (p_value is null or p_value < -100 or p_value > 90 or p_value = 0) then raise exception 'النسبة بين 1 و90 للخصم، أو بين -1 و-100 للزيادة.'; end if;
  if p_mode = 'amount' and (p_value is null or p_value <= 0 or p_value > 100000000) then raise exception 'اكتب المبلغ بالأرقام، أكبر من صفر.'; end if;
  if p_round is null or p_round not in (1, 5, 10, 25, 50, 100, 250, 500, 1000) then raise exception 'التقريب غير صالح.'; end if;
  if p_category is not null then
    select name into v_cat from cafe.categories where id = p_category;
    if not found then raise exception 'القسم غير موجود.'; end if;
  end if;
  select usd_rate into v_rate from cafe.fx_settings where id = 1 for share;
  perform set_config('cafe.fx', '1', true);

  for r in
    select m.id, m.price, m.price_out, u.usd, u.usd_out
      from cafe.menu_items m left join cafe.item_usd u on u.item_id = m.id
     where p_category is null or m.category_id = p_category
     for update of m
  loop
    if p_mode = 'clear' or r.usd is null or v_rate is null then
      -- سعر السفري بالدولار يُلغى أولاً كي لا يمنعه حارس الأسعار
      if r.usd_out is not null then
        update cafe.item_usd set usd_out = null, updated_at = now() where item_id = r.id;
        delete from cafe.item_usd where item_id = r.id and usd is null and usd_out is null;
      end if;
    end if;
    if p_mode = 'clear' then
      if r.price_out is not null then update cafe.menu_items set price_out = null where id = r.id; v_changed := v_changed + 1; end if;
      continue;
    end if;
    if r.usd is not null and v_rate is not null then
      v_uo := round(case when p_mode = 'pct' then r.usd * (1 - p_value / 100) else r.usd - p_value / v_rate end, 2);
      if v_uo < 0.01 then v_skipped := v_skipped + 1; continue; end if;
      update cafe.item_usd set usd_out = v_uo, updated_at = now() where item_id = r.id;
      v_new := cafe_private.syp_price(v_uo, v_rate);
      v_usd := v_usd + 1;
    else
      v_new := (round((case when p_mode = 'pct' then r.price * (1 - p_value / 100) else r.price - p_value end) / p_round) * p_round)::bigint;
      if v_new <= 0 then v_skipped := v_skipped + 1; continue; end if;
    end if;
    if v_new > 100000000 then raise exception 'سعر السفري لصنف طالع غير معقول.'; end if;
    if v_new is distinct from r.price_out then
      update cafe.menu_items set price_out = v_new where id = r.id;
      v_changed := v_changed + 1;
    end if;
  end loop;

  perform set_config('cafe.fx', '', true);
  perform cafe_private.audit('سعر السفري دفعة واحدة', coalesce(v_cat, 'كل المنيو'),
    format('%s: تغيّر %s صنف', case p_mode when 'pct' then trim_scale(p_value)::text || '٪' when 'amount' then 'طرح ' || trim_scale(p_value)::text else 'نفس سعر الطاولة' end, v_changed));
  begin
    perform realtime.send(jsonb_build_object('table', 'menu_items'), 'changed', 'menu-updates', false);
  exception when others then null;
  end;
  return jsonb_build_object('changed', v_changed, 'usd', v_usd, 'skipped', v_skipped);
end $function$;

revoke all on function cafe.bulk_price_out(bigint, text, numeric, integer) from public, anon;
grant execute on function cafe.bulk_price_out(bigint, text, numeric, integer) to authenticated;
