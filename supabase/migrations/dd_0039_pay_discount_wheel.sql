-- dd_0039: خصم نسبة على الفاتورة عند التحصيل (مع السبب) + عجلة الحظ في بطاقة الولاء.
-- العجلة لا تطبّق أي جائزة وحدها: الكاشير يطبّق الخصم أو يقدّم الهدية بنفسه.
-- طُبّق على القاعدة عبر MCP بتاريخ 2026-12-16.

alter table cafe.orders add column if not exists pay_discount bigint not null default 0;
alter table cafe.orders add column if not exists pay_discount_pct integer;
alter table cafe.orders add column if not exists pay_discount_reason text;
alter table cafe.loyalty_cards add column if not exists free_spins integer not null default 0;

create table if not exists cafe.loyalty_wheel (
  id smallint primary key default 1 check (id = 1),
  is_on boolean not null default false,
  spin_on boolean not null default true,
  w10 integer not null default 45 check (w10 between 0 and 100),
  w20 integer not null default 25 check (w20 between 0 and 100),
  w_item integer not null default 20 check (w_item between 0 and 100),
  w_spin integer not null default 10 check (w_spin between 0 and 100),
  item_max bigint check (item_max is null or item_max > 0),
  updated_at timestamptz not null default now()
);
alter table cafe.loyalty_wheel enable row level security;
insert into cafe.loyalty_wheel (id) values (1) on conflict do nothing;

