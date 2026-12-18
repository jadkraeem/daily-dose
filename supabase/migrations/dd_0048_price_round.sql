-- dd_0048: تقريب أسعار المنيو لأقرب 5 أو 10 (إعداد واحد لكل المحل)
-- price_round يحدد خطوة التقريب: للأصناف المربوطة بالدولار (لفوق كما كان) وللأصناف بالليرة (لأقرب).

alter table cafe.fx_settings add column if not exists price_round int not null default 5
  check (price_round in (5, 10));

-- نفس الحساب السابق، لكن الخطوة من الإعداد بدل 5 الثابتة
create or replace function cafe_private.syp_price(p_usd numeric, p_rate numeric)
returns bigint language sql stable set search_path to '' as $$
  select (ceil(p_usd * p_rate / s) * s)::bigint
    from (select coalesce((select price_round from cafe.fx_settings where id = 1), 5) as s) x
$$;

-- يحفظ الخطوة ويقرّب كل أسعار المنيو (الطاولة والسفري) دفعة واحدة
create or replace function cafe.round_menu_prices(p_step int)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_rate numeric; v_count int; v_old int;
begin
  if not cafe_private.can('prices') then raise exception 'هذه العملية لصاحب المحل فقط.' using errcode = '42501'; end if;
  if p_step is null or p_step not in (5, 10) then raise exception 'التقريب لأقرب 5 أو 10 فقط.'; end if;
  select usd_rate, price_round into v_rate, v_old from cafe.fx_settings where id = 1 for update;
  if not found then
    insert into cafe.fx_settings (id, price_round) values (1, p_step);
  else
    update cafe.fx_settings set price_round = p_step where id = 1;
  end if;

  perform set_config('cafe.fx', '1', true);
  with calc as (
    select m.id,
           case when u.usd is not null and v_rate is not null then cafe_private.syp_price(u.usd, v_rate)
                when m.price > 0 then greatest(p_step, round(m.price::numeric / p_step) * p_step)::bigint
                else m.price end as np,
           case when u.usd_out is not null and v_rate is not null then cafe_private.syp_price(u.usd_out, v_rate)
                when m.price_out > 0 then greatest(p_step, round(m.price_out::numeric / p_step) * p_step)::bigint
                else m.price_out end as npo
      from cafe.menu_items m left join cafe.item_usd u on u.item_id = m.id
  )
  update cafe.menu_items m set price = c.np, price_out = c.npo
    from calc c
   where c.id = m.id and (m.price is distinct from c.np or m.price_out is distinct from c.npo);
  get diagnostics v_count = row_count;
  perform set_config('cafe.fx', '', true);

  perform cafe_private.audit('تقريب أسعار المنيو', format('لأقرب %s', p_step), format('تغيّر سعر %s صنف', v_count));
  begin
    perform realtime.send(jsonb_build_object('table', 'menu_items'), 'changed', 'menu-updates', false);
  exception when others then null;
  end;
  return jsonb_build_object('changed', v_count, 'step', p_step);
end $$;

revoke all on function cafe.round_menu_prices(int) from public, anon;
grant execute on function cafe.round_menu_prices(int) to authenticated;