-- تحصيل مع خصم نسبة: يُنقص الإجمالي ثم يحصّل بالدالة الأصلية (في نفس العملية)
create or replace function cafe.pay_order(p_order_id bigint, p_method text, p_received bigint, p_pct integer, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o cafe.orders; v_cut bigint; v_reason text := btrim(coalesce(p_reason, ''));
begin
  if coalesce(p_pct, 0) = 0 then return cafe.pay_order(p_order_id, p_method, p_received); end if;
  perform cafe_private.require_till();
  if p_pct not between 1 and 90 then raise exception 'نسبة الخصم بين 1 و90.'; end if;
  if char_length(v_reason) not between 3 and 120 then raise exception 'اكتب سبب الخصم (3 أحرف على الأقل).'; end if;
  select * into o from cafe.orders where id = p_order_id for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if o.paid_at is not null then raise exception 'هذا الطلب مدفوع مسبقاً.'; end if;
  if o.status = 'cancelled' then raise exception 'لا يمكن تحصيل طلب ملغى.'; end if;
  v_cut := round(o.total * p_pct / 100.0);
  update cafe.orders set total = total - v_cut, pay_discount = v_cut, pay_discount_pct = p_pct, pay_discount_reason = v_reason
   where id = p_order_id;
  perform cafe_private.audit('خصم على الفاتورة', format('طلب #%s: %s%% (%s)', o.id, p_pct, v_cut), v_reason);
  return cafe.pay_order(p_order_id, p_method, p_received) || jsonb_build_object('discount', v_cut, 'pct', p_pct, 'before', o.total);
end $$;
revoke all on function cafe.pay_order(bigint, text, bigint, integer, text) from public, anon;
grant execute on function cafe.pay_order(bigint, text, bigint, integer, text) to authenticated;

-- إعدادات العجلة: الكاشير يرى إن كانت مفعّلة، والمدير يرى الاحتمالات
create or replace function cafe.wheel_get()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w cafe.loyalty_wheel;
begin
  perform cafe_private.require_till();
  select * into w from cafe.loyalty_wheel where id = 1;
  if cafe_private.is_manager() then
    return jsonb_build_object('on', w.is_on, 'spin_on', w.spin_on, 'w10', w.w10, 'w20', w.w20, 'w_item', w.w_item, 'w_spin', w.w_spin, 'item_max', w.item_max);
  end if;
  return jsonb_build_object('on', w.is_on, 'spin_on', w.spin_on);
end $$;

create or replace function cafe.wheel_save(p_on boolean, p_spin_on boolean, p_w10 integer, p_w20 integer, p_w_item integer, p_w_spin integer, p_item_max bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform cafe_private.require_manager();
  if coalesce(p_w10,0) + coalesce(p_w20,0) + coalesce(p_w_item,0) + (case when p_spin_on then coalesce(p_w_spin,0) else 0 end) <= 0 then
    raise exception 'ضع احتمالاً لجائزة واحدة على الأقل.';
  end if;
  update cafe.loyalty_wheel set is_on = coalesce(p_on, false), spin_on = coalesce(p_spin_on, false),
    w10 = coalesce(p_w10, 0), w20 = coalesce(p_w20, 0), w_item = coalesce(p_w_item, 0), w_spin = coalesce(p_w_spin, 0),
    item_max = nullif(p_item_max, 0), updated_at = now() where id = 1;
  perform cafe_private.audit('إعدادات عجلة الحظ', case when p_on then 'مفعّلة' else 'متوقفة' end, null);
end $$;

-- لفّ العجلة: تستهلك لفّة مجانية إن وُجدت، وإلا أختام الهدية. الجائزة تُختار هنا في الخادم
create or replace function cafe.wheel_spin(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c cafe.loyalty_cards; s cafe.loyalty_settings; w cafe.loyalty_wheel;
  v_ws integer; v_tot integer; r numeric; v_kind text; v_item text; v_used text;
begin
  perform cafe_private.require_till();
  select * into w from cafe.loyalty_wheel where id = 1;
  if not w.is_on then raise exception 'عجلة الحظ غير مفعّلة.'; end if;
  c := cafe_private.staff_card(p_code);
  select * into s from cafe.loyalty_settings where id = 1;
  select * into c from cafe.loyalty_cards where id = c.id for update;
  if c.free_spins > 0 then
    update cafe.loyalty_cards set free_spins = free_spins - 1 where id = c.id returning * into c;
    v_used := 'free';
  elsif c.stamps >= s.stamps_needed then
    update cafe.loyalty_cards set stamps = stamps - s.stamps_needed, rewards_redeemed = rewards_redeemed + 1 where id = c.id returning * into c;
    insert into cafe.loyalty_events (card_id, kind, amount, staff_id) values (c.id, 'redeem', s.stamps_needed, auth.uid());
    v_used := 'stamps';
  else
    raise exception 'باقي % أختام قبل اللفّة.', s.stamps_needed - c.stamps;
  end if;
  v_ws := case when w.spin_on then w.w_spin else 0 end;
  v_tot := w.w10 + w.w20 + w.w_item + v_ws;
  r := random() * v_tot;
  v_kind := case when r < w.w10 then 'pct10' when r < w.w10 + w.w20 then 'pct20'
                 when r < w.w10 + w.w20 + w.w_item then 'item' else 'spin' end;
  if v_kind = 'item' then
    -- هدية عشوائية: الأرخص أرجح (وزن عكسي للسعر)
    select m.name into v_item from cafe.menu_items m
     where m.available and not coalesce(m.hidden, false) and not coalesce(m.sold_out, false)
       and m.price > 0 and (w.item_max is null or m.price <= w.item_max)
     order by -ln(greatest(random(), 1e-9)) * m.price limit 1;
    if v_item is null then v_kind := 'pct10'; end if;
  end if;
  if v_kind = 'spin' then
    update cafe.loyalty_cards set free_spins = free_spins + 1 where id = c.id returning * into c;
  end if;
  perform cafe_private.audit('عجلة الحظ', c.name,
    case v_kind when 'pct10' then 'خصم 10%' when 'pct20' then 'خصم 20%' when 'item' then 'هدية: ' || v_item else 'لفّة مجانية' end);
  return jsonb_build_object('kind', v_kind, 'pct', case v_kind when 'pct10' then 10 when 'pct20' then 20 end,
    'item', v_item, 'used', v_used, 'free_spins', c.free_spins) || jsonb_build_object('card', cafe_private.card_json(c, true));
end $$;

revoke all on function cafe.wheel_get() from public, anon;
revoke all on function cafe.wheel_save(boolean, boolean, integer, integer, integer, integer, bigint) from public, anon;
revoke all on function cafe.wheel_spin(text) from public, anon;
grant execute on function cafe.wheel_get() to authenticated;
grant execute on function cafe.wheel_save(boolean, boolean, integer, integer, integer, integer, bigint) to authenticated;
grant execute on function cafe.wheel_spin(text) to authenticated;

-- البطاقة للموظفين تُظهر عدد اللفّات المجانية
create or replace function cafe_private.card_json(c cafe.loyalty_cards, p_staff boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', c.code, 'name', c.name, 'stamps', c.stamps, 'needed', s.stamps_needed, 'reward', s.reward,
      'rewards_redeemed', c.rewards_redeemed, 'active', s.active, 'note', s.card_note, 'cafe', (select cafe_name from cafe.settings where id = 1))
    || case when p_staff then jsonb_build_object('phone', coalesce(c.phone_display, c.phone), 'last_stamp_at', c.last_stamp_at, 'free_spins', c.free_spins) else '{}'::jsonb end
  from cafe.loyalty_settings s where s.id = 1
$$;
